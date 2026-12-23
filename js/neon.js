/* Accès à Neon : comptes (Neon Auth), données (Data API) et fonction « api ».
   La session longue reste dans un cookie que le code ne peut pas lire. Seul un
   jeton court (15 minutes) est gardé ici, pour ne pas le redemander à chaque page. */
window.createRioDb = function (cfg) {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const authUrl = cfg.authProxy && !local ? cfg.authProxy : cfg.authUrl;
  const memory = {};
  const load = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return memory[key] || null; } };
  const save = (key, value) => {
    memory[key] = value;
    try { value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key); } catch (e) { /* stockage indisponible */ }
  };
  const SESSION = 'rio-session', VISITOR = 'rio-visitor';

  const auth = async (path, body, { root = authUrl, credentials = 'include' } = {}) => {
    const response = await fetch(root + path, {
      method: body ? 'POST' : 'GET', credentials,
      headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error(data?.message || `HTTP ${response.status}`), { code: data?.code || `HTTP_${response.status}` });
    return { data, headers: response.headers };
  };
  // Durée calculée à partir du jeton, pour ne pas dépendre de l'heure de l'appareil.
  const keepUntil = (token) => {
    const { iat, exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return Date.now() + (exp - iat - 60) * 1000;
  };
  // Plusieurs demandes simultanées partagent la même réponse.
  const once = (task) => { let running; return () => { running = running || task().finally(() => { running = null; }); return running; }; };

  const refreshSession = once(async () => {
    const { data, headers } = await auth('/get-session');
    const token = headers.get('set-auth-jwt');
    if (!data?.user || !token) { save(SESSION, null); return null; }
    const session = { token, until: keepUntil(token), user: { id: data.user.id, email: data.user.email, name: data.user.name } };
    save(SESSION, session);
    return session;
  });
  const visitorToken = once(async () => {
    // Sans cookie, donc sans relais : le catalogue reste lisible même si le relais tombe.
    const { data } = await auth('/token/anonymous', null, { root: cfg.authUrl, credentials: 'omit' });
    save(VISITOR, { token: data.token, until: keepUntil(data.token) });
    return data.token;
  });
  const getSession = async () => {
    const saved = load(SESSION);
    return !saved || saved.until > Date.now() ? saved : refreshSession();
  };
  const getToken = async () => {
    const session = await getSession();
    if (session) return session.token;
    const visitor = load(VISITOR);
    return visitor?.until > Date.now() ? visitor.token : visitorToken();
  };
  const withToken = async (url, init = {}) => {
    const send = async () => {
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${await getToken()}`);
      return fetch(url, { ...init, headers });
    };
    const response = await send();
    if (response.status !== 401) return response;
    [SESSION, VISITOR].forEach((key) => { const saved = load(key); if (saved) save(key, { ...saved, until: 0 }); });
    return send();
  };
  const startSession = async () => {
    const session = await refreshSession();
    // La connexion a réussi mais le navigateur a refusé le cookie.
    if (!session) throw Object.assign(new Error('cookie'), { code: 'COOKIE_BLOCKED' });
    return session.user;
  };

  const rest = new window.PostgrestClient(cfg.dataUrl, { fetch: withToken });
  return {
    from: (table) => rest.from(table),
    call: async (path, body) => {
      const response = await withToken(cfg.functionUrl + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(data.error || `HTTP ${response.status}`), { code: data.error });
      return data;
    },
    auth: {
      getUser: async () => (await getSession())?.user || null,
      signIn: async (email, password) => { await auth('/sign-in/email', { email, password }); return startSession(); },
      // Renvoie null si l'adresse doit d'abord être confirmée.
      signUp: async (email, password, name) => { const { data } = await auth('/sign-up/email', { email, password, name }); return data.token ? startSession() : null; },
      signOut: async () => { try { await auth('/sign-out', {}); } finally { save(SESSION, null); } },
      changePassword: (currentPassword, newPassword) => auth('/change-password', { currentPassword, newPassword, revokeOtherSessions: true }),
      sendResetCode: (email) => auth('/email-otp/request-password-reset', { email }),
      resetPassword: (email, otp, password) => auth('/email-otp/reset-password', { email, otp, password })
    }
  };
};
