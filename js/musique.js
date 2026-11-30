/* Immo360 NC — Musiques d'ambiance composées par le site (Web Audio)
 * Aucune musique n'est téléchargée : chaque ambiance est jouée en direct à partir de règles (accords,
 * mélodie, instruments synthétisés). Elles appartiennent à Immo360 : libres de droits, sans fichier à héberger.
 * - IMMO_MUSIQUE.STYLES : la liste des ambiances
 * - IMMO_MUSIQUE.jouer(id, { ctx, destination, debut }) → { stop(fondu) } : lecture en direct
 * - IMMO_MUSIQUE.apercu(id) : écoute de 20 secondes (bascule) ; IMMO_MUSIQUE.rendre(id, duree) : rendu hors ligne (tests)
 */
(function () {
  'use strict';

  /* ---------- Notes et gammes ---------- */
  const NOTES = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // accord : « Cmaj7 », « Am9 », « F6 », « G », « Dm7 », « Esus4 », « Bb/D » (basse ignorée)
  function accord(nom, oct) {
    const m = /^([A-G](?:#|b)?)(.*)$/.exec(nom.split('/')[0]); const r = NOTES[m[1]] + 12 * (oct + 1); const q = m[2];
    let iv = [0, 4, 7];
    if (/^m(?!aj)/.test(q)) iv = [0, 3, 7];
    if (/sus4/.test(q)) iv = [0, 5, 7]; if (/sus2/.test(q)) iv = [0, 2, 7];
    if (/maj7/.test(q)) iv = iv.concat(11); else if (/7/.test(q)) iv = iv.concat(10);
    if (/6/.test(q) && !/maj7/.test(q)) iv = iv.concat(9);
    if (/9/.test(q)) iv = iv.concat(14); if (/add9/.test(q)) iv = iv.concat(14);
    return { racine: r, notes: [...new Set(iv)].map(i => r + i) };
  }
  // générateur pseudo-aléatoire reproductible (même ambiance = même musique)
  function alea(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* ---------- Ambiances ---------- */
  const STYLES = [
    { id: 'piano', nom: 'Piano lumineux', desc: 'Doux, clair, rassurant', bpm: 74, prog: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'], inst: { pad: .35, epiano: 'arpege', melodie: 'cloche', basse: .5 } },
    { id: 'tropical', gain: 1.5, nom: 'Lagon tropical', desc: 'Ukulélé, marimba et vagues', bpm: 96, prog: ['G', 'Em7', 'C', 'D'], inst: { corde: 'gratte', melodie: 'marimba', shaker: true, vagues: .25, basse: .5 } },
    { id: 'lounge', nom: 'Lounge chic', desc: 'Piano électrique feutré, rythme léger', bpm: 86, prog: ['Dm9', 'G7', 'Cmaj7', 'Am7'], inst: { epiano: 'accords', basse: .7, batterie: 'douce', pad: .2 } },
    { id: 'acoustique', gain: 2.0, nom: 'Douceur acoustique', desc: 'Guitare en arpèges', bpm: 82, prog: ['D', 'A', 'Bm7', 'G'], inst: { corde: 'arpege', pad: .25, basse: .4 } },
    { id: 'brise', gain: 2.0, nom: 'Brise du soir', desc: 'Nappes, cloches et océan', bpm: 64, prog: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7'], inst: { pad: .5, melodie: 'cloche', vagues: .35 } },
    { id: 'dynamique', nom: 'Moderne et dynamique', desc: 'Rythmé, énergique', bpm: 112, prog: ['Am', 'F', 'C', 'G'], inst: { corde: 'arpege16', basse: .8, batterie: 'pop', pad: .2 } },
    { id: 'elegance', nom: 'Élégance', desc: 'Piano posé, cordes discrètes', bpm: 68, prog: ['Am', 'Fmaj7', 'C', 'Esus4'], inst: { epiano: 'arpege', pad: .45, melodie: 'piano', basse: .4 } },
    { id: 'zen', gain: 2.4, nom: 'Zen', desc: 'Très calme, presque silencieux', bpm: 58, prog: ['Csus2', 'Fmaj7', 'Am7', 'Gsus4'], inst: { pad: .45, melodie: 'cloche', vagues: .2, penta: true } },
    { id: 'joyeux', gain: 1.2, nom: 'Familial et joyeux', desc: 'Marimba et ukulélé enjoués', bpm: 104, prog: ['C', 'F', 'G', 'C'], inst: { corde: 'gratte', melodie: 'marimba', basse: .6, batterie: 'douce', penta: true } },
    { id: 'nocturne', nom: 'Luxe nocturne', desc: 'Profond, élégant, feutré', bpm: 78, prog: ['Fm9', 'Dbmaj7', 'Ebsus4', 'Cm7'], inst: { pad: .5, epiano: 'accords', basse: .7, batterie: 'feutree' } },
    { id: 'matin', gain: 1.6, nom: 'Matin ensoleillé', desc: 'Guitare et cloches légères', bpm: 92, prog: ['E', 'C#m7', 'A', 'B'], inst: { corde: 'arpege', melodie: 'cloche', shaker: true, basse: .5 } },
    { id: 'cinema', nom: 'Cinématique', desc: 'Ample, émouvant', bpm: 70, prog: ['Dm', 'Bb', 'F', 'C'], inst: { pad: .6, epiano: 'arpege', basse: .6, timbales: true } }
  ];

  /* ---------- Instruments ---------- */
  function env(g, t, a, d, s, r, pic, fin) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pic, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, pic * s), t + a + d);
    g.gain.setValueAtTime(Math.max(0.0001, pic * s), fin); g.gain.exponentialRampToValueAtTime(0.0001, fin + r);
  }
  function synth(ctx, out) {
    const bruitBuf = (() => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    const cordes = new Map(); // Karplus-Strong précalculé par hauteur
    function ks(f) {
      const k = Math.round(f * 2) / 2; if (cordes.has(k)) return cordes.get(k);
      const n = Math.floor(ctx.sampleRate * 2.2), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      const p = Math.max(2, Math.round(ctx.sampleRate / f)), line = new Float32Array(p);
      for (let i = 0; i < p; i++) line[i] = (Math.random() * 2 - 1) * 0.8;
      let idx = 0;
      for (let i = 0; i < n; i++) { const a = line[idx], c = line[(idx + 1) % p]; d[i] = a; line[idx] = 0.4985 * (a + c); idx = (idx + 1) % p; }
      cordes.set(k, b); return b;
    }
    const v = (o, g) => { o.connect(g); g.connect(out); };
    return {
      pad(m, t, dur, vol) {
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.4;
        const g = ctx.createGain(); env(g, t, Math.min(1.2, dur * .4), .5, .8, 1.2, vol * .06, t + dur); f.connect(g); g.connect(out);
        [-7, 0, 6].forEach(dt => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + dur + 1.4); });
      },
      epiano(m, t, dur, vol) {
        const c = ctx.createOscillator(), mo = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
        c.type = 'sine'; c.frequency.value = hz(m); mo.type = 'sine'; mo.frequency.value = hz(m) * 1;
        mg.gain.setValueAtTime(hz(m) * 1.6, t); mg.gain.exponentialRampToValueAtTime(hz(m) * 0.1, t + 1.2);
        mo.connect(mg); mg.connect(c.frequency); env(g, t, .005, .9, .25, .8, vol * .16, t + dur); v(c, g);
        c.start(t); mo.start(t); c.stop(t + dur + 1); mo.stop(t + dur + 1);
      },
      piano(m, t, dur, vol) {
        const g = ctx.createGain(); env(g, t, .004, 1.4, .15, .9, vol * .14, t + dur);
        [[1, 1], [2, .35], [3, .12], [4, .06]].forEach(([h, a]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = hz(m) * h * (1 + (h - 1) * 0.0008); og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 1); });
        g.connect(out);
      },
      cloche(m, t, dur, vol) {
        const g = ctx.createGain(); env(g, t, .002, 2.2, .05, 1, vol * .1, t + Math.min(dur, 2.5));
        [[1, 1], [2.76, .25], [5.4, .08]].forEach(([h, a]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = hz(m) * h; og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + 3.6); });
        g.connect(out);
      },
      marimba(m, t, dur, vol) {
        const g = ctx.createGain(); env(g, t, .002, .35, .01, .2, vol * .2, t + .4);
        [[1, 1], [4, .18]].forEach(([h, a]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = hz(m) * h; og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + .8); });
        g.connect(out);
      },
      corde(m, t, vol) {
        const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        s.buffer = ks(hz(m)); f.type = 'lowpass'; f.frequency.value = 3200; g.gain.value = vol * .22;
        s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 2.2);
      },
      basse(m, t, dur, vol) {
        const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = hz(m);
        f.type = 'lowpass'; f.frequency.value = 420; env(g, t, .01, .3, .6, .15, vol * .32, t + dur); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .3);
      },
      kick(t, vol) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + .18);
        g.gain.setValueAtTime(vol * .5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .32); v(o, g); o.start(t); o.stop(t + .35);
      },
      bruit(t, dur, vol, type, freq) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = bruitBuf; f.type = type; f.frequency.value = freq;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + .02);
      },
      timbale(t, vol) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(60, t + .5);
        g.gain.setValueAtTime(vol * .3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .9); v(o, g); o.start(t); o.stop(t + 1);
      },
      vagues(t, dur, vol) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = bruitBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 600;
        g.gain.setValueAtTime(0.0001, t);
        for (let x = 0; x < dur; x += 7) { g.gain.linearRampToValueAtTime(vol * .09, t + x + 3); g.gain.linearRampToValueAtTime(vol * .015, t + x + 7); }
        s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur);
      }
    };
  }

  /* ---------- Composition : programme une mesure ---------- */
  function mesure(S, I, style, n, t, rnd) {
    const beat = 60 / style.bpm, bar = beat * 4, inst = style.inst;
    const ac = accord(style.prog[n % style.prog.length], 3), haut = ac.notes.map(x => x + 12);
    const gammeMel = (inst.penta ? [0, 2, 4, 7, 9] : [0, 2, 4, 5, 7, 9, 11]).map(x => x + ac.racine - (ac.racine % 12) + 72);
    const section = Math.floor(n / 8) % 2; // variation : deux sections de 8 mesures
    if (inst.pad) ac.notes.forEach(m => I.pad(m + 12, t, bar, inst.pad));
    if (inst.basse) { I.basse(ac.racine - 12, t, beat * 1.8, inst.basse); I.basse(ac.racine - 12 + (rnd() < .5 ? 7 : 0), t + beat * 2, beat * 1.8, inst.basse * .85); }
    if (inst.epiano === 'arpege') [0, 1, 2, 3, 2, 1, 0, 1].forEach((k, i) => I[inst.melodie === 'piano' ? 'piano' : 'epiano'](haut[k % haut.length], t + i * beat / 2, beat, .75));
    if (inst.epiano === 'accords') [0, 1.5, 2.5].forEach((b, i) => ac.notes.forEach(m => I.epiano(m + 12, t + b * beat, beat * (i ? .9 : 1.4), .5)));
    if (inst.corde === 'gratte') [0, 1, 1.5, 2.5, 3, 3.5].forEach((b, i) => ac.notes.slice(0, 4).forEach((m, j) => I.corde(m + 12, t + b * beat + j * .012, i % 2 ? .55 : .8)));
    if (inst.corde === 'arpege') [0, 2, 1, 3, 2, 1, 3, 2].forEach((k, i) => I.corde(haut[k % haut.length], t + i * beat / 2, .9));
    if (inst.corde === 'arpege16') for (let i = 0; i < 16; i++) I.corde(haut[[0, 1, 2, 3, 2, 1][i % 6] % haut.length] + (i % 8 === 7 ? 12 : 0), t + i * beat / 4, .7);
    if (inst.melodie && (section === 1 || inst.melodie === 'cloche')) {
      const pas = inst.melodie === 'marimba' ? .5 : 1;
      for (let b = 0; b < 4; b += pas) {
        if (rnd() < (inst.melodie === 'marimba' ? .55 : .35)) {
          const note = rnd() < .6 ? haut[Math.floor(rnd() * haut.length)] + 12 : gammeMel[Math.floor(rnd() * gammeMel.length)];
          I[inst.melodie](note, t + b * beat, beat * pas * 1.6, inst.melodie === 'marimba' ? .8 : .7);
        }
      }
    }
    if (inst.batterie) {
      const k = inst.batterie === 'pop' ? [0, 1, 2, 3] : [0, 2.5]; k.forEach(b => I.kick(t + b * beat, inst.batterie === 'feutree' ? .5 : .8));
      for (let b = 0; b < 4; b += .5) I.bruit(t + b * beat, .05, (b % 1 ? .03 : .045) * (inst.batterie === 'pop' ? 1.2 : .8), 'highpass', 7000);
      if (inst.batterie === 'pop') [1, 3].forEach(b => I.bruit(t + b * beat, .18, .09, 'bandpass', 1800));
    }
    if (inst.shaker) for (let b = 0; b < 4; b += .5) I.bruit(t + b * beat, .07, b % 1 ? .025 : .04, 'bandpass', 5500);
    if (inst.timbales && n % 2 === 1) [0, 1.5, 3].forEach(b => I.timbale(t + b * beat, .8));
    return bar;
  }

  /* ---------- Chaîne de sortie : réverbération + compresseur ---------- */
  function chaine(ctx, destination) {
    const entree = ctx.createGain(), sec = ctx.createGain(), rev = ctx.createConvolver(), wet = ctx.createGain(), comp = ctx.createDynamicsCompressor(), master = ctx.createGain();
    const n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    rev.buffer = ir; wet.gain.value = 0.28; sec.gain.value = 0.85;
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    master.gain.value = 0.9;
    entree.connect(sec); sec.connect(comp); entree.connect(rev); rev.connect(wet); wet.connect(comp); comp.connect(master); master.connect(destination);
    return { entree, master };
  }

  /* ---------- Lecture en direct ---------- */
  let partage = null;
  function jouer(id, o) {
    o = o || {};
    const style = STYLES.find(s => s.id === id); if (!style) return { stop() {} };
    const ctx = o.ctx || (partage = partage || new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    const { entree, master } = chaine(ctx, o.destination || ctx.destination);
    const I = synth(ctx, entree), rnd = alea(id.length * 7919 + style.bpm);
    const t0 = ctx.currentTime + 0.08;
    master.gain.setValueAtTime(0.0001, t0); master.gain.linearRampToValueAtTime(0.9 * (style.gain || 1) * (o.volume == null ? 1 : o.volume), t0 + 1.5);
    let t = t0, n = 0, fini = false;
    if (style.inst.vagues) I.vagues(t0, 600, style.inst.vagues);
    const tic = () => { if (fini) return; while (t < ctx.currentTime + 1.2) { t += mesure(style, I, style, n++, t, rnd); } };
    tic(); const h = setInterval(tic, 300);
    return {
      stop(fondu) {
        if (fini) return; fini = true; clearInterval(h);
        const f = fondu == null ? 1.2 : fondu, now = ctx.currentTime;
        master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(master.gain.value, now); master.gain.linearRampToValueAtTime(0.0001, now + f);
        setTimeout(() => { try { master.disconnect(); } catch (_) { /* déjà déconnecté */ } }, (f + 0.2) * 1000);
      },
      ctx, master
    };
  }
  let ecoute = null;
  function apercu(id) {
    const meme = ecoute && ecoute.id === id;
    if (ecoute) { ecoute.lecture.stop(.4); clearTimeout(ecoute.t); ecoute = null; }
    if (meme || !id) return false;
    const lecture = jouer(id); ecoute = { id, lecture, t: setTimeout(() => { if (ecoute && ecoute.lecture === lecture) { lecture.stop(1.5); ecoute = null; document.dispatchEvent(new CustomEvent('immo360:musique-fin')); } }, 20000) };
    return true;
  }
  // Rendu hors ligne (tests et contrôle des niveaux)
  async function rendre(id, duree) {
    const style = STYLES.find(s => s.id === id); if (!style) return null;
    const sr = 22050, ctx = new OfflineAudioContext(2, Math.ceil(sr * duree), sr);
    const { entree, master } = chaine(ctx, ctx.destination); const I = synth(ctx, entree), rnd = alea(id.length * 7919 + style.bpm);
    master.gain.value = 0.9 * (style.gain || 1); if (style.inst.vagues) I.vagues(0, duree, style.inst.vagues);
    for (let t = 0, n = 0; t < duree; n++) t += mesure(style, I, style, n, t, rnd);
    return ctx.startRendering();
  }

  window.IMMO_MUSIQUE = { STYLES, jouer, apercu, rendre, enCours: () => ecoute && ecoute.id };
})();
