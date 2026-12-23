(async function () {
  const { html, put, $, $$, icon, label, catalogUrl } = Rio;
  const id = new URLSearchParams(location.search).get('id');
  const root = $('#product');
  const missing = () => put(root, Rio.empty({ iconName: 'search', title: 'Cette annonce n\'existe plus', text: 'Elle a peut-être été vendue ou retirée par son auteur.', action: html`<a class="btn btn-primary" href="products.html">Voir les autres annonces</a>` }));
  if (!id) { missing(); return; }

  let p, user;
  try {
    [p] = await Rio.load(Rio.query().eq('id', id));
    user = await Rio.getUser();
  } catch (error) {
    // 22P02 : identifiant mal formé, donc annonce introuvable et non panne.
    if (error.code === '22P02') { missing(); return; }
    console.error(error); put(root, Rio.errorBox()); return;
  }
  if (!p) { missing(); return; }

  document.title = `${p.name} | Service Rio`;
  const mine = user?.id === p.user_id;
  put(root, html`
    <nav class="crumbs" aria-label="Fil d'Ariane"><a href="index.html">Accueil</a>${icon('right')}<a href="${catalogUrl({ type: p.type })}">${p.type}</a>${icon('right')}<a href="${catalogUrl({ type: p.type, sub: p.sub_type })}">${label(p.sub_type)}</a></nav>
    <div class="detail">
      <div class="detail-main">
        <div class="panel gallery ${p.media.length < 2 ? 'single' : ''}">
          ${p.media.length > 1 ? html`<div class="thumbs">${p.media.map((m, i) => html`<button type="button" data-shot="${i}" aria-label="Voir le média ${i + 1}">${Rio.media(p, i)}${p.media_types[i] === 'video' ? icon('play') : ''}</button>`)}</div>` : ''}
          <div class="gallery-stage" id="stage"></div>
        </div>
        <section class="panel"><h2>Description</h2><p class="prose">${p.description}</p></section>
        <section class="panel"><h2>Caractéristiques</h2><dl class="specs">
          <dt>Catégorie</dt><dd>${p.type}</dd><dt>Type</dt><dd>${label(p.sub_type)}</dd>
          <dt>Disponible à</dt><dd>${p.cities.join(', ') || 'Ville non précisée'}</dd><dt>Publiée le</dt><dd>${Rio.formatDate(p.created_at)}</dd></dl></section>
      </div>
      <aside class="buybox">
        <div class="panel stack">
          <h1>${p.name}</h1>
          <span class="price">${Rio.formatPrice(p)}</span>
          <ul class="facts"><li>${icon('pin')}${p.cities.join(', ') || 'Ville non précisée'}</li><li>${icon('clock')}${Rio.timeAgo(p.created_at)}</li></ul>
          ${mine ? html`<a class="btn btn-primary btn-block" href="form.html?id=${p.id}">${icon('edit')}Modifier mon annonce</a>` : Rio.contactButtons(p)}
          <div class="split"><button type="button" class="btn btn-outline btn-sm" id="fav" aria-pressed="false">${icon('heart')}<span></span></button><button type="button" class="btn btn-outline btn-sm" id="share">${icon('share')}Partager</button></div>
        </div>
        <div class="panel stack">
          <a class="seller-line" href="${Rio.sellerUrl(p.user_id)}">${Rio.avatar(p.seller)}<div><strong>${p.seller.name}</strong><span class="muted" id="seller-score"></span></div></a>
          ${Rio.businessBadge(p.seller)}
          <a class="btn btn-outline btn-block" href="${Rio.sellerUrl(p.user_id)}">Voir la page du vendeur</a>
        </div>
        <p class="safety">Voyez l'article avant de payer et n'envoyez pas d'argent à l'avance à une personne que vous ne connaissez pas. <a href="aide.html#securite">Conseils de sécurité</a></p>
      </aside>
    </div>`);

  const show = (i) => {
    put($('#stage'), p.media_types[i] === 'video' ? html`<video src="${p.media[i]}" controls playsinline></video>` : p.media[i] ? html`<img src="${p.media[i]}" alt="${p.name}">` : icon('camera'));
    $$('[data-shot]').forEach((b) => { +b.dataset.shot === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
  };
  $$('[data-shot]').forEach((b) => { b.onclick = () => show(+b.dataset.shot); });
  show(0);

  // Le bouton « Favori » réutilise le mécanisme des cartes.
  const fav = $('#fav');
  fav.dataset.like = p.id;
  const favText = () => { $('span', fav).textContent = `${p.liked ? 'En favori' : 'Favori'}${p.likes ? ` (${p.likes})` : ''}`; fav.setAttribute('aria-pressed', p.liked); };
  favText();
  document.addEventListener('rio:like', (e) => { if (e.detail.id === p.id) { p = e.detail; favText(); } });

  $('#share').onclick = async () => {
    if (navigator.share) { navigator.share({ title: p.name, url: location.href }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(location.href); Rio.toast('Lien copié'); } catch (e) { Rio.toast("Copiez l'adresse affichée par votre navigateur.", 'error'); }
  };

  Rio.db.from('seller_ratings').select('rating_type').eq('seller_id', p.user_id).then(({ data }) => {
    const total = data?.length || 0;
    $('#seller-score').textContent = total ? `${Math.round(100 * data.filter((r) => r.rating_type === 'like').length / total)} % d'avis positifs (${total})` : "Pas encore d'avis";
  });

  try {
    const [others, similar] = await Promise.all([
      Rio.load(Rio.query().eq('user_id', p.user_id).neq('id', p.id).order('created_at', { ascending: false }).limit(6)),
      Rio.load(Rio.query().eq('type', p.type).eq('sub_type', p.sub_type).neq('user_id', p.user_id).order('created_at', { ascending: false }).limit(6))
    ]);
    const row = (title, list) => list.length ? html`<section class="section"><div class="section-head"><h2>${title}</h2></div><div class="grid grid-row">${Rio.cards(list)}</div></section>` : '';
    put($('#related'), html`${row('Du même vendeur', others)}${row('Annonces similaires', similar)}`);
  } catch (error) { console.error(error); }
})();
