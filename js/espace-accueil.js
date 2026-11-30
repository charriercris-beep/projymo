/* Immo360 NC — « Mon espace » plus accueillant, et catégories en icônes sur l'accueil
 * Mon espace (tous les profils) : salutation personnelle, « Votre parcours » en étapes (où j'en suis, quoi faire
 * ensuite), grandes tuiles colorées pour chaque action, chiffres RÉELS seulement. Acheteur, vendeur et agence :
 * tableau de bord complet ; professionnels : l'en-tête et les tuiles s'ajoutent au-dessus de leur tableau métier.
 * Accueil : barre de catégories (Vue mer, Piscine, Maison et jardin…) qui filtre les annonces d'un geste.
 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reel = () => !!(window.IMMO_SYNC && IMMO_SYNC.uid);
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const ic = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const prenom = () => { const n = ((typeof APP_STATE !== 'undefined' && APP_STATE.user && APP_STATE.user.nom) || '').trim(); return !n || /^demo$/i.test(n) ? '' : n.split(/\s+/)[0]; };
  const salut = () => { const h = new Date(new Date().toLocaleString('en-US', { timeZone: 'Pacific/Noumea' })).getHours(); return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour'; };
  const nonLus = () => (typeof CONVERSATIONS !== 'undefined' ? CONVERSATIONS : []).reduce((a, c) => a + (c.unread || 0), 0);
  const favs = () => { const f = window.IMMO_CARDS && IMMO_CARDS.favs ? IMMO_CARDS.favs() : null; return f ? (f.size != null ? f.size : f.length || 0) : 0; };

  /* ---------- Briques ---------- */
  function entete(titre, sous, couleur) {
    return `<div class="ea-hd" style="--c:${couleur}"><div><h1>${salut()}${prenom() ? ' ' + E(prenom()) : ''} <span class="ea-wave" aria-hidden="true">👋</span></h1><p>${E(titre)}</p>${sous ? `<small>${sous}</small>` : ''}</div>
      <div class="ea-hd-art" aria-hidden="true"><svg viewBox="0 0 120 80"><circle cx="92" cy="22" r="12" fill="#F7C873"/><path d="M0 62c18-10 36-10 54 0s36 10 66-2v20H0z" fill="#35C3BC" opacity=".55"/><path d="M0 70c20-8 40-8 60 0s40 8 60-2v12H0z" fill="#0A7A84" opacity=".7"/><path d="M30 60V44l12-10 12 10v16z" fill="#fff"/><rect x="38" y="50" width="8" height="10" fill="#0B3954"/></svg></div></div>`;
  }
  function parcours(titre, etapes) {
    const cur = Math.max(0, etapes.findIndex(e => !e.fait)), fin = etapes.every(e => e.fait), pct = Math.round(etapes.filter(e => e.fait).length / etapes.length * 100);
    const e = fin ? null : etapes[cur];
    return `<section class="ea-pc"><div class="ea-pc-h"><b>${E(titre)}</b><span>${pct} %</span></div>
      <div class="ea-bar"><i style="width:${pct}%"></i></div>
      <ol class="ea-et">${etapes.map((x, i) => `<li class="${x.fait ? 'fait' : i === cur ? 'en' : ''}"><span>${x.fait ? '✓' : i + 1}</span><em>${E(x.t)}</em></li>`).join('')}</ol>
      ${e ? `<div class="ea-next"><div><small>Prochaine étape</small><b>${E(e.quoi)}</b></div><button type="button" class="btn btn-gold" data-ea-go="${E(e.go)}">${E(e.btn || 'C\'est parti')}</button></div>` : '<div class="ea-next ok"><b>Bravo, tout est fait !</b></div>'}</section>`;
  }
  function tuiles(l) {
    return `<div class="ea-tu">${l.map(t => `<button type="button" class="ea-t" style="--c:${t.c}" data-ea-go="${E(t.go)}"><span class="ea-ti">${ic(t.ic)}</span><b>${E(t.t)}</b><small>${E(t.s)}</small>${t.n ? `<em class="ea-n">${E(t.n)}</em>` : ''}</button>`).join('')}</div>`;
  }
  const chiffres = l => `<div class="ea-ch">${l.map(x => `<div><b>${E(x[0])}</b><span>${E(x[1])}</span></div>`).join('')}</div>`;
  function monter(el, html) {
    el.innerHTML = `<div class="ea">${html}</div>`;
    el.querySelectorAll('[data-ea-go]').forEach(b => b.onclick = () => { const g = b.dataset.eaGo; if (g === 'accueil') { if (typeof showLanding === 'function') showLanding(); setTimeout(() => { const i = $('lp-ai-q'); if (i) i.focus(); }, 300); } else if (typeof go === 'function') go(g); });
  }

  /* ---------- Acheteur ---------- */
  function acheteur(el) {
    const al = lire('immo360.alertes.v1', []), fin = lire('immo360.fin.v1', []).filter(d => d.source === 'acheteur'), sim = lire('immo360.sim.v1', null);
    const visites = (typeof CONVERSATIONS !== 'undefined' ? CONVERSATIONS : []).some(c => (c.messages || []).some(m => m.from === 'me' && /^Demande de visite/.test(m.text)));
    const contact = (typeof CONVERSATIONS !== 'undefined' ? CONVERSATIONS : []).some(c => c.reel && (c.messages || []).some(m => m.from === 'me'));
    monter(el, entete('Trouvons ensemble le bien qui vous ressemble.', '', '#0A7A84')
      + parcours('Votre parcours d\'achat', [
        { t: 'Budget', fait: !!(sim || fin.length), quoi: 'Calculez votre budget réel, frais de notaire compris', go: 'capacite', btn: 'Calculer mon budget' },
        { t: 'Recherche', fait: !!(al.length || favs()), quoi: 'Décrivez le bien idéal et créez une alerte', go: 'accueil', btn: 'Décrire ma recherche' },
        { t: 'Contact', fait: contact, quoi: 'Écrivez au vendeur d\'un bien qui vous plaît', go: 'marketplace', btn: 'Voir les annonces' },
        { t: 'Visite', fait: visites, quoi: 'Demandez une visite depuis la fiche du bien', go: 'marketplace', btn: 'Voir les annonces' },
        { t: 'Financement', fait: !!fin.length, quoi: 'Faites étudier votre prêt par une banque ou un courtier', go: 'capacite', btn: 'Demander une étude' }])
      + tuiles([
        { ic: 'search', t: 'Chercher un bien', s: 'En une phrase, comme vous le diriez', go: 'accueil', c: '#0A7A84' },
        { ic: 'heart', t: 'Mes favoris', s: 'Les biens que vous avez gardés', go: 'marketplace', c: '#E8704F', n: favs() || '' },
        { ic: 'bell', t: 'Mes alertes', s: al.length ? al.length + ' recherche(s) suivie(s)' : 'Soyez prévenu des nouveaux biens', go: 'matching', c: '#D9861B' },
        { ic: 'wallet', t: 'Mon budget', s: 'Mensualité, frais, aides', go: 'capacite', c: '#2F6FDB' },
        { ic: 'chat', t: 'Messages', s: 'Vos échanges avec les vendeurs', go: 'messagerie', c: '#7A4CC2', n: nonLus() || '' },
        { ic: 'chart', t: 'Comparer', s: 'Côte à côte, sans vous tromper', go: 'comparateur', c: '#2E9D5F' }]));
  }

  /* ---------- Vendeur ---------- */
  function vendeur(el) {
    const ann = window.IMMO_ANN ? IMMO_ANN.mine() : [], pub = ann.filter(a => a.publie);
    const est = (() => { try { const v = JSON.parse(sessionStorage.getItem('immo360.val.v1') || 'null'); return !!(v && v.bien && v.bien.surface); } catch (_) { return false; } })();
    const media = ann.some(a => a.film || a.visite3d || (a.nbPhotos || 0) >= 5);
    const recu = (typeof CONVERSATIONS !== 'undefined' ? CONVERSATIONS : []).some(c => c.reel);
    monter(el, entete('Vendons votre bien au bon prix, sans stress.', '', '#E8704F')
      + parcours('Votre parcours de vente', [
        { t: 'Estimation', fait: est || ann.length > 0, quoi: 'Découvrez combien vaut votre bien (2 minutes)', go: 'valorisation', btn: 'Estimer mon bien' },
        { t: 'Annonce', fait: pub.length > 0, quoi: 'Publiez votre annonce : l\'aperçu se remplit en direct', go: 'depot', btn: 'Déposer mon annonce' },
        { t: 'Photos et film', fait: media, quoi: 'Ajoutez un film de visite : filmez, le site fait le montage', go: 'visite', btn: 'Créer mon film' },
        { t: 'Contacts', fait: recu, quoi: 'Partagez votre annonce pour attirer les acheteurs', go: 'mes-annonces', btn: 'Partager mon annonce' },
        { t: 'Vente', fait: ann.some(a => a.statut === 'Vendu'), quoi: 'Organisez les visites et répondez aux acheteurs', go: 'messagerie', btn: 'Mes messages' }])
      + (pub.length ? chiffres([[pub.length, 'annonce' + (pub.length > 1 ? 's' : '') + ' en ligne'], [nonLus(), 'message' + (nonLus() > 1 ? 's' : '') + ' non lu' + (nonLus() > 1 ? 's' : '')], [ann.filter(a => a.film || a.visite3d).length, 'film / visite 3D']]) : '')
      + tuiles([
        { ic: 'tag', t: 'Estimer mon bien', s: 'Prix détaillé, gratuit', go: 'valorisation', c: '#0A7A84' },
        { ic: 'home', t: 'Déposer une annonce', s: 'En 5 étapes simples', go: 'depot', c: '#E8704F' },
        { ic: 'video', t: 'Film de visite', s: 'Avec vos photos ou une vidéo', go: 'visite', c: '#7A4CC2' },
        { ic: 'folder', t: 'Mes annonces', s: ann.length ? ann.length + ' annonce(s)' : 'Retrouvez et partagez-les', go: 'mes-annonces', c: '#2F6FDB' },
        { ic: 'chat', t: 'Messages', s: 'Les acheteurs intéressés', go: 'messagerie', c: '#D9861B', n: nonLus() || '' },
        { ic: 'hammer', t: 'Devis d\'artisans', s: 'Rafraîchir avant de vendre', go: 'artisans', c: '#2E9D5F' }]));
  }

  /* ---------- Agence ---------- */
  function agence(el) {
    const n = v => { try { return v().length; } catch (_) { return 0; } };
    const m = n(() => MANDATS), cl = n(() => CRM_CLIENTS), vi = n(() => VISITES), ann = window.IMMO_ANN ? IMMO_ANN.mine().filter(a => a.publie).length : 0;
    const prof = lire('immo360.agence.v1', null);
    monter(el, entete('Votre agence, tout au même endroit.', '', '#2F6FDB')
      + parcours('Bien démarrer sur Immo360', [
        { t: 'Mon agence', fait: !!(prof && (Array.isArray(prof) ? prof.length : (prof.nom || prof.logo))), quoi: 'Ajoutez le nom et le logo de votre agence', go: 'agt-profil', btn: 'Compléter mon agence' },
        { t: 'Annonces', fait: ann > 0, quoi: 'Publiez vos biens : logo de l\'agence inclus', go: 'depot', btn: 'Déposer une annonce' },
        { t: 'Mandats', fait: m > 0, quoi: 'Enregistrez vos mandats et leurs échéances', go: 'mandats', btn: 'Créer un mandat' },
        { t: 'Clients', fait: cl > 0, quoi: 'Ajoutez vos acheteurs : Immo360 leur propose les biens', go: 'crm', btn: 'Ajouter un client' }])
      + chiffres([[ann, 'annonces en ligne'], [m, 'mandats'], [cl, 'clients'], [vi, 'rendez-vous'], [nonLus(), 'messages non lus']])
      + tuiles([
        { ic: 'home', t: 'Déposer un bien', s: 'Avec film et visite 3D', go: 'depot', c: '#0A7A84' },
        { ic: 'file', t: 'Mandats', s: 'Échéances et renouvellements', go: 'mandats', c: '#2F6FDB' },
        { ic: 'users', t: 'Clients', s: 'Acheteurs, vendeurs, relances', go: 'crm', c: '#E8704F' },
        { ic: 'calendar', t: 'Rendez-vous', s: 'Visites et comptes-rendus', go: 'visites', c: '#D9861B' },
        { ic: 'chart', t: 'Statistiques', s: 'Vues et contacts réels', go: 'statsannonces', c: '#7A4CC2' },
        { ic: 'chat', t: 'Messages', s: 'Prospects classés par l\'IA', go: 'messagerie', c: '#2E9D5F', n: nonLus() || '' }]));
  }

  /* ---------- Professionnels : en-tête et tuiles au-dessus du tableau métier ---------- */
  const ICP = { 'art-demandes': 'hammer', 'art-devis': 'file', 'art-profil': 'star', 'bnk-dossiers': 'folder', 'bnk-simu': 'wallet', 'bnk-baremes': 'scale', 'not-dossiers': 'folder', 'not-echeancier': 'calendar', 'not-frais': 'scale', messagerie: 'chat' };
  const COUL = ['#0A7A84', '#E8704F', '#2F6FDB', '#7A4CC2', '#D9861B', '#2E9D5F'];
  const TXT = { art: 'Recevez les demandes de travaux près de chez vous.', bnk: 'Les projets de financement des acheteurs, au même endroit.', not: 'Suivez vos dossiers de vente en toute clarté.', diag: 'Vos missions de diagnostic, simplement.', geo: 'Vos missions de bornage et de mesurage.', ass: 'Les demandes d\'assurance des propriétaires.' };
  function pro(prof, f0) {
    return el => {
      const menu = (typeof MENUS !== 'undefined' && MENUS[prof]) || [];
      const l = menu.flatMap(it => it.sub ? it.sub : [it]).filter(x => x.k !== 'dashboard').slice(0, 6)
        .map((x, i) => ({ ic: ICP[x.k] || (/missions/.test(x.k) ? 'folder' : /profil/.test(x.k) ? 'star' : 'sparkle'), t: x.l, s: '', go: x.k, c: COUL[i % COUL.length], n: x.k === 'messagerie' ? (nonLus() || '') : '' }));
      el.innerHTML = '';
      const haut = document.createElement('div'); haut.className = 'ea';
      haut.innerHTML = entete(TXT[prof] || 'Bienvenue dans votre espace.', '', '#0A7A84') + tuiles(l);
      const bas = document.createElement('div'); bas.className = 'ea-pro';
      el.appendChild(haut); el.appendChild(bas);
      haut.querySelectorAll('[data-ea-go]').forEach(b => b.onclick = () => go(b.dataset.eaGo));
      f0(bas);
      bas.querySelectorAll('h1,h2,h3,b,div').forEach(h => { if (h.children.length === 0 && /^Bonjour\b/.test(h.textContent.trim())) h.style.display = 'none'; }); // salutation déjà en haut
    };
  }

  /* ---------- Branchements ---------- */
  const D = window.IMMO_DASH = window.IMMO_DASH || {};
  Object.keys(D).forEach(k => { if (typeof D[k] === 'function') D[k] = pro(k, D[k]); });
  Object.assign(D, { buy: acheteur, sell: vendeur, agt: agence });

  /* ---------- Accueil : catégories ---------- */
  const PR = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const txt = b => PR([b.titre, b.desc || b.description, (b.features || []).join(' ')].join(' '));
  const CATS = [
    { id: 'tout', t: 'Tout voir', svg: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>', f: () => true },
    { id: 'mer', t: 'Vue mer', svg: '<path d="M2 15c3-2 5-2 8 0s5 2 8 0 3-1 4-1"/><path d="M2 19c3-2 5-2 8 0s5 2 8 0 3-1 4-1"/><circle cx="17" cy="7" r="3"/>', f: b => /vue (sur (la )?)?mer|lagon|ocean|front de mer/.test(txt(b)) },
    { id: 'piscine', t: 'Piscine', svg: '<path d="M2 17c3-2 5-2 8 0s5 2 8 0 3-1 4-1"/><path d="M7 15V5a2 2 0 014 0M13 15V5a2 2 0 014 0"/><path d="M7 9h10"/>', f: b => /piscine/.test(txt(b)) },
    { id: 'jardin', t: 'Maison et jardin', svg: '<path d="M3 11l6-5 6 5v8H3z"/><path d="M19 19v-6"/><circle cx="19" cy="10" r="3"/>', f: b => /Maison|Villa/.test(b.type) && /jardin|terrain/.test(txt(b)) },
    { id: 'appart', t: 'Appartements', svg: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>', f: b => /Appartement|Studio/.test(b.type) },
    { id: 'budget', t: 'Petit budget', svg: '<path d="M4 9h16v10H4z"/><path d="M8 9V7a4 4 0 018 0v2"/><circle cx="12" cy="14" r="2"/>', f: b => b.prix > 0 && b.prix <= 25000000 },
    { id: 'investir', t: 'Investir', svg: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>', f: b => b.type === 'Studio' || /rendement|locataire|investis|meubl/.test(txt(b)) },
    { id: 'neuf', t: 'Neuf ou rénové', svg: '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>', f: b => /neuf|renove|renovation|recent|construction 20[12]/.test(txt(b)) },
    { id: 'prestige', t: 'Prestige', svg: '<path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18M9 3l3 18 3-18"/>', f: b => b.prix >= 80000000 },
    { id: 'terrain', t: 'Terrains', svg: '<path d="M3 20h18"/><path d="M5 20l5-9 4 6 3-4 4 7"/>', f: b => b.type === 'Terrain' },
    { id: 'immersif', t: 'Visite immersive', svg: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>', f: b => !!(b.visite3d || b.film) }
  ];
  let cat = 'tout';
  function barre() {
    const sec = $('section-annonces'); if (!sec || $('cat-bar')) return;
    const d = document.createElement('div'); d.id = 'cat-bar'; d.className = 'cat-bar'; d.setAttribute('role', 'toolbar'); d.setAttribute('aria-label', 'Catégories');
    d.innerHTML = CATS.map(c => `<button type="button" data-cat="${c.id}" class="${c.id === cat ? 'on' : ''}" aria-pressed="${c.id === cat}"><svg viewBox="0 0 24 24" aria-hidden="true">${c.svg}</svg><span>${E(c.t)}</span></button>`).join('');
    const hd = sec.querySelector('.lp-sechead'); (hd || sec.firstElementChild).after(d);
    d.onclick = e => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; d.querySelectorAll('[data-cat]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); filtrer(); };
  }
  function filtrer() {
    const grid = $('landing-biens-grid'), count = $('ld-simple-count'), h2 = $('section-annonces') && $('section-annonces').querySelector('h2');
    if (cat === 'tout') { if (h2) h2.textContent = 'Annonces récentes'; if (typeof buildLandingBiensSimple === 'function') buildLandingBiensSimple(); return; }
    if (window.IMMO_RECHERCHE && IMMO_RECHERCHE.effacer && $('rq-head') && !$('rq-head').hidden) { const r = $('rq-head'); r.hidden = true; }
    const C = CATS.find(c => c.id === cat), l = (typeof BIENS_DATA !== 'undefined' ? BIENS_DATA : []).filter(b => b.statut === 'En vente' && C.f(b));
    if (h2) h2.textContent = C.t;
    if (count) count.textContent = l.length ? l.length + ' bien' + (l.length > 1 ? 's' : '') + ' à vendre' : '';
    if (grid) grid.innerHTML = l.length ? IMMO_CARDS.grid(window.IMMO_OPT ? IMMO_OPT.sort(l) : l, { open: 'openLandingBien' })
      : `<div class="pc-empty"><svg class="i" aria-hidden="true"><use href="#i-search"/></svg><b>Pas encore de bien dans « ${E(C.t)} »</b><span>Créez une alerte depuis la recherche : vous serez prévenu dès qu'il y en aura un.</span></div>`;
  }
  if (document.readyState !== 'loading') barre(); else document.addEventListener('DOMContentLoaded', barre);
  setTimeout(barre, 1500);
  window.IMMO_ESPACE = { acheteur, vendeur, agence, CATS, filtrer };
})();
