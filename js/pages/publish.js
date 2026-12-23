(async function () {
  const { cfg, db, html, put, $, $$, icon, label } = Rio;
  const MAX = { image: 3, video: 2 }, MAX_BYTES = 1000 * 1024;
  const user = await Rio.requireUser();
  const form = $('#ad-form'), notice = $('#notice'), gate = $('#gate');
  const editId = new URLSearchParams(location.search).get('id');
  let account, existing;

  try {
    account = await Rio.getAccount();
    if (editId) {
      [existing] = await Rio.load(Rio.query().eq('id', editId).eq('user_id', user.id));
      if (!existing) { put(gate, Rio.empty({ iconName: 'alert', title: 'Annonce introuvable', text: "Elle a été supprimée ou n'appartient pas à ce compte.", action: html`<a class="btn btn-primary" href="profile.html">Voir mes annonces</a>` })); return; }
    } else if (account.business && !await Rio.getSubscriptionEnd(user.id)) {
      put(gate, Rio.empty({ iconName: 'card', title: 'Abonnement requis', text: 'Les comptes entreprise ont besoin d\'un abonnement actif pour publier.', action: html`<a class="btn btn-primary" href="abonnement.html">Choisir une formule</a>` }));
      return;
    }
  } catch (error) { console.error(error); put(gate, Rio.errorBox()); return; }

  /* Listes */
  const { type, sub, price } = form.elements;
  put(type, html`<option value="">Choisir</option>${cfg.categories.map((c) => html`<option value="${c.value}">${c.value}</option>`)}`);
  const fillSubs = () => {
    const cat = cfg.categories.find((c) => c.value === type.value);
    put(sub, html`<option value="">Choisir</option>${(cat?.children || []).map((s) => html`<option value="${s}">${label(s)}</option>`)}`);
    sub.disabled = !cat;
    $('#price-label').textContent = `${type.value === 'Emplois' ? 'Salaire' : 'Prix'} (${cfg.currency})`;
  };
  type.onchange = fillSubs;
  put($('#cities'), cfg.cities.map((c) => html`<label class="check"><input type="checkbox" name="cities" value="${c}">${c}</label>`));

  const contact = (check, input, initial, fallback) => {
    input.value = initial || fallback || '';
    check.checked = existing ? !!initial : !!fallback;
    const sync = () => { input.closest('.field').hidden = !check.checked; input.required = check.checked; };
    check.onchange = sync; sync();
  };
  contact(form.useWhatsapp, form.whatsapp, existing?.contact_whatsapp, account.phone);
  contact(form.useEmail, form.email, existing?.contact_email, account.email);

  /* Photos et vidéos : la première sert de couverture. */
  let media = (existing?.media || []).map((url, i) => ({ url, kind: existing.media_types[i] || 'image' }));
  const picker = $('#media-input'), mediaError = $('#media-error');
  const drawMedia = () => {
    put($('#media-list'), html`${media.map((m, i) => html`<div class="media-item">${m.kind === 'video' ? html`<video src="${m.url}" muted></video>` : html`<img src="${m.url}" alt="">`}
      <button type="button" class="icon-btn remove" data-remove="${i}" aria-label="Retirer ce fichier">${icon('x')}</button>
      ${i ? html`<button type="button" class="cover" data-cover="${i}">Mettre en couverture</button>` : html`<span class="cover">Couverture</span>`}</div>`)}`);
    $('#media-add').hidden = media.length >= MAX.image + MAX.video;
  };
  $('#media-list').addEventListener('click', (e) => {
    const { remove, cover } = (e.target.closest('button') || { dataset: {} }).dataset;
    if (remove) media.splice(+remove, 1);
    if (cover) media.unshift(media.splice(+cover, 1)[0]);
    if (remove || cover) drawMedia();
  });
  picker.onchange = async () => {
    mediaError.textContent = '';
    for (const file of picker.files) {
      const kind = file.type.startsWith('video/') ? 'video' : 'image';
      if (media.filter((m) => m.kind === kind).length >= MAX[kind]) { mediaError.textContent = kind === 'image' ? '3 photos au maximum.' : '2 vidéos au maximum.'; continue; }
      try {
        if (kind === 'video' && file.size > MAX_BYTES) throw new Error('Une vidéo ne peut pas dépasser 1 Mo.');
        const ready = kind === 'image' ? await Rio.shrinkImage(file) : file;
        media.push({ file: ready, url: URL.createObjectURL(ready), kind });
      } catch (error) { mediaError.textContent = error.name === 'InvalidStateError' ? `« ${file.name} » n'est pas une image lisible.` : error.message; }
    }
    picker.value = '';
    drawMedia();
  };
  drawMedia();

  if (existing) {
    document.title = 'Modifier mon annonce | Service Rio';
    $('#title').textContent = 'Modifier mon annonce';
    $('[type=submit]', form).textContent = 'Enregistrer les modifications';
    form.elements.name.value = existing.name;
    type.value = existing.type; fillSubs(); sub.value = existing.sub_type;
    price.value = existing.price;
    form.description.value = existing.description;
    $$('[name=cities]', form).forEach((c) => { c.checked = existing.cities.includes(c.value); });
  }
  form.hidden = false;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    Rio.setNotice(notice, '');
    const cities = $$('[name=cities]:checked', form).map((c) => c.value);
    const okFields = Rio.validate(form);
    mediaError.textContent = media.length ? '' : 'Ajoutez au moins une photo.';
    $('#cities-error').textContent = cities.length ? '' : 'Choisissez au moins une ville.';
    let okPhone = true;
    if (form.useWhatsapp.checked && form.whatsapp.value.trim() && !Rio.whatsappNumber(form.whatsapp.value)) {
      okPhone = false;
      form.whatsapp.closest('.field').querySelector('.field-error').textContent = 'Ajoutez l\'indicatif du pays. Exemple : +1 809 123 4567.';
    }
    if (!okFields || !media.length || !cities.length || !okPhone) { Rio.setNotice(notice, 'Complétez les champs signalés.'); return; }
    try {
      await Rio.busy($('[type=submit]', form), existing ? 'Enregistrement' : 'Publication', async () => {
        for (const m of media) if (m.file) { m.url = await Rio.uploadFile(user.id, m.file); delete m.file; }
        const row = {
          name: form.elements.name.value.trim(), type: type.value, sub_type: sub.value, price: Number(price.value) || 0,
          description: form.description.value.trim(), cities, media: media.map((m) => m.url), media_types: media.map((m) => m.kind),
          contact_whatsapp: form.useWhatsapp.checked ? `+${Rio.whatsappNumber(form.whatsapp.value)}` : null,
          contact_email: form.useEmail.checked ? form.email.value.trim() : null
        };
        const { data, error } = existing
          ? await db.from('products').update(row).eq('id', existing.id).select('id')
          : await db.from('products').insert({ ...row, user_id: user.id }).select('id');
        if (error) throw error;
        if (!data.length) throw new Error('Modification refusée par la base de données.');
        location.href = Rio.productUrl(data[0].id);
      });
    } catch (error) { console.error(error); Rio.setNotice(notice, `L'annonce n'a pas pu être enregistrée. ${error.message || ''}`); }
  });
})();
