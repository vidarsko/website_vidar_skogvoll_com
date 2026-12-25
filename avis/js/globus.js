// Globusen i «Dagens land»: en kule i 3D (ortografisk projeksjon) tegnet på et canvas, med dagens
// land markert. Lastes av avis.js først når kartet klikkes. Dra for å snu, knip, rull eller bruk
// knappene for å zoome; piltaster og +/- virker også. Data: /avis/land/globus.json, laget av
// tools/land/bygg.mjs: grove omriss mens kula er i bevegelse, fine når den står stille.

import { geoOrthographic, geoPath, geoGraticule10, geoDistance, feature, mesh } from './globus-lib.js';

const $ = (id) => document.getElementById(id);
const dialog = $('globus');
const flate = $('globus-flate');
const ctx = flate.getContext('2d');
const proj = geoOrthographic().clipAngle(90).precision(0.5);
const tegner = geoPath(proj, ctx);
const NETT = geoGraticule10();
const klem = (x, a, b) => Math.min(b, Math.max(a, x));

let data = null;   // Promise med omrissene
let kart = null;   // omrissene, når de er hentet
let land = null;   // { senter, grader, form }
let rot = [0, 0];  // [lengdegrad, breddegrad] midt på kula
let zoom = 1;
let side = 0;      // bredden på flata i CSS-piksler
let farger = {};
let ramme = 0;     // ventende requestAnimationFrame
let tur = 0;       // animasjonen til landet
let ro = 0;        // tidsur til den fine tegningen

const hent = () => (data ||= fetch('/avis/land/globus.json').then((r) => {
  if (!r.ok) throw new Error('globus');
  return r.json();
}).then((j) => {
  const lag = (t) => ({
    alt: feature(t, { type: 'GeometryCollection', geometries: t.objects.countries.geometries }),
    grenser: mesh(t, t.objects.countries, (a, b) => a !== b),
  });
  return { fin: lag(j.fin), grov: lag(j.grov), land: j.land };
}).catch((e) => { data = null; throw e; }));

function maal() {
  const r = flate.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  side = Math.min(r.width, r.height);
  flate.width = Math.round(r.width * dpr);
  flate.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  proj.translate([r.width / 2, r.height / 2]);
  const c = getComputedStyle(dialog);
  for (const f of ['hav', 'hav-kant', 'jord', 'grense', 'rutenett', 'sek-2']) farger[f] = c.getPropertyValue('--' + f).trim();
}

function strek(form, farge, bredde) {
  ctx.beginPath();
  tegner(form);
  ctx.strokeStyle = farge;
  ctx.lineWidth = bredde;
  ctx.stroke();
}

function tegn(fin) {
  if (!kart || !land) return;
  const [cx, cy] = proj.translate();
  const r = (side / 2 - 4) * zoom;
  proj.rotate([-rot[0], -rot[1]]).scale(r);
  ctx.clearRect(0, 0, cx * 2, cy * 2);
  // Havet, lysest oppe til venstre, så det ser ut som en kule.
  const lys = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  lys.addColorStop(0, farger.hav);
  lys.addColorStop(0.7, farger.hav);
  lys.addColorStop(1, farger['hav-kant']);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.fillStyle = lys;
  ctx.fill();
  strek(NETT, farger.rutenett, 1);
  const lag = fin ? kart.fin : kart.grov;
  ctx.beginPath();
  tegner(lag.alt);
  ctx.fillStyle = farger.jord;
  ctx.fill();
  strek(lag.grenser, farger.grense, 0.6);
  if (land.form) {
    ctx.beginPath();
    tegner(land.form);
    ctx.fillStyle = farger['sek-2'];
    ctx.fill();
  }
  // Ring om et land som er lite på skjermen, bare når det er på denne siden av kula.
  if (land.grader * Math.PI / 180 * r < 16 && geoDistance(land.senter, rot) < Math.PI / 2) {
    const [x, y] = proj(land.senter);
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, 2 * Math.PI);
    ctx.strokeStyle = farger['sek-2'];
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

// Grovt med en gang, fint når det har vært stille litt.
function oppdater() {
  if (!ramme) ramme = requestAnimationFrame(() => { ramme = 0; tegn(false); });
  clearTimeout(ro);
  ro = setTimeout(() => tegn(true), 140);
}
function settZoom(z) { zoom = klem(z, 0.8, 12); oppdater(); }
function snu(dx, dy) { // i piksler
  const grad = 180 / Math.PI / ((side / 2) * zoom);
  rot = [((rot[0] - dx * grad + 540) % 360) - 180, klem(rot[1] + dy * grad, -90, 90)];
  oppdater();
}

// Snur kula til landet, med hele kula synlig, så den ser ut som en globus og ikke et flatt kart. Uten animasjon når systemet ber om mindre bevegelse.
function tilLandet() {
  cancelAnimationFrame(tur);
  const fra = [...rot];
  const z0 = zoom;
  const dl = ((land.senter[0] - fra[0] + 540) % 360) - 180;
  const db = land.senter[1] - fra[1];
  const tid = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200;
  const start = performance.now();
  const steg = (na) => {
    const t = tid ? klem((na - start) / tid, 0, 1) : 1;
    const e = t * t * (3 - 2 * t);
    rot = [((fra[0] + dl * e + 540) % 360) - 180, fra[1] + db * e];
    zoom = z0 + (1 - z0) * e;
    oppdater();
    if (t < 1) tur = requestAnimationFrame(steg);
  };
  tur = requestAnimationFrame(steg);
}

// ---------- Styring ----------

const fingre = new Map();
const avstand = () => { const [a, b] = [...fingre.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
flate.addEventListener('pointerdown', (e) => {
  cancelAnimationFrame(tur);
  flate.setPointerCapture(e.pointerId);
  fingre.set(e.pointerId, [e.clientX, e.clientY]);
});
flate.addEventListener('pointermove', (e) => {
  const p = fingre.get(e.pointerId);
  if (!p || !land) return;
  const for_ = fingre.size === 2 ? avstand() : 0;
  fingre.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingre.size === 1) snu(e.clientX - p[0], e.clientY - p[1]);
  else if (for_) settZoom(zoom * avstand() / for_);
});
for (const t of ['pointerup', 'pointercancel']) flate.addEventListener(t, (e) => fingre.delete(e.pointerId));
flate.addEventListener('wheel', (e) => {
  e.preventDefault();
  cancelAnimationFrame(tur);
  settZoom(zoom * Math.exp(-e.deltaY * 0.0015));
}, { passive: false });
flate.addEventListener('keydown', (e) => {
  const pil = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
  if (!pil && !['+', '-'].includes(e.key)) return;
  e.preventDefault();
  cancelAnimationFrame(tur);
  if (pil) snu(...pil); else settZoom(zoom * (e.key === '+' ? 1.3 : 1 / 1.3));
});
$('globus-inn').addEventListener('click', () => { cancelAnimationFrame(tur); settZoom(zoom * 1.4); });
$('globus-ut').addEventListener('click', () => { cancelAnimationFrame(tur); settZoom(zoom / 1.4); });
$('globus-hjem').addEventListener('click', () => { if (land) tilLandet(); });
$('globus-lukk').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => { cancelAnimationFrame(tur); clearTimeout(ro); fingre.clear(); });
window.addEventListener('resize', () => { if (dialog.open) { maal(); oppdater(); } });

export async function apneGlobus(iso) {
  const status = $('globus-status');
  land = null;
  status.textContent = 'Henter globusen …';
  status.hidden = false;
  dialog.showModal();
  try {
    kart = await hent();
  } catch {
    status.textContent = 'Klarte ikke å hente globusen.';
    return;
  }
  if (!dialog.open) return;
  status.hidden = true;
  land = { ...kart.land[iso], form: kart.fin.alt.features.find((f) => f.id === iso) };
  maal();
  rot = [land.senter[0] - 100, land.senter[1] * 0.3]; // starter et stykke unna, så man ser hvor den snur
  zoom = 1;
  tilLandet();
}
