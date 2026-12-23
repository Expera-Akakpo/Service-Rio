(async function () {
  const { db, $, $$ } = Rio;
  const forms = { login: $('#login-form'), signup: $('#signup-form'), forgot: $('#forgot-form'), reset: $('#reset-form') };
  const notice = $('#auth-notice');
  Rio.bindPasswordToggles();
  const next = new URLSearchParams(location.search).get('next');

  const show = (name) => {
    Object.entries(forms).forEach(([k, f]) => { f.hidden = k !== name; });
    $('#auth-tabs').hidden = name === 'forgot' || name === 'reset';
    $$('#auth-tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.show === name));
    $('#auth-title').textContent = { login: 'Bon retour', signup: 'Créer votre compte', forgot: 'Mot de passe oublié', reset: 'Nouveau mot de passe' }[name];
    Rio.setNotice(notice, '');
  };
  $$('[data-show]').forEach((b) => { b.onclick = () => show(b.dataset.show); });

  // Le lien reçu par e-mail ouvre cette page avec une session de récupération.
  let recovering = /type=recovery/.test(location.hash) || new URLSearchParams(location.search).has('reset');
  db.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') { recovering = true; show('reset'); } });
  show(recovering ? 'reset' : location.hash === '#inscription' ? 'signup' : 'login');
  if (!recovering && await Rio.getUser()) { location.replace(Rio.nextPage()); return; }
  if (next && !recovering) Rio.setNotice(notice, 'Connectez-vous ou créez un compte pour continuer.', 'info');

  const onSubmit = (form, text, task) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(notice, '');
    if (!Rio.validate(form)) return;
    try { await Rio.busy($('[type=submit]', form), text, task); } catch (error) { console.error(error); Rio.setNotice(notice, Rio.authError(error)); }
  });

  onSubmit(forms.login, 'Connexion', async () => {
    const f = forms.login;
    const { error } = await db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) throw error;
    location.href = Rio.nextPage();
  });
  onSubmit(forms.signup, 'Création', async () => {
    const f = forms.signup;
    const { data, error } = await db.auth.signUp({
      email: f.email.value.trim(), password: f.password.value,
      options: { data: { first_name: f.first.value.trim(), last_name: f.last.value.trim(), phone: f.phone.value.trim() }, emailRedirectTo: new URL('login.html', location.href).href }
    });
    if (error) throw error;
    if (data.user && data.user.identities && !data.user.identities.length) throw new Error('already registered');
    if (!data.session) { f.reset(); show('login'); Rio.setNotice(notice, 'Compte créé. Ouvrez le lien reçu par e-mail pour confirmer votre adresse, puis connectez-vous.', 'ok'); return; }
    await Rio.createProfile(data.user);
    location.href = Rio.nextPage();
  });
  onSubmit(forms.forgot, 'Envoi', async () => {
    const { error } = await db.auth.resetPasswordForEmail(forms.forgot.email.value.trim(), { redirectTo: new URL('login.html?reset=1', location.href).href });
    if (error) throw error;
    Rio.setNotice(notice, 'Si un compte existe avec cette adresse, un lien vient de lui être envoyé.', 'ok');
  });
  onSubmit(forms.reset, 'Enregistrement', async () => {
    const { error } = await db.auth.updateUser({ password: forms.reset.password.value });
    if (error) throw /session/i.test(error.message) ? new Error('Ce lien a expiré. Demandez-en un nouveau depuis « Mot de passe oublié ».') : error;
    Rio.toast('Mot de passe modifié');
    location.href = 'profile.html';
  });
})();
