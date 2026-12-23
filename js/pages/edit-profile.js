(async function () {
  const { db, put, $, $$ } = Rio;
  const user = await Rio.requireUser();
  const form = $('#profile-form'), notice = $('#notice'), pass = $('#password-form'), passNotice = $('#password-notice');
  const PRIVATE = ['phone']; // colonnes de private_details ; les autres sont dans profiles
  Rio.bindPasswordToggles();
  let account, photo = null;
  try { account = await Rio.getAccount(); } catch (error) { console.error(error); Rio.setNotice(notice, 'Votre profil n\'a pas pu être chargé. Actualisez la page.'); return; }

  form.hidden = false;
  // Chaque champ porte le nom de sa colonne ; on n'affiche que ceux du type de compte.
  $$('[data-for]', form).forEach((el) => { el.hidden = el.dataset.for !== (account.business ? 'business' : 'person'); });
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
        const values = (keep) => Object.fromEntries(fields.filter((i) => PRIVATE.includes(i.name) === keep).map((i) => [i.name, i.value.trim()]));
        const row = values(false);
        if (photo) row.photo = await Rio.uploadFile(photo);
        const results = [
          await db.from('profiles').update(row).eq('id', user.id).select('id'),
          await db.from('private_details').upsert({ id: user.id, ...values(true) }).select('id')
        ];
        results.forEach(({ data, error }) => { if (error || !data.length) throw error || new Error('Modification refusée'); });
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
      await Rio.busy($('[type=submit]', pass), 'Modification', () => db.auth.changePassword(pass.current.value, pass.next.value));
      pass.reset();
      Rio.setNotice(passNotice, 'Mot de passe modifié.', 'ok');
    } catch (error) { Rio.setNotice(passNotice, Rio.authError(error)); }
  });
})();
