/* Fonction Neon « api » : ce que le navigateur ne doit pas faire lui-même.
   POST /upload          autorise l'envoi d'une photo ou d'une vidéo
   GET  /paypal          indique si le paiement de l'abonnement est activé
   POST /paypal/order    crée la commande PayPal, au prix fixé ici
   POST /paypal/capture  encaisse, vérifie, puis ouvre l'abonnement
   Neon fournit DATABASE_URL, NEON_AUTH_* et AWS_*. À ajouter pour PayPal :
   PAYPAL_CLIENT_ID et PAYPAL_SECRET (et PAYPAL_ENV=sandbox pour les essais). */
import { createHash, createHmac, createPublicKey, randomUUID, verify } from 'node:crypto';

const env = process.env;
const BUCKET = 'media';
const MAX_BYTES = 1000 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const PLANS = {
  monthly: { price: '1.00', months: 1, name: 'mensuel' },
  quarterly: { price: '2.80', months: 3, name: 'trimestriel' },
  yearly: { price: '11.00', months: 12, name: 'annuel' }
};

class Refused extends Error {
  constructor(status, code) { super(code); this.status = status; }
}

/* ---------- Qui appelle ? ---------- */
let keys = [];
const findKey = async (kid) => {
  if (!keys.some((k) => k.kid === kid)) keys = (await (await fetch(env.NEON_AUTH_JWKS_URL)).json()).keys;
  return keys.find((k) => k.kid === kid);
};
const signedInUser = async (request) => {
  try {
    const [head, body, signature] = (request.headers.get('authorization') || '').replace(/^Bearer /i, '').split('.');
    const decode = (part) => JSON.parse(Buffer.from(part, 'base64url'));
    const { alg, kid } = decode(head);
    const key = createPublicKey({ key: await findKey(kid), format: 'jwk' });
    const claims = decode(body);
    const ok = alg === 'EdDSA' && verify(null, Buffer.from(`${head}.${body}`), key, Buffer.from(signature, 'base64url'))
      && claims.exp > Date.now() / 1000 && claims.role === 'authenticated'
      && new URL(claims.iss).origin === new URL(env.NEON_AUTH_BASE_URL).origin;
    if (ok) return claims.sub;
  } catch { /* jeton absent ou illisible */ }
  throw new Refused(401, 'unauthorized');
};

/* ---------- Fichiers ---------- */
// Adresse d'envoi signée (AWS Signature V4), valable 5 minutes pour ce fichier précis.
const signedPut = (key, type, size) => {
  const url = new URL(`${env.AWS_ENDPOINT_URL_S3}/${BUCKET}/${key}`);
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const scope = `${stamp.slice(0, 8)}/${env.AWS_REGION}/s3/aws4_request`;
  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${env.AWS_ACCESS_KEY_ID}/${scope}`,
    'X-Amz-Date': stamp, 'X-Amz-Expires': '300', 'X-Amz-SignedHeaders': 'content-length;content-type;host'
  });
  const canonical = ['PUT', url.pathname, query, `content-length:${size}`, `content-type:${type}`, `host:${url.host}`, '', 'content-length;content-type;host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, createHash('sha256').update(canonical).digest('hex')].join('\n');
  const signingKey = [...scope.split('/')].reduce((k, part) => createHmac('sha256', k).update(part).digest(), `AWS4${env.AWS_SECRET_ACCESS_KEY}`);
  query.set('X-Amz-Signature', createHmac('sha256', signingKey).update(toSign).digest('hex'));
  return { uploadUrl: `${url}?${query}`, publicUrl: url.href };
};
const upload = async (user, { type, size }) => {
  const [profile] = await sql('select 1 from public.profiles where id = $1::uuid', [user]);
  if (!profile) throw new Refused(403, 'no_profile');
  if (!TYPES[type]) throw new Refused(400, 'file_type');
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES) throw new Refused(400, 'file_size');
  return signedPut(`${user}/${randomUUID()}.${TYPES[type]}`, type, size);
};

/* ---------- Base de données ---------- */
const sql = async (query, params) => {
  const host = new URL(env.DATABASE_URL).hostname.replace(/^[^.]+/, 'api');
  const response = await fetch(`https://${host}/sql`, { method: 'POST', headers: { 'Neon-Connection-String': env.DATABASE_URL }, body: JSON.stringify({ query, params }) });
  const result = await response.json();
  if (!response.ok) throw new Error(`SQL : ${result.message}`);
  return result.rows;
};

/* ---------- PayPal ---------- */
const paypalReady = () => Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET);
const paypal = async (path, { method = 'POST', body, id } = {}) => {
  if (!paypalReady()) throw new Refused(503, 'paypal_off');
  const root = env.PAYPAL_ENV === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
  const login = await fetch(`${root}/v1/oauth2/token`, {
    method: 'POST', body: 'grant_type=client_credentials',
    headers: { Authorization: `Basic ${Buffer.from(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' }
  });
  if (!login.ok) throw new Error(`PayPal refuse les identifiants (${login.status})`);
  const { access_token: token } = await login.json();
  const response = await fetch(root + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(id && { 'PayPal-Request-Id': id }) }, body: body && JSON.stringify(body) });
  return { ok: response.ok, data: await response.json() };
};
const createOrder = async (user, { plan }) => {
  if (!Object.hasOwn(PLANS, plan)) throw new Refused(400, 'plan');
  const { ok, data } = await paypal('/v2/checkout/orders', {
    body: { intent: 'CAPTURE', purchase_units: [{ custom_id: `${user}:${plan}`, description: `Service Rio, abonnement ${PLANS[plan].name}`, amount: { currency_code: 'USD', value: PLANS[plan].price } }] }
  });
  if (!ok) throw new Error(`Commande PayPal : ${JSON.stringify(data)}`);
  return { id: data.id };
};
const captureOrder = async (user, { orderId }) => {
  if (!/^[A-Z0-9]{8,32}$/.test(orderId)) throw new Refused(400, 'order');
  // En cas de second appel la capture est refusée, mais la commande relue reste valable.
  await paypal(`/v2/checkout/orders/${orderId}/capture`, { body: {}, id: orderId });
  const { data: order } = await paypal(`/v2/checkout/orders/${orderId}`, { method: 'GET' });
  const unit = order.purchase_units?.[0];
  const [buyer, plan] = (unit?.custom_id || '').split(':');
  const paid = unit?.payments?.captures?.find((c) => c.status === 'COMPLETED');
  const expected = Object.hasOwn(PLANS, plan) && PLANS[plan];
  if (!paid || buyer !== user || !expected || paid.amount.currency_code !== 'USD' || Number(paid.amount.value) < Number(expected.price)) throw new Refused(402, 'not_paid');
  // Un renouvellement s'ajoute au temps restant.
  await sql(`insert into public.subscriptions (user_id, plan_type, start_date, end_date, paypal_order_id)
    select $1::uuid, $2, s.start, s.start + make_interval(months => $3::int), $4
    from (select greatest(now(), max(end_date)) as start from public.subscriptions where user_id = $1::uuid) s
    on conflict (paypal_order_id) do nothing`, [user, plan, PLANS[plan].months, orderId]);
  return { ok: true };
};

/* ---------- Aiguillage ---------- */
const routes = {
  'GET /paypal': () => ({ enabled: paypalReady(), clientId: env.PAYPAL_CLIENT_ID || null }),
  'POST /upload': async (request) => upload(await signedInUser(request), await request.json()),
  'POST /paypal/order': async (request) => createOrder(await signedInUser(request), await request.json()),
  'POST /paypal/capture': async (request) => captureOrder(await signedInUser(request), await request.json())
};

export default {
  async fetch(request) {
    // L'accès repose sur le jeton envoyé dans l'en-tête, pas sur un cookie : toute origine est admise.
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const route = routes[`${request.method} ${new URL(request.url).pathname.replace(/\/$/, '')}`];
    try {
      if (!route) throw new Refused(404, 'not_found');
      return Response.json(await route(request), { headers });
    } catch (error) {
      if (!(error instanceof Refused)) console.error(error);
      return Response.json({ error: error instanceof Refused ? error.message : 'server' }, { status: error.status || 500, headers });
    }
  }
};
