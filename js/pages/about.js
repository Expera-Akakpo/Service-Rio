(function () {
  const { db, $ } = Rio;
  const form = $('#contact-form'), notice = $('#notice');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(notice, '');
    if (!Rio.validate(form)) return;
    const { error } = await Rio.busy($('[type=submit]', form), 'Envoi', () => db.from('contact_messages').insert({ full_name: form.full_name.value.trim(), email: form.email.value.trim(), message: form.message.value.trim() }));
    if (error) { console.error(error); Rio.setNotice(notice, Rio.t("Le message n'est pas parti. Écrivez-nous à {email}.", { email: Rio.cfg.contactEmail })); return; }
    form.reset();
    Rio.setNotice(notice, 'Message envoyé. Nous vous répondrons par e-mail.', 'ok');
  });
})();
