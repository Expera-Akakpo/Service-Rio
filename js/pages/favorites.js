(async function () {
  const { db, put, $, html } = Rio;
  const user = await Rio.requireUser();
  const list = $('#favorites');
  put(list, Rio.skeletons(4));
  const none = () => put(list, Rio.empty({ iconName: 'heart', title: 'Aucun favori', text: 'Touchez le cœur sur une annonce pour la retrouver ici.', action: html`<a class="btn btn-primary" href="products.html">Parcourir les annonces</a>` }));
  try {
    const { data, error } = await db.from('likes').select('product_id').eq('user_id', user.id);
    if (error) throw error;
    const products = data.length ? await Rio.load(Rio.query().in('id', data.map((l) => l.product_id)).order('created_at', { ascending: false })) : [];
    products.length ? put(list, Rio.cards(products)) : none();
    document.addEventListener('rio:like', (e) => {
      if (e.detail.liked) return;
      list.querySelector(`[data-like="${CSS.escape(String(e.detail.id))}"]`)?.closest('.pcard').remove();
      if (!list.children.length) none();
    });
  } catch (error) { console.error(error); put(list, Rio.errorBox()); }
})();
