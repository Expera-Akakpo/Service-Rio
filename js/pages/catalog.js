(async function () {
  const { cfg, html, put, $, icon, t, catalogUrl } = Rio;
  const PAGE_SIZE = 24;
  const params = new URLSearchParams(location.search);
  const state = Object.fromEntries(['q', 'type', 'sub', 'city', 'min', 'max', 'sort'].map((k) => [k, params.get(k) || '']));
  const pageNo = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const link = (change) => catalogUrl({ ...state, ...change });

  const title = state.q ? t('Résultats pour « {q} »', { q: state.q }) : t(state.sub || state.type || 'Toutes les annonces');
  $('#title').textContent = title;
  document.title = `${title} | Service Rio`;
  put($('#crumbs'), html`<a href="index.html">Accueil</a>${icon('right')}<a href="products.html">Annonces</a>
    ${state.type ? html`${icon('right')}<a href="${catalogUrl({ type: state.type })}">${t(state.type)}</a>` : ''}${state.sub ? html`${icon('right')}<span>${t(state.sub)}</span>` : ''}`);

  /* Filtres : tout est dans l'adresse, donc une recherche peut être partagée. */
  put($('#filter-cats'), html`<a href="${link({ type: '', sub: '' })}" ${state.type ? '' : html`aria-current="true"`}>Toutes les catégories</a>
    ${cfg.categories.map((c) => html`<a href="${link({ type: c.value, sub: '' })}" ${state.type === c.value && !state.sub ? html`aria-current="true"` : ''}>${t(c.value)}</a>
      ${state.type === c.value ? html`<ul>${c.children.map((s) => html`<li><a href="${link({ sub: s })}" ${state.sub === s ? html`aria-current="true"` : ''}>${t(s)}</a></li>`)}</ul>` : ''}`)}`);
  const form = $('#filter-form');
  put(form.city, html`<option value="">Toutes les villes</option>${cfg.cities.map((c) => html`<option>${c}</option>`)}`);
  ['city', 'min', 'max'].forEach((k) => { form[k].value = state[k]; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    location.href = link({ city: form.city.value, min: form.min.value, max: form.max.value });
  });
  form.city.onchange = () => form.requestSubmit();
  const sort = $('#sort');
  sort.value = state.sort;
  sort.onchange = () => { location.href = link({ sort: sort.value }); };
  $('.filters-open').onclick = () => $('.filters').classList.toggle('open');

  const chips = [
    state.q && [`« ${state.q} »`, { q: '' }], state.type && [t(state.type), { type: '', sub: '' }], state.sub && [t(state.sub), { sub: '' }],
    state.city && [state.city, { city: '' }], state.min && [t('Dès {price}', { price: `${cfg.currency} ${state.min}` }), { min: '' }], state.max && [t("Jusqu'à {price}", { price: `${cfg.currency} ${state.max}` }), { max: '' }]
  ].filter(Boolean);
  put($('#chips'), chips.map(([text, change]) => html`<a class="chip" href="${link(change)}" aria-label="${t('Retirer le filtre {name}', { name: text })}">${text}${icon('x')}</a>`));

  const list = $('#results');
  put(list, Rio.skeletons(8));
  try {
    let q = Rio.query({ count: 'exact' });
    // Ces caractères ont un sens spécial dans le filtre envoyé à la base.
    const words = state.q.replace(/[,()"%*\\:]/g, ' ').trim();
    if (words) {
      // On cherche aussi les sous-catégories par leur nom dans la langue affichée.
      const subs = cfg.categories.flatMap((c) => c.children).filter((s) => t(s).toLowerCase().includes(words.toLowerCase()));
      q = q.or([...['name', 'type', 'sub_type', 'description'].map((c) => `${c}.ilike."%${words}%"`), ...subs.map((s) => `sub_type.eq."${s}"`)].join(','));
    }
    if (state.type) q = q.eq('type', state.type);
    if (state.sub) q = q.eq('sub_type', state.sub);
    if (state.city) q = q.contains('cities', [state.city]);
    if (Number(state.min)) q = q.gte('price', Number(state.min));
    if (Number(state.max)) q = q.lte('price', Number(state.max));
    q = state.sort === 'prix' ? q.order('price', { ascending: true }) : state.sort === 'prix-desc' ? q.order('price', { ascending: false }) : q;
    const products = await Rio.load(q.order('created_at', { ascending: false }).range((pageNo - 1) * PAGE_SIZE, pageNo * PAGE_SIZE - 1));

    $('#count').textContent = Rio.plural(products.total || 0, 'annonce', 'annonces');
    put(list, products.length ? Rio.cards(products) : Rio.empty({
      iconName: 'search', title: 'Aucune annonce ne correspond',
      text: chips.length ? 'Retirez un filtre ou essayez un autre mot.' : 'Soyez la première personne à publier.',
      action: chips.length ? html`<a class="btn btn-outline" href="products.html">Effacer les filtres</a>` : html`<a class="btn btn-primary" href="form.html">Publier une annonce</a>`
    }));
    const pages = Math.ceil((products.total || 0) / PAGE_SIZE);
    if (pages > 1) {
      put($('#pager'), html`${pageNo > 1 ? html`<a class="btn btn-outline" href="${link({ page: pageNo - 1 })}">${icon('left')}Précédente</a>` : ''}
        <span>${t('Page {n} sur {total}', { n: pageNo, total: pages })}</span>${pageNo < pages ? html`<a class="btn btn-outline" href="${link({ page: pageNo + 1 })}">Suivante${icon('right')}</a>` : ''}`);
    }
  } catch (error) {
    console.error(error);
    put(list, Rio.errorBox());
  }
})();
