/* Fonction Vercel : relaie /api/auth/* vers Neon Auth, pour que le cookie de session
   appartienne au site (Safari refuse celui d'un autre domaine). Une simple réécriture
   d'adresse ne suffit pas : Vercel y ajoute un en-tête x-forwarded-host que Neon rejette. */
const NEON_AUTH = 'https://ep-falling-bread-bmuf685q.neonauth.c-18.us-east-1.aws.neon.tech/neondb/auth';
const SENT = ['content-type', 'cookie', 'origin', 'user-agent', 'x-forwarded-for'];
const RETURNED = ['content-type', 'set-auth-jwt', 'retry-after'];

const relay = async (request) => {
  const url = new URL(request.url);
  // vercel.json place la fin de l'adresse dans le paramètre « path ».
  const path = (url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/auth/, '')).replace(/^\/+/, '');
  if (!/^[a-z0-9/-]+$/i.test(path)) return Response.json({ code: 'NOT_FOUND' }, { status: 404 });

  const copy = (names, from) => new Headers(names.filter((name) => from.has(name)).map((name) => [name, from.get(name)]));
  const answer = await fetch(`${NEON_AUTH}/${path}`, {
    method: request.method, headers: copy(SENT, request.headers), redirect: 'manual',
    body: request.method === 'POST' ? await request.text() : undefined
  });
  const headers = copy(RETURNED, answer.headers);
  headers.set('cache-control', 'no-store');
  answer.headers.getSetCookie().forEach((cookie) => headers.append('set-cookie', cookie));
  return new Response(answer.body, { status: answer.status, headers });
};
export { relay as GET, relay as POST };
