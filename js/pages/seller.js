(async function () {
  const { db, html, put, $, $$, icon } = Rio;
  const id = new URLSearchParams(location.search).get('id');
  const root = $('#seller');
  const missing = () => put(root, Rio.empty({ iconName: 'user', title: 'Vendeur introuvable', action: html`<a class="btn btn-primary" href="products.html">Voir les annonces</a>` }));
  if (!id) { missing(); return; }

  const user = await Rio.getUser();
  let seller, company, products;
  try {
    const [sellers, biz, list] = await Promise.all([
      Rio.getSellers([id]),
      db.from('businesses').select('activity_sector, company_description, full_address').eq('id', id).maybeSingle(),
      Rio.load(Rio.query().eq('user_id', id).order('created_at', { ascending: false }))
    ]);
    seller = sellers[id]; company = biz.data; products = list;
  } catch (error) {
    if (error.code === '22P02') { missing(); return; }
    console.error(error); put(root, Rio.errorBox()); return;
  }
  document.title = `${seller.name} | Service Rio`;
  const self = user?.id === id;

  put(root, html`
    <header class="panel seller-head">${Rio.avatar(seller, 'avatar-lg')}
      <div><h1>${seller.name}</h1><div class="seller-tags">${Rio.businessBadge(seller)}${company?.activity_sector ? html`<span>${company.activity_sector}</span>` : ''}<span>${Rio.plural(products.length, 'annonce', 'annonces')}</span></div></div>
      <div class="score" id="score"></div></header>
    <div class="tabs" role="tablist">
      ${[['ads', 'Annonces'], ['reviews', 'Avis'], ...(company ? [['about', 'Entreprise']] : [])].map(([k, t], i) => html`<button type="button" role="tab" id="tab-${k}" aria-controls="pane-${k}" aria-selected="${i ? 'false' : 'true'}">${t}</button>`)}
    </div>
    <section id="pane-ads" role="tabpanel" aria-labelledby="tab-ads"><div class="grid">${products.length ? Rio.cards(products) : Rio.empty({ iconName: 'tag', title: 'Aucune annonce en ligne', text: 'Ce vendeur ne propose rien pour le moment.' })}</div></section>
    <section id="pane-reviews" role="tabpanel" aria-labelledby="tab-reviews" hidden><div class="reviews-layout">
      <div class="panel" id="review-list"></div>
      <aside class="panel stack"><h2>Donner votre avis</h2>${self ? html`<p class="muted">Vous ne pouvez pas noter votre propre page.</p>` : user ? html`
        <div class="vote"><button type="button" class="btn btn-outline" data-vote="like">${icon('up')}Positif</button><button type="button" class="btn btn-outline" data-vote="dislike">${icon('thumbdown')}Négatif</button></div>
        <form class="stack" novalidate><div class="field"><label for="review-text">Commentaire</label><textarea id="review-text" required maxlength="1000" placeholder="Comment s'est passé l'échange ?"></textarea></div>
        <div class="notice" hidden></div><button class="btn btn-primary">Publier l'avis</button></form>` : html`<p class="muted">Connectez-vous pour noter ce vendeur.</p><a class="btn btn-primary" href="${Rio.loginUrl()}">Se connecter</a>`}</aside></div></section>
    ${company ? html`<section id="pane-about" class="panel" role="tabpanel" aria-labelledby="tab-about" hidden><p class="prose">${company.company_description || "Cette entreprise n'a pas encore ajouté de présentation."}</p>
      <dl class="specs" style="margin-top:18px">${company.activity_sector ? html`<dt>Secteur</dt><dd>${company.activity_sector}</dd>` : ''}${company.full_address ? html`<dt>Adresse</dt><dd>${company.full_address}</dd>` : ''}</dl></section>` : ''}`);

  const select = (tab) => $$('[role=tab]').forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', on); $(`#${t.getAttribute('aria-controls')}`).hidden = !on; });
  $$('[role=tab]').forEach((t) => { t.onclick = () => select(t); });
  if (location.hash === '#avis') select($('#tab-reviews'));

  const loadScore = async () => {
    const { data } = await db.from('seller_ratings').select('rating_type, rater_id').eq('seller_id', id);
    const all = data || [], likes = all.filter((r) => r.rating_type === 'like').length;
    put($('#score'), all.length ? html`<b>${Math.round(100 * likes / all.length)} %</b><span class="muted">d'avis positifs (${all.length})</span>` : html`<span class="muted">Pas encore d'avis</span>`);
    const own = user && all.find((r) => r.rater_id === user.id)?.rating_type;
    $$('[data-vote]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vote === own));
    return own;
  };
  const loadReviews = async () => {
    const { data, error } = await db.from('seller_reviews').select('*').eq('seller_id', id).eq('is_deleted', false).order('created_at', { ascending: false });
    if (error) { put($('#review-list'), Rio.errorBox()); return; }
    const authors = await Rio.getSellers(data.map((r) => r.reviewer_id));
    put($('#review-list'), data.length ? data.map((r) => { const a = authors[r.reviewer_id]; return html`<article class="review">${Rio.avatar(a)}<div><strong>${a.name}<small>${Rio.timeAgo(r.created_at)}</small></strong><p>${r.content}</p></div>
      ${user?.id === r.reviewer_id ? html`<button type="button" class="icon-btn" data-remove="${r.id}" aria-label="Supprimer mon avis">${icon('trash')}</button>` : html`<span></span>`}</article>`; })
      : html`<p class="muted">Aucun commentaire pour l'instant.</p>`);
  };
  let own = await loadScore();
  loadReviews();

  root.addEventListener('click', async (e) => {
    const vote = e.target.closest('[data-vote]');
    const remove = e.target.closest('[data-remove]');
    if (vote) {
      const type = vote.dataset.vote;
      const { error } = own === type
        ? await db.from('seller_ratings').delete().match({ seller_id: id, rater_id: user.id })
        : await db.from('seller_ratings').upsert({ seller_id: id, rater_id: user.id, rating_type: type }, { onConflict: 'seller_id,rater_id' });
      if (error) Rio.toast("Votre note n'a pas pu être enregistrée.", 'error');
      own = await loadScore();
    }
    if (remove && await Rio.confirmDialog('Supprimer votre avis ?', 'Il ne sera plus visible sur cette page.', 'Supprimer')) {
      const { error } = await db.from('seller_reviews').update({ is_deleted: true }).eq('id', remove.dataset.remove);
      if (error) Rio.toast("L'avis n'a pas pu être supprimé.", 'error');
      loadReviews();
    }
  });
  const form = $('form', root);
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!Rio.validate(form)) return;
      const { error } = await Rio.busy($('.btn-primary', form), 'Publication', () => db.from('seller_reviews').insert({ seller_id: id, reviewer_id: user.id, content: $('#review-text').value.trim() }));
      if (error) { Rio.setNotice($('.notice', form), error.code === '23505' ? 'Vous avez déjà laissé un avis à ce vendeur.' : "L'avis n'a pas pu être publié. Réessayez."); return; }
      form.reset();
      $('.notice', form).hidden = true;
      Rio.toast('Avis publié');
      loadReviews();
    });
  }
})();
