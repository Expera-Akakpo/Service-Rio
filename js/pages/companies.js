(async function () {
  const { db, html, put, $ } = Rio;
  const list = $('#companies'), search = $('#company-search');
  let companies = [];
  const show = () => {
    const words = search.value.trim().toLowerCase();
    const found = companies.filter((c) => [c.company_name, c.activity_sector, c.company_description, c.full_address].join(' ').toLowerCase().includes(words));
    put(list, found.length ? found.map((c) => html`<a class="panel company" href="${Rio.sellerUrl(c.id)}"><div class="seller-line">${Rio.avatar({ name: c.company_name, photo: c.photo })}<div><strong>${c.company_name}</strong><span class="muted">${c.activity_sector}</span></div></div>
      ${c.company_description ? html`<p>${c.company_description}</p>` : ''}</a>`)
      : Rio.empty({ iconName: 'building', title: words ? 'Aucune entreprise ne correspond' : 'Aucune entreprise inscrite pour le moment', action: html`<a class="btn btn-primary" href="register-business.html">Inscrire mon entreprise</a>` }));
  };
  const { data, error } = await db.from('profiles').select('id, company_name, photo, activity_sector, company_description, full_address').eq('is_business', true).order('company_name').limit(500);
  if (error) { console.error(error); put(list, Rio.errorBox()); return; }
  companies = data;
  search.oninput = show;
  show();
})();
