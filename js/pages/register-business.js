(async function () {
  const { db, $ } = Rio;
  const form = $('#business-form'), notice = $('#notice');
  Rio.bindPasswordToggles();
  if (await Rio.getUser()) Rio.setNotice(notice, "Vous êtes déjà connecté. Déconnectez-vous d'abord pour créer un compte entreprise.", 'info');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(notice, '');
    if (!Rio.validate(form)) return;
    const v = (name) => form.elements[name].value.trim();
    try {
      await Rio.busy($('[type=submit]', form), 'Création', async () => {
        const logo = form.logo.files[0] ? await Rio.shrinkImage(form.logo.files[0], 600) : null;
        const { data, error } = await db.auth.signUp({
          email: v('email'), password: form.password.value,
          options: {
            emailRedirectTo: new URL('login.html', location.href).href,
            data: {
              is_business: true, full_name: v('representative_name'), phone: v('phone'), company_name: v('company_name'), registration_number: v('registration_number'),
              full_address: v('full_address'), activity_sector: v('activity_sector'), company_description: v('company_description'),
              representative_name: v('representative_name'), representative_role: v('representative_role')
            }
          }
        });
        if (error) throw error;
        if (data.user && data.user.identities && !data.user.identities.length) throw new Error('already registered');
        if (!data.session) {
          form.reset();
          Rio.setNotice(notice, `Compte créé. Ouvrez le lien reçu par e-mail pour confirmer votre adresse, puis connectez-vous.${logo ? ' Vous pourrez ajouter votre logo depuis « Modifier mon profil ».' : ''}`, 'ok');
          return;
        }
        // Un logo refusé ne doit pas empêcher la création de la fiche.
        const url = logo ? await Rio.uploadFile(data.user.id, logo).catch((err) => { console.error(err); return null; }) : null;
        await Rio.createProfile(data.user, url);
        location.href = 'abonnement.html';
      });
    } catch (error) { console.error(error); Rio.setNotice(notice, Rio.authError(error)); }
  });
})();
