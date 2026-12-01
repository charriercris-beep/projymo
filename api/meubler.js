// Ameublement virtuel d'une photo de pièce vide (aperçu « meublé » pour la vente d'un bien vide).
// Modèle d'édition d'image Flux Kontext Pro, hébergé par Replicate (clé REPLICATE_API_TOKEN dans Vercel).
// La pièce est conservée (murs, fenêtres, sol, lumière, cadrage) ; seuls meubles et décoration sont ajoutés.
// Réservé aux comptes connectés (vérification de la session Supabase) et limité par compte : chaque image a un coût.
// Le navigateur appose ensuite la mention « Aperçu meublé par IA — non contractuel » sur l'image.
import { cors, rateLimit, validImage, str } from './_lib.js';
import { urlDepuisCle } from './config.js';

const MODELE = process.env.REPLICATE_MODEL || 'black-forest-labs/flux-kontext-pro';
export const STYLES = {
  moderne: 'modern contemporary style: clean lines, neutral tones, light wood, a comfortable sofa, a coffee table, a rug, a few plants',
  scandinave: 'Scandinavian style: light wood, white and beige textiles, cosy minimalist furniture, soft rug, simple lamps',
  tropical: 'tropical chic style typical of New Caledonia: rattan and teak furniture, natural linen, large green plants, woven baskets',
  bord_de_mer: 'seaside style: white and sand colours, light blue accents, natural wood, linen, rope details, airy and bright',
  familial: 'warm family-friendly style: large comfortable sofa, dining table for six, soft rugs, practical storage, warm colours',
  prestige: 'luxury high-end style: designer furniture, marble and brass accents, elegant lighting, refined decor'
};
export const PIECES = { sejour: 'living room', chambre: 'bedroom', cuisine: 'kitchen and dining area', salle_a_manger: 'dining room', bureau: 'home office', terrasse: 'terrace / veranda', salle_de_bain: 'bathroom' };

export function consigne(piece, style) {
  return `Furnish this empty ${PIECES[piece] || 'room'} in a ${STYLES[style] || STYLES.moderne}. `
    + 'Add realistic furniture, rugs, decor and plants with correct scale, perspective and shadows. '
    + 'Keep the room exactly as it is: do not change the walls, windows, doors, floor, ceiling, light, camera angle or the view outside. '
    + 'Photorealistic real-estate photography.';
}

const parCompte = new Map(); // compte → horodatages (par instance)
async function compte(req) {
  const jeton = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
  const base = process.env.SUPABASE_URL || urlDepuisCle(cle);
  if (!jeton || !cle || !base) return null;
  try {
    const r = await fetch(`${base}/auth/v1/user`, { headers: { apikey: cle, Authorization: 'Bearer ' + jeton }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null; const u = await r.json(); return u && u.id ? u.id : null;
  } catch (_) { return null; }
}

export default async function handler(req, res) {
  if (!cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!rateLimit(req, res, { max: 6, key: 'meubler' })) return;
  if (!process.env.REPLICATE_API_TOKEN) return res.status(503).json({ error: 'L\'ameublement virtuel n\'est pas encore activé (clé du service d\'images à ajouter).' });
  const uid = await compte(req);
  if (!uid) return res.status(401).json({ error: 'Connectez-vous pour utiliser l\'ameublement virtuel.' });
  const now = Date.now(), l = (parCompte.get(uid) || []).filter(t => now - t < 86400000);
  if (l.length >= 20) return res.status(429).json({ error: 'Limite de 20 images par jour atteinte. Réessayez demain.' });

  const b = req.body || {};
  if (!validImage(b.image, 'image/jpeg')) return res.status(400).json({ error: 'Photo invalide ou trop volumineuse' });
  const piece = PIECES[b.piece] ? b.piece : 'sejour', style = STYLES[b.style] ? b.style : 'moderne';
  l.push(now); parCompte.set(uid, l);

  try {
    const h = { Authorization: 'Bearer ' + process.env.REPLICATE_API_TOKEN, 'Content-Type': 'application/json', Prefer: 'wait=55' };
    let p = await fetch(`https://api.replicate.com/v1/models/${MODELE}/predictions`, {
      method: 'POST', headers: h, signal: AbortSignal.timeout(58000),
      body: JSON.stringify({ input: { prompt: consigne(piece, style), input_image: 'data:image/jpeg;base64,' + b.image, aspect_ratio: 'match_input_image', output_format: 'jpg', safety_tolerance: 2 } })
    }).then(r => r.json());
    // pas encore terminé : on interroge jusqu'à la fin du temps disponible
    const fin = Date.now() + 50000;
    while (p && ['starting', 'processing'].includes(p.status) && p.urls && p.urls.get && Date.now() < fin) {
      await new Promise(r => setTimeout(r, 2500));
      p = await fetch(p.urls.get, { headers: { Authorization: h.Authorization } }).then(r => r.json());
    }
    if (!p || p.status !== 'succeeded') return res.status(502).json({ error: p && p.error ? 'Le service d\'images a refusé la demande.' : 'Le service d\'images n\'a pas répondu à temps, réessayez.' });
    const url = Array.isArray(p.output) ? p.output[0] : p.output;
    if (!/^https:\/\//.test(url || '')) return res.status(502).json({ error: 'Réponse inattendue du service d\'images.' });
    const img = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!img.ok) return res.status(502).json({ error: 'Image introuvable, réessayez.' });
    const buf = Buffer.from(await img.arrayBuffer());
    res.status(200).json({ image: 'data:image/jpeg;base64,' + buf.toString('base64'), style: str(style, 20), piece: str(piece, 20) });
  } catch (e) {
    console.error('meubler', e && e.message);
    res.status(502).json({ error: 'Le service d\'images est momentanément indisponible.' });
  }
}
