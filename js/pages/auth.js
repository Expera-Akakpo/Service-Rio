(async function () {
  const { db, t, $, $$ } = Rio;
  const forms = { login: $('#login-form'), signup: $('#signup-form'), forgot: $('#forgot-form'), reset: $('#reset-form') };
  const notice = $('#auth-notice');
  Rio.bindPasswordToggles();

  const show = (name) => {
    Object.entries(forms).forEach(([k, f]) => { f.hidden = k !== name; });
    $('#auth-tabs').hidden = name === 'forgot' || name === 'reset';
    $$('#auth-tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.show === name));
    $('#auth-title').textContent = t({ login: 'Bon retour', signup: 'Créer votre compte', forgot: 'Mot de passe oublié', reset: 'Nouveau mot de passe' }[name]);
    Rio.setNotice(notice, '');
  };
  $$('[data-show]').forEach((b) => { b.onclick = () => show(b.dataset.show); });
  show(location.hash === '#inscription' ? 'signup' : 'login');
  if (await Rio.getUser().catch(() => null)) { location.replace(Rio.nextPage()); return; }
  if (new URLSearchParams(location.search).has('next')) Rio.setNotice(notice, 'Connectez-vous ou créez un compte pour continuer.', 'info');

  const onSubmit = (form, text, task) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(notice, '');
    if (!Rio.validate(form)) return;
    try { await Rio.busy($('[type=submit]', form), text, task); } catch (error) { console.error(error); Rio.setNotice(notice, Rio.authError(error)); }
  });
  const value = (form, name) => form.elements[name].value.trim();

  onSubmit(forms.login, 'Connexion', async () => {
    await db.auth.signIn(value(forms.login, 'email'), forms.login.password.value);
    location.href = Rio.nextPage();
  });
  onSubmit(forms.signup, 'Création', async () => {
    const f = forms.signup;
    const user = await Rio.signUp({
      email: value(f, 'email'), password: f.password.value,
      profile: { first_name: value(f, 'first'), last_name: value(f, 'last') }, details: { phone: value(f, 'phone') }
    });
    if (user) { location.href = Rio.nextPage(); return; }
    f.reset();
    show('login');
    Rio.setNotice(notice, 'Compte créé. Confirmez votre adresse avec le message reçu par e-mail, puis connectez-vous.', 'ok');
  });

  /* Mot de passe oublié : un code est envoyé par e-mail, puis saisi avec le nouveau mot de passe. */
  onSubmit(forms.forgot, 'Envoi', async () => {
    await db.auth.sendResetCode(value(forms.forgot, 'email'));
    show('reset');
    Rio.setNotice(notice, 'Si un compte existe avec cette adresse, un code vient de lui être envoyé.', 'ok');
  });
  onSubmit(forms.reset, 'Enregistrement', async () => {
    const email = value(forms.forgot, 'email'), password = forms.reset.password.value;
    await db.auth.resetPassword(email, value(forms.reset, 'code'), password);
    await db.auth.signIn(email, password);
    location.href = 'profile.html';
  });
})();
