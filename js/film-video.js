/* Immo360 NC — Film de visite à partir d'une vidéo filmée au téléphone
 * Le vendeur filme son logement (ou choisit une vidéo) ; le navigateur fait le montage :
 *  - stabilisation (mesure du tremblement image par image, compensation lissée, léger recadrage) ;
 *  - lumière corrigée automatiquement, couleurs plus vives, vignettage discret ;
 *  - lecture accélérée (×1,5) pour lisser la marche ; ouverture (titre, lieu, prix) et fin (contact) ;
 *  - musique d'ambiance au choix (js/musique.js), son d'origine coupé.
 * Le film est enregistré (MP4 si le navigateur le permet, sinon WebM, ~2 Mbit/s), publié dans le stockage
 * Immo360 (dossier « films ») et joué sur la fiche du bien. En démonstration : aperçu seulement.
 * Ajoute l'onglet « Avec une vidéo » à l'éditeur de visite (js/visite.js).
 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const online = () => !!(window.IMMO_SYNC && IMMO_SYNC.uid && IMMO_SYNC.client);
  const dire = t => { if (typeof showToast === 'function') showToast(t); };
  const BUCKET = 'films', VITESSE = 1.5, MAX_SOURCE = 240, INTRO = 3, OUTRO = 3.5, BITRATE = 2000000;
  const MIMES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const st = { fichier: null, url: null, film: null, filmUrl: null, mime: '', poster: '', duree: 0, enCours: false, annule: false, onglet: 'photos' };

  /* ---------- Validation (utilisée par js/annonces.js) ---------- */
  function urlOk(u) { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)supabase\.co$/.test(x.hostname) && x.pathname.includes('/storage/v1/object/public/' + BUCKET + '/'); } catch (_) { return false; } }
  function nettoyer(f) {
    if (!f || typeof f !== 'object') return null;
    const poster = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.poster || '') && f.poster.length < 120000 ? f.poster : null;
    if (urlOk(f.url)) return { url: String(f.url).slice(0, 500), poster, duree: Math.round(Number(f.duree) || 0) };
    if (f.apercu && String(f.url || '').startsWith('blob:' + location.origin)) return { url: String(f.url), poster, duree: Math.round(Number(f.duree) || 0), apercu: true };
    return null;
  }

  /* ---------- Montage ---------- */
  function texte(c, t, x, y, taille, poids, coul, align) { c.font = `${poids} ${taille}px "Source Sans 3", Arial, sans-serif`; c.fillStyle = coul; c.textAlign = align || 'center'; c.fillText(t, x, y); }
  function carte(c, W, H, img, a, lignes) {
    c.fillStyle = '#0F2A38'; c.fillRect(0, 0, W, H);
    if (img) { c.save(); c.filter = 'blur(16px) brightness(.42)'; const k = Math.max(W / img.width, H / img.height) * 1.15; c.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k); c.restore(); }
    c.save(); c.globalAlpha = Math.max(0, Math.min(1, a)); const u = Math.min(W, H); let y = H / 2 - (lignes.length - 1) * u * 0.05;
    lignes.forEach(([t, k, p, col]) => { if (t) { texte(c, t, W / 2, y, Math.round(u * k), p, col); } y += u * 0.1; });
    texte(c, 'Immo', W / 2 - u * 0.04, H - u * 0.07, Math.round(u * 0.035), 700, '#fff'); texte(c, '360', W / 2 + u * 0.055, H - u * 0.07, Math.round(u * 0.035), 700, '#35C3BC');
    c.restore();
  }
  async function monter(meta, musique, progression) {
    const v = document.createElement('video'); v.src = st.url; v.muted = true; v.playsInline = true; v.preload = 'auto';
    await new Promise((ok, ko) => { v.onloadedmetadata = ok; v.onerror = () => ko(new Error('vidéo illisible')); });
    if (!v.videoWidth) throw new Error('vidéo illisible');
    const dureeSrc = Math.min(v.duration || 0, MAX_SOURCE), portrait = v.videoHeight > v.videoWidth;
    const W = portrait ? 720 : 1280, H = portrait ? 1280 : 720;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    // image d'analyse (petite, niveaux de gris) pour la stabilisation et la lumière
    const aw = portrait ? 54 : 96, ah = portrait ? 96 : 54, an = document.createElement('canvas'); an.width = aw; an.height = ah; const ac = an.getContext('2d', { willReadFrequently: true });
    let prec = null, px = 0, py = 0, sx = 0, sy = 0, lum = 1;
    function analyser() {
      ac.drawImage(v, 0, 0, aw, ah); const d = ac.getImageData(0, 0, aw, ah).data, g = new Float32Array(aw * ah); let m = 0;
      for (let i = 0; i < g.length; i++) { g[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114; m += g[i]; }
      m /= g.length * 255;
      if (prec) { // décalage global entre deux images : recherche du meilleur alignement (±4 px)
        let best = Infinity, bx = 0, by = 0, R = 4;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          let sad = 0; for (let y = R; y < ah - R; y += 2) for (let x = R; x < aw - R; x += 2) sad += Math.abs(g[y * aw + x] - prec[(y + dy) * aw + x + dx]);
          if (sad < best) { best = sad; bx = dx; by = dy; }
        }
        px += bx; py += by;
      }
      prec = g; sx = sx * 0.9 + px * 0.1; sy = sy * 0.9 + py * 0.1; // trajectoire lissée
      lum = lum * 0.9 + Math.max(0.85, Math.min(1.4, 0.48 / Math.max(0.05, m))) * 0.1;
    }
    const lim = 0.06, zoom = 1.12;
    function image(alpha) {
      // le contenu s'est déplacé de −(px, py) : on le recale sur la trajectoire lissée
      const cx = Math.max(-lim, Math.min(lim, (px - sx) / aw)) * W, cy = Math.max(-lim, Math.min(lim, (py - sy) / ah)) * H;
      const k = Math.max(W / v.videoWidth, H / v.videoHeight) * zoom, w = v.videoWidth * k, h = v.videoHeight * k;
      c.save(); c.globalAlpha = alpha; c.filter = `brightness(${lum.toFixed(3)}) contrast(1.08) saturate(1.18)`;
      c.drawImage(v, (W - w) / 2 + cx, (H - h) / 2 + cy, w, h); c.restore();
      const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
    }
    function bandeau(tv, total) {
      const a = Math.min(1, tv / 0.6, (4.5 - tv) / 0.6); if (a <= 0 || tv > 4.5) return;
      const u = Math.min(W, H), fs = Math.round(u * 0.042), x = u * 0.05, y = H - u * 0.12;
      c.save(); c.globalAlpha = a; c.font = `700 ${fs}px "Source Sans 3", Arial, sans-serif`;
      const t1 = meta.titre || 'Visite du bien', w1 = c.measureText(t1).width;
      c.fillStyle = 'rgba(11,57,84,.78)'; c.fillRect(x, y - fs * 1.25, w1 + fs * 1.4, fs * 1.7); c.fillStyle = '#35C3BC'; c.fillRect(x, y - fs * 1.25, fs * 0.18, fs * 1.7);
      texte(c, t1, x + fs * 0.7, y, fs, 700, '#fff', 'left');
      if (meta.sous) { const fs2 = Math.round(fs * 0.72); c.fillStyle = 'rgba(11,57,84,.6)'; c.font = `500 ${fs2}px "Source Sans 3", Arial, sans-serif`; const w2 = c.measureText(meta.sous).width; c.fillRect(x, y + fs * 0.55, w2 + fs * 1.4, fs2 * 1.6); texte(c, meta.sous, x + fs * 0.7, y + fs * 0.55 + fs2 * 1.15, fs2, 500, '#fff', 'left'); }
      c.restore();
    }
    // première image pour les cartes et l'affiche
    v.currentTime = Math.min(1, dureeSrc / 3); await new Promise(r => { v.onseeked = r; });
    const premiere = document.createElement('canvas'); premiere.width = W; premiere.height = H;
    { const pc = premiere.getContext('2d'), k = Math.max(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k; pc.filter = 'contrast(1.08) saturate(1.18)'; pc.drawImage(v, (W - w) / 2, (H - h) / 2, w, h); }
    const posterC = document.createElement('canvas'); posterC.width = Math.round(W / 2.5); posterC.height = Math.round(H / 2.5); posterC.getContext('2d').drawImage(premiere, 0, 0, posterC.width, posterC.height);
    st.poster = posterC.toDataURL('image/jpeg', 0.7);
    v.currentTime = 0; await new Promise(r => { v.onseeked = r; });
    // enregistrement : image du canevas + musique
    const flux = cv.captureStream(30);
    const actx = new (window.AudioContext || window.webkitAudioContext)(), dest = actx.createMediaStreamDestination();
    if (actx.state === 'suspended') await actx.resume();
    const zik = musique && window.IMMO_MUSIQUE ? IMMO_MUSIQUE.jouer(musique, { ctx: actx, destination: dest, volume: 0.85 }) : null;
    dest.stream.getAudioTracks().forEach(tr => flux.addTrack(tr));
    const mime = MIMES.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    const rec = new MediaRecorder(flux, Object.assign({ videoBitsPerSecond: BITRATE, audioBitsPerSecond: 128000 }, mime ? { mimeType: mime } : {}));
    const morceaux = []; rec.ondataavailable = e => { if (e.data && e.data.size) morceaux.push(e.data); };
    const fin = new Promise(r => { rec.onstop = r; });
    const total = INTRO + dureeSrc / VITESSE + OUTRO; st.duree = total;
    rec.start(1000);
    const t0 = performance.now(); let phase = 'intro', tv0 = 0;
    await new Promise(resolve => {
      const tic = () => {
        if (st.annule) { resolve(); return; }
        const t = (performance.now() - t0) / 1000;
        if (phase === 'intro') {
          carte(c, W, H, premiere, Math.min(1, t / 0.6, (INTRO - t) / 0.5 + 0.3), [[meta.titre || 'Visite du bien', 0.075, 700, '#fff'], [meta.sous, 0.04, 500, 'rgba(255,255,255,.85)'], [meta.prix, 0.055, 700, '#C4EEEA']]);
          if (t >= INTRO - 0.6 && v.paused) { v.playbackRate = VITESSE; v.play().catch(() => {}); }
          if (t >= INTRO - 0.6 && v.readyState >= 2) image((t - (INTRO - 0.6)) / 0.6);
          if (t >= INTRO) { phase = 'video'; tv0 = t; }
        } else if (phase === 'video') {
          if (!v.paused && v.readyState >= 2) { analyser(); image(1); bandeau(t - tv0); }
          progression(Math.min(0.99, t / total));
          if (v.ended || v.currentTime >= dureeSrc) { phase = 'outro'; tv0 = t; v.pause(); if (zik) zik.stop(OUTRO); }
        } else {
          const lt = t - tv0;
          image(1); c.save(); c.globalAlpha = Math.min(1, lt / 0.7); carte(c, W, H, premiere, Math.min(1, lt / 0.9), [['Envie de visiter ?', 0.065, 700, '#fff'], [meta.contact, 0.042, 500, 'rgba(255,255,255,.88)'], [meta.tel, 0.05, 700, '#C4EEEA']]); c.restore();
          if (lt >= OUTRO) { resolve(); return; }
        }
        requestAnimationFrame(tic);
      };
      requestAnimationFrame(tic);
    });
    rec.stop(); await fin; if (zik) zik.stop(0.1); try { actx.close(); } catch (_) { /* déjà fermé */ }
    flux.getTracks().forEach(tr => tr.stop());
    if (st.annule) throw new Error('annulé');
    st.mime = (mime || morceaux[0] && morceaux[0].type || 'video/webm').split(';')[0];
    return new Blob(morceaux, { type: st.mime });
  }

  /* ---------- Onglet « Avec une vidéo » dans l'éditeur de visite ---------- */
  function annonce() { const V = window.IMMO_VISITE && IMMO_VISITE.state; return V && V.bienId != null ? (typeof BIENS_DATA !== 'undefined' ? BIENS_DATA : []).find(b => String(b.id) === String(V.bienId)) : null; }
  function onglets(el) {
    const wrap = el.querySelector('.vv-wrap'); if (!wrap || wrap.querySelector('.fv-tabs')) return;
    const tabs = document.createElement('div'); tabs.className = 'fv-tabs soc-tabs';
    tabs.innerHTML = '<button type="button" data-fv="photos">Avec des photos</button><button type="button" data-fv="video">Avec une vidéo</button>';
    wrap.querySelector('.vv-head').after(tabs);
    const box = document.createElement('div'); box.className = 'fv'; box.id = 'fv'; tabs.after(box);
    tabs.onclick = e => { const b = e.target.closest('[data-fv]'); if (b) { st.onglet = b.dataset.fv; afficher(el); } };
    afficher(el);
  }
  function afficher(el) {
    const wrap = el.querySelector('.vv-wrap'), grid = wrap.querySelector('.vv-grid'), box = $('fv'); if (!box) return;
    wrap.querySelectorAll('[data-fv]').forEach(b => b.classList.toggle('on', b.dataset.fv === st.onglet));
    grid.style.display = st.onglet === 'photos' ? '' : 'none'; box.style.display = st.onglet === 'video' ? '' : 'none';
    if (st.onglet !== 'video') return;
    const V = window.IMMO_VISITE.state, b = annonce(), biens = window.IMMO_ANN ? IMMO_ANN.mine() : [];
    const film = b && b.film;
    box.innerHTML = `<div class="fv-g"><section>
        ${st.filmUrl ? `<video class="fv-vid" src="${E(st.filmUrl)}" controls playsinline poster="${E(st.poster)}"></video>`
          : `<label class="fv-cap"><input type="file" id="fv-file" accept="video/*" capture="environment" hidden><span class="fv-ic" aria-hidden="true">●</span><b>Filmer mon logement</b><small>ou choisir une vidéo déjà enregistrée</small></label>
             <ul class="fv-tips"><li><b>Téléphone à l'horizontale</b>, à hauteur de poitrine.</li><li><b>Marchez lentement</b> d'une pièce à l'autre, portes ouvertes, de jour.</li><li><b>1 à 3 minutes</b> suffisent. Le site s'occupe du reste : stabilisation, lumière, titres, musique.</li></ul>`}
        ${st.fichier && !st.filmUrl ? `<p class="fv-ok">Vidéo prête : ${E(st.fichier.name)} (${Math.round(st.fichier.size / 1048576)} Mo).</p>` : ''}
        <div id="fv-prog"></div>
        <div class="fv-acts">${st.fichier && !st.enCours ? `<button type="button" class="btn btn-gold" id="fv-go">${st.filmUrl ? 'Refaire le montage' : 'Créer mon film'}</button>` : ''}
          ${st.filmUrl ? `<button type="button" class="btn btn-gold" id="fv-pub">Publier le film sur l'annonce</button><button type="button" class="btn btn-outline" id="fv-new">Autre vidéo</button>` : ''}</div>
        <p class="fv-msg" id="fv-msg" role="status"></p>
        ${film ? `<p class="fv-ok">Un film est déjà publié sur cette annonce${film.apercu ? ' (aperçu)' : ''}. <button type="button" class="lp-link" id="fv-retirer">Le retirer</button></p>` : ''}
      </section><aside>
        <div class="card"><div class="card-title">Annonce</div><select id="fv-bien"><option value="">— choisir une annonce —</option>${biens.map(x => `<option value="${E(x.id)}"${String(x.id) === String(V.bienId) ? ' selected' : ''}>${E(x.titre)}</option>`).join('')}</select></div>
        <div class="card"><div class="card-title">Musique d'ambiance</div><select id="fv-mu"><option value="">Sans musique</option>${(window.IMMO_MUSIQUE ? IMMO_MUSIQUE.STYLES : []).map(m => `<option value="${E(m.id)}"${V.musique === m.id ? ' selected' : ''}>${E(m.nom)} — ${E(m.desc)}</option>`).join('')}</select>
          <button type="button" class="btn btn-sm btn-outline" id="fv-ecoute" style="margin-top:8px">▶ Écouter</button></div>
        ${online() ? '' : '<p class="ctc-warn">Mode démonstration : le film est créé en aperçu mais n\'est pas publié en ligne.</p>'}
      </aside></div>`;
    const f = $('fv-file'); if (f) f.onchange = e => { const x = e.target.files[0]; if (!x) return; if (!/^video\//.test(x.type) && !/\.(mp4|mov|webm|m4v|3gp)$/i.test(x.name)) { $('fv-msg').textContent = 'Ce fichier n\'est pas une vidéo.'; return; } if (st.url) URL.revokeObjectURL(st.url); st.fichier = x; st.url = URL.createObjectURL(x); afficher(el); };
    $('fv-bien').onchange = e => { V.bienId = e.target.value ? (isNaN(+e.target.value) ? e.target.value : +e.target.value) : null; afficher(el); };
    $('fv-mu').onchange = e => { V.musique = e.target.value; };
    $('fv-ecoute').onclick = () => { if (!window.IMMO_MUSIQUE) return; const on = IMMO_MUSIQUE.apercu($('fv-mu').value); $('fv-ecoute').textContent = on ? '❚❚ Arrêter' : '▶ Écouter'; };
    if ($('fv-go')) $('fv-go').onclick = () => creer(el);
    if ($('fv-new')) $('fv-new').onclick = () => { st.fichier = null; st.filmUrl = null; st.film = null; afficher(el); };
    if ($('fv-pub')) $('fv-pub').onclick = () => publier(el);
    if ($('fv-retirer')) $('fv-retirer').onclick = async () => { await IMMO_ANN.majFilm(b.id, null); afficher(el); dire('Film retiré de l\'annonce.'); };
  }
  async function creer(el) {
    const V = window.IMMO_VISITE.state, b = annonce() || {};
    if (window.IMMO_MUSIQUE && IMMO_MUSIQUE.enCours()) IMMO_MUSIQUE.apercu(null);
    st.enCours = true; st.annule = false; afficher(el);
    const prog = $('fv-prog'), lieu = [b.quartier, b.ville].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ');
    prog.innerHTML = '<div class="fv-p"><b>Montage en cours…</b> <span id="fv-pc">0 %</span><div class="fv-bar"><i id="fv-pi"></i></div><small>Gardez cette page ouverte. Le montage dure à peu près la durée du film.</small> <button type="button" class="lp-link" id="fv-stop">Annuler</button></div>';
    $('fv-stop').onclick = () => { st.annule = true; };
    const u = (typeof APP_STATE !== 'undefined' && APP_STATE.user) || {};
    try {
      const blob = await monter({ titre: b.titre || V.intro.titre || 'Visite du bien', sous: lieu || V.intro.sous, prix: b.prix ? b.prix.toLocaleString('fr-FR') + ' F' : V.intro.prix, contact: b.agent || u.nom || V.outro.contact, tel: b.tel || u.tel || V.outro.tel },
        V.musique, p => { const pc = Math.round(p * 100); if ($('fv-pc')) { $('fv-pc').textContent = pc + ' %'; $('fv-pi').style.width = pc + '%'; } });
      st.film = blob; if (st.filmUrl) URL.revokeObjectURL(st.filmUrl); st.filmUrl = URL.createObjectURL(blob);
      st.enCours = false; afficher(el);
      $('fv-msg').textContent = `Film prêt (${Math.round(st.duree)} s, ${(blob.size / 1048576).toFixed(1)} Mo). Regardez-le, puis publiez-le sur l'annonce.`;
    } catch (e) { st.enCours = false; afficher(el); $('fv-msg').textContent = e.message === 'annulé' ? 'Montage annulé.' : 'Le montage n\'a pas abouti : ' + e.message + '. Essayez avec une vidéo plus courte.'; }
  }
  async function publier(el) {
    const V = window.IMMO_VISITE.state, b = annonce(), msg = $('fv-msg');
    if (!b) { msg.textContent = 'Choisissez l\'annonce à laquelle rattacher le film.'; return; }
    if (!st.film) return;
    if (st.film.size > 50 * 1048576) { msg.textContent = 'Film trop lourd (plus de 50 Mo) : utilisez une vidéo plus courte.'; return; }
    const btn = $('fv-pub'); btn.disabled = true; btn.textContent = 'Publication…';
    try {
      let film;
      if (!online()) film = { url: st.filmUrl, poster: st.poster, duree: st.duree, apercu: true };
      else {
        const ext = /mp4/.test(st.mime) ? 'mp4' : 'webm', chemin = `${IMMO_SYNC.uid}/${b.id}-${Date.now()}.${ext}`, s = IMMO_SYNC.client.storage.from(BUCKET);
        const r = await s.upload(chemin, st.film, { contentType: st.mime, upsert: false }); if (r.error) throw r.error;
        film = { url: s.getPublicUrl(chemin).data.publicUrl, poster: st.poster, duree: st.duree };
      }
      await IMMO_ANN.majFilm(b.id, film);
      afficher(el); $('fv-msg').textContent = online() ? 'Film publié : il apparaît sur la fiche de l\'annonce.' : 'Aperçu ajouté à l\'annonce (mode démonstration, non publié en ligne).';
    } catch (e) { btn.disabled = false; btn.textContent = 'Réessayer'; msg.textContent = 'La publication n\'a pas abouti : ' + (e.message || 'erreur') + '.'; }
  }

  /* ---------- Fiche du bien : lecteur du film ---------- */
  function blocFiche(id) {
    const b = (typeof BIENS_DATA !== 'undefined' ? BIENS_DATA : []).find(x => x.id === id), ov = document.querySelector('.fiche-ov');
    if (!b || !b.film || !ov) return; const main = ov.querySelector('.fi-main'); if (!main || main.querySelector('.fv-fiche')) return;
    const d = document.createElement('div'); d.className = 'fv-fiche';
    d.innerHTML = `<div class="fv-h">Film de visite</div><video src="${E(b.film.url)}" controls playsinline preload="none"${b.film.poster ? ` poster="${E(b.film.poster)}"` : ''}></video>`;
    const v3 = main.querySelector('.v3d-box'); if (v3) v3.after(d); else main.prepend(d);
  }
  const o0 = window.openLandingBien;
  if (typeof o0 === 'function') window.openLandingBien = function (id) { const r = o0.apply(this, arguments); setTimeout(() => blocFiche(Number(id)), 60); return r; };
  // L'éditeur se redessine souvent (ajout de photos…) : les onglets sont remis à chaque fois
  const p0 = window.IMMO_PANELS && IMMO_PANELS.visite;
  if (p0) IMMO_PANELS.visite = el => {
    p0(el); onglets(el);
    if (!el._fvObs) { el._fvObs = new MutationObserver(() => { const w = el.querySelector('.vv-wrap'); if (w && !w.querySelector('.fv-tabs')) onglets(el); }); el._fvObs.observe(el, { childList: true }); }
  };

  window.IMMO_FILM = { monter, nettoyer, urlOk, etat: st, afficher };
})();
