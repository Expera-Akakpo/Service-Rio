(async function () {
  const { db, $ } = Rio;
  const form = $('#business-form'), notice = $('#notice');
  Rio.bindPasswordToggles();
  if (await Rio.getUser().catch(() => null)) Rio.setNotice(notice, "Vous êtes déjà connecté. Déconnectez-vous d'abord pour créer un compte entreprise.", 'info');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(notice, '');
    if (!Rio.validate(form)) return;
    const pick = (...names) => Object.fromEntries(names.map((name) => [name, form.elements[name].value.trim()]));
    try {
      await Rio.busy($('[type=submit]', form), 'Création', async () => {
        const logo = form.logo.files[0] ? await Rio.shrinkImage(form.logo.files[0], 600) : null;
        const user = await Rio.signUp({
          email: form.email.value.trim(), password: form.password.value,
          profile: { is_business: true, ...pick('company_name', 'activity_sector', 'company_description', 'full_address') },
          details: pick('phone', 'registration_number', 'representative_name', 'representative_role')
        });
        if (!user) {
          form.reset();
          Rio.setNotice(notice, 'Compte créé. Confirmez votre adresse avec le message reçu par e-mail, puis connectez-vous.', 'ok');
          return;
        }
        // Un logo refusé ne doit pas empêcher la création du compte : il s'ajoute aussi depuis le profil.
        if (logo) {
          try { await db.from('profiles').update({ photo: await Rio.uploadFile(logo) }).eq('id', user.id); } catch (error) { console.error(error); }
        }
        location.href = 'abonnement.html';
      });
    } catch (error) { console.error(error); Rio.setNotice(notice, Rio.authError(error)); }
  });
})();
