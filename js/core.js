/* Fonctions communes à toutes les pages : accès aux données, session, affichage. */
window.Rio = (function () {
  const cfg = window.RIO_CONFIG;
  const db = window.createRioDb(cfg);
  const { t, locale } = window.RioI18n;

  /* ---------- HTML sûr ----------
     html`...${valeur}...` échappe toujours les valeurs insérées, sauf si elles
     viennent elles-mêmes de html`...`. Aucun texte saisi par un utilisateur ne
     peut donc être exécuté comme du code. Les textes fixes du gabarit sont traduits. */
  class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
  const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const render = (v) => {
    if (v === null || v === undefined || v === false || v === true) return '';
    if (v instanceof Safe) return v.s;
    if (Array.isArray(v)) return v.map(render).join('');
    return escape(v);
  };
  const html = (parts, ...values) => new Safe(window.RioI18n.template(parts).reduce((out, p, i) => out + p + (i < values.length ? render(values[i]) : ''), ''));
  const put = (el, content) => { el.innerHTML = render(content); return el; };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const icon = (name, cls = '') => new Safe(`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${window.RIO_ICONS[name] || ''}</svg>`);

  /* ---------- Formats ---------- */
  const formatPrice = (product) => {
    const n = Number(product.price);
    if (!n) return t(product.sub_type === 'Objets gratuits' ? 'Gratuit' : 'Prix à discuter');
    return `${cfg.currency} ${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  };
  const formatDate = (d) => new Date(d).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const timeAgo = (d) => {
    const days = Math.floor((Date.now() - new Date(d)) / 864e5);
    if (days < 1) return t("Aujourd'hui");
    if (days === 1) return t('Hier');
    if (days < 30) return t('Il y a {n} jours', { n: days });
    if (days < 60) return t('Il y a 1 mois');
    if (days < 365) return t('Il y a {n} mois', { n: Math.floor(days / 30) });
    return formatDate(d);
  };
  const plural = (n, one, many) => `${n.toLocaleString(locale)} ${t(n > 1 || (n === 0 && locale !== 'fr-FR') ? many : one)}`;
  /* Numéro au format international, ou '' si l'indicatif manque : mieux vaut masquer
     le bouton que d'ouvrir une conversation avec un inconnu. */
  const whatsappNumber = (raw) => {
    const text = String(raw || '').trim();
    const digits = text.replace(/\D/g, '').replace(/^00/, '');
    if (/^(809|829|849)\d{7}$/.test(digits) && !text.startsWith('+')) return `1${digits}`;
    const hasDialCode = text.startsWith('+') || text.startsWith('00') || digits.length >= 11;
    return hasDialCode && digits.length >= 8 && digits.length <= 15 ? digits : '';
  };
  const productUrl = (id) => `product-detail.html?id=${encodeURIComponent(id)}`;
  const sellerUrl = (id) => `avisprofile.html?id=${encodeURIComponent(id)}`;
  const catalogUrl = (params) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return `products.html${q.toString() ? `?${q}` : ''}`;
  };

  /* ---------- Session ---------- */
  const { getUser } = db.auth;
  const loginUrl = () => {
    const here = location.pathname.split('/').pop() + location.search;
    return `login.html?next=${encodeURIComponent(here || 'index.html')}`;
  };
  // Seules les pages du site sont acceptées après connexion (pas d'adresse externe).
  const nextPage = () => {
    const next = new URLSearchParams(location.search).get('next') || '';
    return /^[a-z0-9-]+\.html(\?[^#]*)?$/i.test(next) ? next : 'profile.html';
  };
  const requireUser = async () => {
    const user = await getUser();
    if (!user) { location.replace(loginUrl()); return new Promise(() => {}); }
    return user;
  };
  const logout = async () => { await db.auth.signOut(); location.href = 'index.html'; };

  /* ---------- Profils ---------- */
  const asSeller = (p) => ({
    id: p.id, business: p.is_business, photo: p.photo,
    name: (p.is_business ? p.company_name : `${p.first_name} ${p.last_name}`.trim()) || t(p.is_business ? 'Entreprise' : 'Utilisateur')
  });
  const sellerCache = new Map();
  const getSellers = async (ids) => {
    const missing = [...new Set(ids)].filter((id) => id && !sellerCache.has(id));
    if (missing.length) {
      const { data, error } = await db.from('profiles').select('id, is_business, first_name, last_name, company_name, photo').in('id', missing);
      if (error) throw error;
      data.forEach((p) => sellerCache.set(p.id, asSeller(p)));
    }
    return Object.fromEntries(ids.map((id) => [id, sellerCache.get(id) || { id, name: t('Utilisateur'), photo: null, business: false }]));
  };

  /* Compte connecté, avec sa fiche publique et ses données privées. */
  let accountPromise;
  const getAccount = () => {
    accountPromise = accountPromise || loadAccount();
    return accountPromise;
  };
  const loadAccount = async () => {
    const user = await getUser();
    if (!user) return null;
    const read = () => Promise.all(['profiles', 'private_details'].map((table) => db.from(table).select('*').eq('id', user.id).maybeSingle()));
    let [profile, details] = await read();
    if (!profile.error && !profile.data) {
      // Première connexion après confirmation de l'adresse, ou inscription interrompue.
      await createProfile(user);
      [profile, details] = await read();
    }
    if (profile.error || details.error) throw (profile.error || details.error);
    return { user, ...asSeller(profile.data), email: user.email, phone: details.data?.phone || '', row: { ...details.data, ...profile.data } };
  };

  /* Les réponses du formulaire d'inscription sont gardées sur l'appareil jusqu'à ce que
     la fiche soit enregistrée, au cas où l'adresse e-mail doit d'abord être confirmée. */
  const DRAFT = 'rio-signup';
  const signUp = async ({ email, password, profile, details }) => {
    const name = profile.is_business ? profile.company_name : `${profile.first_name} ${profile.last_name}`;
    try { localStorage.setItem(DRAFT, JSON.stringify({ email: email.toLowerCase(), profile, details })); } catch (e) { /* stockage indisponible */ }
    const user = await db.auth.signUp(email, password, name);
    if (user) await createProfile(user, { profile, details });
    return user;
  };
  const createProfile = async (user, form) => {
    if (!form) {
      try { form = JSON.parse(localStorage.getItem(DRAFT)); } catch (e) { form = null; }
      if (form?.email !== user.email) form = { profile: { first_name: user.name || user.email.split('@')[0] }, details: {} };
    }
    for (const [table, row] of [['private_details', form.details], ['profiles', form.profile]]) {
      const { error } = await db.from(table).insert({ id: user.id, ...row });
      if (error && error.code !== '23505') throw error;
    }
    try { localStorage.removeItem(DRAFT); } catch (e) { /* stockage indisponible */ }
  };
  const getSubscriptionEnd = async () => {
    const { data, error } = await db.from('subscriptions').select('end_date')
      .gt('end_date', new Date().toISOString()).order('end_date', { ascending: false }).limit(1);
    if (error) throw error;
    return data[0] ? new Date(data[0].end_date) : null;
  };

  /* ---------- Fichiers ---------- */
  const uploadFile = async (file) => {
    const { uploadUrl, publicUrl } = await db.call('/upload', { type: file.type, size: file.size });
    const response = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return publicUrl;
  };
  // Les photos de téléphone dépassent souvent la limite : on les réduit avant l'envoi.
  const shrinkImage = async (file, maxSide = 1600) => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.7, 0.55]) {
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
      if (blob && blob.size <= 1000 * 1024) return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
    }
    throw new Error(t('Cette image est trop lourde, même après réduction.'));
  };

  /* ---------- Petits composants ---------- */
  const avatar = (person, cls = '') => person?.photo
    ? html`<img class="avatar ${cls}" src="${person.photo}" alt="" loading="lazy">`
    : html`<span class="avatar avatar-initials ${cls}" aria-hidden="true">${(person?.name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>`;
  const businessBadge = (person) => person?.business ? html`<span class="badge badge-business">${icon('building')}Entreprise</span>` : '';
  const empty = ({ iconName = 'info', title, text = '', action = '' }) => html`
    <div class="empty">${icon(iconName)}<h3>${t(title)}</h3>${text && html`<p>${t(text)}</p>`}${action}</div>`;
  const errorBox = (text) => empty({ iconName: 'alert', title: 'Le chargement a échoué', text: text || 'Vérifiez votre connexion, puis réessayez.', action: html`<button class="btn btn-outline" onclick="location.reload()">Réessayer</button>` });

  const toast = (message, kind = 'ok') => {
    let zone = $('#toasts');
    if (!zone) { zone = document.createElement('div'); zone.id = 'toasts'; zone.setAttribute('role', 'status'); document.body.append(zone); }
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    put(el, html`${icon(kind === 'ok' ? 'check' : 'alert')}<span>${t(message)}</span>`);
    zone.append(el);
    setTimeout(() => el.remove(), 4500);
  };

  const openDialog = (content, cls = '') => {
    const dlg = document.createElement('dialog');
    dlg.className = `dialog ${cls}`;
    put(dlg, html`<button class="dialog-close icon-btn" aria-label="Fermer">${icon('x')}</button>${content}`);
    document.body.append(dlg);
    $('.dialog-close', dlg).onclick = () => dlg.close();
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
    dlg.showModal();
    return dlg;
  };
  const confirmDialog = (title, text, action) => new Promise((done) => {
    const dlg = openDialog(html`<h2>${t(title)}</h2><p class="muted">${t(text)}</p>
      <div class="row-end"><button class="btn btn-ghost" data-no>Annuler</button><button class="btn btn-danger" data-yes>${t(action)}</button></div>`, 'dialog-small');
    let ok = false;
    $('[data-no]', dlg).onclick = () => dlg.close();
    $('[data-yes]', dlg).onclick = () => { ok = true; dlg.close(); };
    dlg.addEventListener('close', () => done(ok));
  });

  // Désactive le bouton pendant une action et affiche les erreurs au même endroit.
  const busy = async (button, text, task) => {
    const before = button.innerHTML;
    button.disabled = true;
    put(button, html`<span class="spinner"></span>${t(text)}`);
    try { return await task(); } finally { button.disabled = false; button.innerHTML = before; }
  };
  const AUTH_ERRORS = {
    INVALID_EMAIL_OR_PASSWORD: 'E-mail ou mot de passe incorrect.',
    EMAIL_NOT_VERIFIED: "Confirmez d'abord votre adresse avec le message reçu par e-mail.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Un compte existe déjà avec cet e-mail. Connectez-vous.',
    PASSWORD_TOO_SHORT: 'Choisissez un mot de passe plus long (8 caractères au minimum).',
    INVALID_PASSWORD: 'Le mot de passe actuel est incorrect.',
    INVALID_OTP: 'Ce code est incorrect ou a expiré.',
    OTP_EXPIRED: 'Ce code est incorrect ou a expiré.',
    TOO_MANY_ATTEMPTS: 'Trop de tentatives. Demandez un nouveau code.',
    HTTP_429: 'Trop de tentatives. Patientez une minute, puis réessayez.',
    COOKIE_BLOCKED: 'Votre navigateur bloque le cookie de connexion. Autorisez les cookies pour ce site, puis réessayez.'
  };
  const authError = (error) => AUTH_ERRORS[error?.code]
    || (error instanceof TypeError ? 'Connexion impossible. Vérifiez votre accès à Internet.' : 'Une erreur est survenue. Réessayez.');
  const setNotice = (el, message, kind = 'error') => {
    el.hidden = !message;
    el.className = `notice notice-${kind}`;
    put(el, message ? html`${icon(kind === 'ok' ? 'check' : kind === 'info' ? 'info' : 'alert')}<span>${typeof message === 'string' ? t(message) : message}</span>` : '');
    if (message) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  // Affiche l'erreur sous chaque champ vide ou invalide ; renvoie true si tout est bon.
  const validate = (form) => {
    let first;
    $$('input, select, textarea', form).forEach((input) => {
      const field = input.closest('.field');
      if (!field || input.disabled || input.closest('[hidden]')) return;
      const hint = $('.field-error', field) || field.appendChild(Object.assign(document.createElement('p'), { className: 'field-error' }));
      let msg = '';
      const v = input.validity;
      if (v.valueMissing || (input.required && input.type !== 'file' && !input.value.trim())) msg = 'Ce champ est obligatoire.';
      else if (v.typeMismatch && input.type === 'email') msg = 'Saisissez une adresse du type nom@exemple.com.';
      else if (v.tooShort) msg = t('{n} caractères au minimum.', { n: input.minLength });
      else if (!v.valid) msg = 'Valeur invalide.';
      hint.textContent = t(msg);
      field.classList.toggle('has-error', !!msg);
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg && !first) first = input;
    });
    if (first) first.focus();
    return !first;
  };
  const bindPasswordToggles = () => $$('[data-toggle-password]').forEach((btn) => {
    const input = btn.parentElement.querySelector('input');
    put(btn, icon('eye'));
    btn.onclick = () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      put(btn, icon(show ? 'eyeoff' : 'eye'));
      btn.setAttribute('aria-label', t(show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'));
    };
  });

  /* ---------- Ville choisie ---------- */
  const getCity = () => { try { return localStorage.getItem('rio-city') || ''; } catch (e) { return ''; } };
  const setCity = (c) => { try { c ? localStorage.setItem('rio-city', c) : localStorage.removeItem('rio-city'); } catch (e) { /* stockage indisponible */ } };

  return {
    cfg, db, html, put, $, $$, icon, t, locale, formatPrice, formatDate, timeAgo, plural, whatsappNumber,
    productUrl, sellerUrl, catalogUrl, getUser, loginUrl, nextPage, requireUser, logout, getSellers, getAccount,
    signUp, getSubscriptionEnd, uploadFile, shrinkImage, avatar, businessBadge, empty, errorBox, toast,
    openDialog, confirmDialog, busy, authError, setNotice, validate, bindPasswordToggles, getCity, setCity
  };
})();
