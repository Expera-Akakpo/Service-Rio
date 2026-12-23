/* Cartes d'annonces, favoris et prise de contact avec le vendeur. */
Object.assign(Rio, (function () {
  const { db, html, put, $, $$, icon, label } = Rio;
  const COLUMNS = 'id, name, type, sub_type, price, description, cities, media, media_types, created_at, contact_whatsapp, contact_email, user_id';
  const known = new Map();

  const query = (options) => db.from('products').select(COLUMNS, options).eq('is_deleted', 'non');

  // Complète les annonces avec leur vendeur et leurs favoris.
  const enrich = async (products) => {
    if (!products.length) return products;
    const user = await Rio.getUser();
    const [sellers, likes] = await Promise.all([
      Rio.getSellers(products.map((p) => p.user_id)),
      db.from('likes').select('product_id, user_id').in('product_id', products.map((p) => p.id))
    ]);
    return products.map((p) => {
      const own = (likes.data || []).filter((l) => l.product_id === p.id);
      const full = { ...p, media: p.media || [], media_types: p.media_types || [], cities: p.cities || [], seller: sellers[p.user_id], likes: own.length, liked: !!user && own.some((l) => l.user_id === user.id) };
      known.set(String(p.id), full);
      return full;
    });
  };
  const load = async (request) => {
    const { data, error, count } = await request;
    if (error) throw error;
    return Object.assign(await enrich(data), { total: count });
  };

  const media = (p, i = 0, attrs = '') => {
    const url = p.media[i];
    if (!url) return icon('camera');
    return p.media_types[i] === 'video'
      ? html`<video src="${url}#t=0.1" muted playsinline preload="metadata"></video>`
      : html`<img src="${url}" alt="${attrs}" loading="lazy">`;
  };
  const cityText = (p) => p.cities.length > 1 ? `${p.cities[0]} + ${p.cities.length - 1}` : p.cities[0] || 'Ville non précisée';
  const likeButton = (p) => html`<button type="button" class="like" data-like="${p.id}" aria-pressed="${p.liked ? 'true' : 'false'}" aria-label="Ajouter aux favoris">${icon('heart')}<span>${p.likes || ''}</span></button>`;

  const card = (p) => html`<article class="pcard">
    <div class="pcard-media">${media(p)}${p.media.length > 1 ? html`<span class="media-count">${icon('camera')}${p.media.length}</span>` : ''}</div>
    ${likeButton(p)}
    <div class="pcard-body">
      <span class="price">${Rio.formatPrice(p)}</span>
      <h3 class="pcard-title"><a href="${Rio.productUrl(p.id)}">${p.name}</a></h3>
      <p class="pcard-meta">${icon('pin')}<span class="clip">${cityText(p)}</span></p>
      <a class="pcard-seller" href="${Rio.sellerUrl(p.user_id)}">${Rio.avatar(p.seller, 'avatar-xs')}<span class="clip">${p.seller.name}</span>${Rio.businessBadge(p.seller)}</a>
      <button type="button" class="btn btn-outline btn-sm btn-block" data-contact="${p.id}">Contacter</button>
    </div></article>`;
  const cards = (list) => list.map(card);
  const skeletons = (n) => Array.from({ length: n }, () => html`<div class="skeleton" aria-hidden="true"></div>`);

  /* ---------- Favoris ---------- */
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-like]');
    if (!btn) return;
    const user = await Rio.getUser();
    if (!user) { location.href = Rio.loginUrl(); return; }
    const p = known.get(btn.dataset.like);
    if (!p || p.busy) return;
    p.busy = true;
    const { error } = p.liked
      ? await db.from('likes').delete().match({ user_id: user.id, product_id: p.id })
      : await db.from('likes').insert({ user_id: user.id, product_id: p.id });
    p.busy = false;
    if (error) { Rio.toast("Le favori n'a pas pu être enregistré.", 'error'); return; }
    p.liked = !p.liked;
    p.likes += p.liked ? 1 : -1;
    $$('[data-like]').filter((b) => b.dataset.like === String(p.id)).forEach((b) => { b.setAttribute('aria-pressed', p.liked); $('span', b).textContent = p.likes || ''; });
    Rio.toast(p.liked ? 'Ajoutée à vos favoris' : 'Retirée de vos favoris');
    document.dispatchEvent(new CustomEvent('rio:like', { detail: p }));
  });

  /* ---------- Contact ---------- */
  const contactLinks = (p) => {
    const url = new URL(Rio.productUrl(p.id), location.href).href;
    const text = encodeURIComponent(`Bonjour, je suis intéressé(e) par votre annonce « ${p.name} » sur Service Rio.\n${url}`);
    const phone = Rio.whatsappNumber(p.contact_whatsapp);
    return {
      whatsapp: phone && `https://wa.me/${phone}?text=${text}`,
      email: p.contact_email && `mailto:${encodeURIComponent(p.contact_email).replace('%40', '@')}?subject=${encodeURIComponent(`Votre annonce : ${p.name}`)}&body=${text}`
    };
  };
  const contactButtons = (p) => {
    const { whatsapp, email } = contactLinks(p);
    return html`${whatsapp ? html`<a class="btn btn-whatsapp btn-block" href="${whatsapp}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp</a>` : ''}
      <button type="button" class="btn btn-teal btn-block" data-chat="${p.id}">${icon('chat')}Chat Service Rio</button>
      ${email ? html`<a class="btn btn-outline btn-block" href="${email}">${icon('mail')}E-mail</a>` : ''}`;
  };
  const openContact = (p) => {
    const dlg = Rio.openDialog(html`<h2>Contacter ${p.seller.name}</h2>
      <p class="muted">${p.name}, ${Rio.formatPrice(p)}</p>
      <div class="contact-choices">${contactButtons(p)}</div>
      <p class="muted" style="font-size:.9rem;margin-top:14px">Le paiement et la remise se règlent entre vous et le vendeur.</p>`);
    dlg.addEventListener('click', (e) => { if (e.target.closest('[data-chat]')) dlg.close(); });
  };
  const openChat = async (p) => {
    const user = await Rio.getUser();
    if (!user) { location.href = Rio.loginUrl(); return; }
    if (user.id === p.user_id) { Rio.toast("C'est votre propre annonce.", 'error'); return; }
    const dlg = Rio.openDialog(html`<h2>Message à ${p.seller.name}</h2>
      <form class="stack" style="margin-top:14px" novalidate>
        <div class="field"><label for="chat-text">À propos de « ${p.name} »</label>
        <textarea id="chat-text" required maxlength="2000">Bonjour, votre annonce est-elle toujours disponible ?</textarea></div>
        <div class="notice" hidden></div>
        <div class="row-end"><button class="btn btn-primary">${icon('send')}Envoyer</button></div></form>`);
    $('form', dlg).addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!Rio.validate(e.target)) return;
      const { error } = await Rio.busy($('.btn-primary', dlg), 'Envoi', () => db.from('messages').insert({ sender_id: user.id, receiver_id: p.user_id, product_id: p.id, content: $('#chat-text').value.trim() }));
      if (error) { Rio.setNotice($('.notice', dlg), "Le message n'est pas parti. Réessayez."); return; }
      put(e.target, html`<div class="notice notice-ok">${icon('check')}<span>Message envoyé à ${p.seller.name}.</span></div>
        <a class="btn btn-teal btn-block" href="messages.html?to=${p.user_id}">Voir la conversation</a>`);
    });
  };
  document.addEventListener('click', (e) => {
    const contact = e.target.closest('[data-contact]');
    const chat = e.target.closest('[data-chat]');
    if (contact) openContact(known.get(contact.dataset.contact));
    if (chat) openChat(known.get(chat.dataset.chat));
  });

  return { query, load, media, card, cards, skeletons, likeButton, contactButtons, cityText, label };
})());
