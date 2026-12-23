(async function () {
  const { cfg, db, html, put, $, $$, icon, t } = Rio;
  const notice = $('#notice');
  const user = await Rio.getUser();
  let account = null, clientId = null;

  put($('#plans'), Object.entries(cfg.plans).map(([key, p]) => {
    const saving = Math.round(100 * (1 - p.price / (cfg.plans.monthly.price * p.months)));
    return html`<section class="panel plan ${key === 'yearly' ? 'best' : ''}"><h2>${t(p.name)}${saving > 0 ? html`<span class="badge badge-ok">${t("{n} % d'économie", { n: saving })}</span>` : ''}</h2>
      <p class="amount">${Number(p.price).toLocaleString(Rio.locale, { minimumFractionDigits: 2 })} $ US <small>${t('pour')} ${t(p.per)}</small></p>
      <ul class="checks"><li>${icon('check')}<span>Publication d'annonces</span></li><li>${icon('check')}<span>Page entreprise publique</span></li><li>${icon('check')}<span>Support prioritaire</span></li></ul>
      <button type="button" class="btn ${key === 'yearly' ? 'btn-primary' : 'btn-outline'} btn-block" data-plan="${key}">${t('Choisir {name}', { name: t(p.name).toLowerCase() })}</button><div data-paypal="${key}"></div></section>`;
  }));

  const showStatus = async () => {
    if (!user) return;
    account = await Rio.getAccount();
    if (!account.business) { Rio.setNotice(notice, 'Votre compte est un compte particulier : vous publiez gratuitement, sans abonnement.', 'info'); return; }
    const end = await Rio.getSubscriptionEnd();
    Rio.setNotice(notice, end ? t("Abonnement actif jusqu'au {date}. Un nouvel achat prolonge cette date.", { date: Rio.formatDate(end) }) : 'Aucun abonnement actif. Choisissez une formule pour publier.', end ? 'ok' : 'info');
  };
  showStatus().catch((error) => { console.error(error); Rio.setNotice(notice, "L'état de votre abonnement n'a pas pu être chargé."); });

  // PayPal n'est chargé que si la personne choisit une formule.
  let sdk;
  const loadPaypal = () => {
    sdk = sdk || (async () => {
      ({ clientId } = await db.call('/paypal'));
      if (!clientId) return;
      await new Promise((ok, fail) => {
        const s = document.createElement('script');
        s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD`;
        s.onload = ok; s.onerror = () => fail(new Error('PayPal'));
        document.head.append(s);
      });
    })();
    sdk.catch(() => { sdk = null; });
    return sdk;
  };
  const closeButtons = () => $$('[data-paypal]').forEach((d) => { d.innerHTML = ''; });

  $('#plans').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-plan]');
    if (!btn) return;
    if (!user) { location.href = Rio.loginUrl(); return; }
    if (!account) return;
    if (!account.business) { Rio.toast('Votre compte particulier publie déjà gratuitement.'); return; }
    const key = btn.dataset.plan;
    try { await Rio.busy(btn, 'Ouverture de PayPal', loadPaypal); } catch (error) { Rio.setNotice(notice, "PayPal n'a pas pu s'ouvrir. Vérifiez votre connexion ou désactivez votre bloqueur de publicité."); return; }
    if (!clientId) { Rio.setNotice(notice, t("Le paiement en ligne n'est pas encore ouvert. Écrivez à {email} pour activer votre abonnement.", { email: cfg.contactEmail }), 'info'); return; }
    closeButtons();
    // La commande, l'encaissement et l'ouverture de l'abonnement se font côté serveur.
    window.paypal.Buttons({
      createOrder: async () => (await db.call('/paypal/order', { plan: key })).id,
      onApprove: async ({ orderID }) => {
        try {
          await db.call('/paypal/capture', { orderId: orderID });
        } catch (error) {
          console.error(error);
          Rio.setNotice(notice, error.code === 'not_paid' ? "Le paiement n'a pas abouti. Réessayez." : t("L'abonnement n'a pas pu être activé. Si vous avez été débité, écrivez à {email} avec la référence {ref}.", { email: cfg.contactEmail, ref: orderID }));
          return;
        }
        closeButtons();
        Rio.toast('Abonnement activé');
        await showStatus();
      },
      onCancel: () => Rio.setNotice(notice, "Paiement annulé. Rien n'a été débité.", 'info'),
      onError: (error) => { console.error(error); Rio.setNotice(notice, "Le paiement n'a pas abouti. Réessayez."); }
    }).render($(`[data-paypal="${key}"]`));
  });
})();
