(async function () {
  const { cfg, db, html, put, $, $$, icon } = Rio;
  const notice = $('#notice');
  const user = await Rio.getUser();
  let account = null, end = null;

  const showStatus = async () => {
    if (!user) return;
    account = await Rio.getAccount();
    end = await Rio.getSubscriptionEnd(user.id);
    if (!account.business) Rio.setNotice(notice, 'Votre compte est un compte particulier : vous publiez gratuitement, sans abonnement.', 'info');
    else Rio.setNotice(notice, end ? `Abonnement actif jusqu'au ${Rio.formatDate(end)}. Un nouvel achat prolonge cette date.` : 'Aucun abonnement actif. Choisissez une formule pour publier.', end ? 'ok' : 'info');
  };
  put($('#plans'), Object.entries(cfg.plans).map(([key, p]) => {
    const saving = Math.round(100 * (1 - p.price / (cfg.plans.monthly.price * p.months)));
    return html`<section class="panel plan ${key === 'yearly' ? 'best' : ''}"><h2>${p.name}${saving > 0 ? html`<span class="badge badge-ok">${saving} % d'économie</span>` : ''}</h2>
      <p class="amount">${Number(p.price).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} $ US <small>pour ${p.per}</small></p>
      <ul class="checks">${['Publication d\'annonces', 'Page entreprise publique', 'Support prioritaire'].map((t) => html`<li>${icon('check')}${t}</li>`)}</ul>
      <button type="button" class="btn ${key === 'yearly' ? 'btn-primary' : 'btn-outline'} btn-block" data-plan="${key}">Choisir ${p.name.toLowerCase()}</button><div data-paypal="${key}"></div></section>`;
  }));
  showStatus().catch((error) => { console.error(error); Rio.setNotice(notice, "L'état de votre abonnement n'a pas pu être chargé."); });

  // PayPal n'est chargé que si la personne choisit une formule.
  let sdk;
  const loadPaypal = () => {
    sdk = sdk || new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = `https://www.paypal.com/sdk/js?client-id=${cfg.paypalClientId}&currency=USD`;
      s.onload = ok; s.onerror = () => { sdk = null; fail(new Error('PayPal')); };
      document.head.append(s);
    });
    return sdk;
  };
  const save = async (key, orderId) => {
    // Un renouvellement s'ajoute au temps restant au lieu de l'écraser.
    const start = await Rio.getSubscriptionEnd(user.id) || new Date();
    const stop = new Date(start);
    stop.setMonth(stop.getMonth() + cfg.plans[key].months);
    const { error } = await db.from('subscriptions').insert({ user_id: user.id, plan_type: key, start_date: start.toISOString(), end_date: stop.toISOString(), paypal_order_id: orderId });
    if (error) throw error;
  };
  $('#plans').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-plan]');
    if (!btn) return;
    if (!user) { location.href = Rio.loginUrl(); return; }
    if (!account) return;
    if (!account.business) { Rio.toast('Votre compte particulier publie déjà gratuitement.'); return; }
    const key = btn.dataset.plan, plan = cfg.plans[key];
    try { await Rio.busy(btn, 'Ouverture de PayPal', loadPaypal); } catch (error) { Rio.setNotice(notice, "PayPal n'a pas pu s'ouvrir. Vérifiez votre connexion ou désactivez votre bloqueur de publicité."); return; }
    $$('[data-paypal]').forEach((d) => { d.innerHTML = ''; });
    window.paypal.Buttons({
      createOrder: (_, actions) => actions.order.create({ purchase_units: [{ description: `Service Rio, abonnement ${plan.name.toLowerCase()}`, amount: { value: plan.price, currency_code: 'USD' } }] }),
      onApprove: async (data, actions) => {
        await actions.order.capture();
        try {
          await save(key, data.orderID);
          await showStatus();
          Rio.toast('Abonnement activé');
          $$('[data-paypal]').forEach((d) => { d.innerHTML = ''; });
        } catch (error) {
          console.error(error);
          Rio.setNotice(notice, `Votre paiement est passé mais l'abonnement n'a pas été activé. Écrivez à ${cfg.contactEmail} avec la référence ${data.orderID}.`);
        }
      },
      onCancel: () => Rio.setNotice(notice, "Paiement annulé. Rien n'a été débité.", 'info'),
      onError: (error) => { console.error(error); Rio.setNotice(notice, "Le paiement n'a pas abouti. Réessayez."); }
    }).render($(`[data-paypal="${key}"]`));
  });
})();
