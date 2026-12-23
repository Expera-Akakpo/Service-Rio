(async function () {
  const { db, put, $, $$ } = Rio;
  const user = await Rio.requireUser();
  const form = $('#profile-form'), notice = $('#notice'), pass = $('#password-form'), passNotice = $('#password-notice');
  Rio.bindPasswordToggles();
  let account, photo = null;
  try { account = await Rio.getAccount(); } catch (error) { console.error(error); Rio.setNotice(notice, 'Votre profil n\'a pas pu être chargé. Actualisez la page.'); return; }

  const table = account.business ? 'businesses' : 'profiles';
  const photoColumn = account.business ? 'logo_url' : 'photo';
  form.hidden = false;
  // Chaque champ porte le nom de sa colonne ; on n'affiche que ceux du type de compte.
  $$('[data-for]', form).forEach((el) => { el.hidden = el.dataset.for !== table; });
  const fields = $$('input[name], textarea[name]', form).filter((i) => !i.closest('[hidden]'));
  fields.forEach((i) => { i.value = account.row[i.name] || ''; });
  $('#account-email').value = user.email;
  const drawPhoto = (url) => put($('#photo'), Rio.avatar({ name: account.name, photo: url }, 'avatar-lg'));
  drawPhoto(account.photo);

  $('#photo-input').onchange = async (e) => {
    if (!e.target.files[0]) return;
    try { photo = await Rio.shrinkImage(e.target.files[0], 600); drawPhoto(URL.createObjectURL(photo)); } catch (error) { Rio.setNotice(notice, 'Cette image ne peut pas être lue.'); }
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(notice, '');
    if (!Rio.validate(form)) return;
    try {
      await Rio.busy($('[type=submit]', form), 'Enregistrement', async () => {
        const row = Object.fromEntries(fields.map((i) => [i.name, i.value.trim()]));
        if (photo) row[photoColumn] = await Rio.uploadFile(user.id, photo);
        const { data, error } = await db.from(table).update(row).eq('id', user.id).select('id');
        if (error) throw error;
        if (!data.length) throw new Error('Modification refusée');
        photo = null;
      });
      Rio.setNotice(notice, 'Profil enregistré.', 'ok');
    } catch (error) { console.error(error); Rio.setNotice(notice, "Le profil n'a pas pu être enregistré. Réessayez."); }
  });

  pass.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(passNotice, '');
    if (!Rio.validate(pass)) return;
    try {
      await Rio.busy($('[type=submit]', pass), 'Modification', async () => {
        const check = await db.auth.signInWithPassword({ email: user.email, password: pass.current.value });
        if (check.error) throw /invalid login/i.test(check.error.message) ? new Error('Le mot de passe actuel est incorrect.') : check.error;
        const { error } = await db.auth.updateUser({ password: pass.next.value });
        if (error) throw error;
      });
      pass.reset();
      Rio.setNotice(passNotice, 'Mot de passe modifié.', 'ok');
    } catch (error) { Rio.setNotice(passNotice, Rio.authError(error)); }
  });
})();
