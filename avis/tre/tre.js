// Ferdighetstreet for svensk skole: henter treet fra Firestore (private/svenskskola) og tegner det.
//
// Treet skrives av .github/workflows/svenskskola.yml fra tools/svenskskola/tre.json, som den
// nattlige jobben i vaulten holder ved like: én node per tema fra den daglige artikkelen om svensk
// skole i avisa, med «bygger_pa» som peker på temaene den bygger på. Ingenting om Vidar står her.
//
// Tegning: hver node får et lag etter den lengste veien fra en rot, lagene står ovenfra og ned,
// og kantene tegnes som kurver i en SVG bak kortene, regnet ut fra der kortene havnet. Et klikk
// på en node viser hva den handlet om, sammenligningen med Norge og en lenke til utgaven.
//
// Lokal forhåndsvisning uten Firebase: http://localhost:8000/avis/tre/?fil=1 leser
// tools/svenskskola/tre.json. Det virker bare på localhost, og tools/ publiseres ikke.

import { getFirestore, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { app, configured, mountAuthBar, onUser, signIn, showError } from '/js/auth.js';

const $ = (id) => document.getElementById(id);
const DATO = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long' });
const STATUS = { 'gjennomgått': 'Genomgånget', neste: 'Nästa', senere: 'Senare' };
const SVG = 'http://www.w3.org/2000/svg';

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const somDato = (iso) => new Date(iso + 'T12:00:00');

function say(text, withLogin) {
  const n = $('notice');
  n.textContent = text;
  if (withLogin) {
    const b = el('button', 'btn', 'Logg inn med Google');
    b.type = 'button';
    b.addEventListener('click', () => signIn().catch(showError));
    n.append(b);
  }
  n.hidden = false;
}

let noder = [];
let valgt = null;

// Laget til en node: 0 for en rot, ellers én mer enn det dypeste den bygger på.
function lagFor(byId) {
  const lag = new Map();
  const finn = (id) => {
    if (lag.has(id)) return lag.get(id);
    lag.set(id, 0); // vern mot sykler; sjekken i tools/ skal ha stoppet dem
    const n = byId.get(id);
    const l = Math.max(-1, ...(n.bygger_pa || []).filter((f) => byId.has(f)).map(finn)) + 1;
    lag.set(id, l);
    return l;
  };
  for (const id of byId.keys()) finn(id);
  return lag;
}

function render(tre) {
  noder = tre.noder;
  const byId = new Map(noder.map((n) => [n.id, n]));
  const lag = lagFor(byId);
  const rader = [];
  for (const n of noder) (rader[lag.get(n.id)] ||= []).push(n);

  $('tre-tittel').textContent = tre.tittel || 'Svensk skola';
  const g = noder.filter((n) => n.status === 'gjennomgått').length;
  $('framdrift').textContent = `${g} av ${noder.length} ämnen genomgångna`;
  $('updated').textContent = tre.oppdatert ? 'Uppdaterad ' + DATO.format(somDato(tre.oppdatert)) : '';

  const box = $('lag');
  box.replaceChildren();
  for (const rad of rader) {
    const r = el('div', 'rad');
    for (const n of rad || []) {
      const b = el('button', 'node ' + klasse(n.status));
      b.type = 'button';
      b.dataset.id = n.id;
      b.setAttribute('aria-pressed', 'false');
      b.append(el('span', 'node-tittel', n.tittel));
      b.append(el('span', 'node-status', n.dato ? STATUS[n.status] + ' · ' + DATO.format(somDato(n.dato)) : STATUS[n.status]));
      b.addEventListener('click', () => velg(n));
      r.append(b);
    }
    box.append(r);
  }
  $('notice').hidden = true;
  $('tre-side').hidden = false;
  tegnKanter();
  if (document.fonts) document.fonts.ready.then(tegnKanter); // kortene kan endre størrelse når skriften er lastet
  const sist = noder.filter((n) => n.status === 'gjennomgått').sort((a, b) => (a.dato < b.dato ? 1 : -1))[0];
  if (sist && !valgt) velg(sist);
}

const klasse = (s) => (s === 'gjennomgått' ? 'gjennomgatt' : s);

function tegnKanter() {
  const svg = $('kanter');
  const tre = $('tre').getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${tre.width} ${tre.height}`);
  svg.setAttribute('width', tre.width);
  svg.setAttribute('height', tre.height);
  svg.replaceChildren();
  const pos = new Map();
  for (const b of document.querySelectorAll('.node')) {
    const r = b.getBoundingClientRect();
    pos.set(b.dataset.id, { x: r.left - tre.left + r.width / 2, top: r.top - tre.top, bunn: r.bottom - tre.top });
  }
  for (const n of noder) {
    const til = pos.get(n.id);
    for (const f of n.bygger_pa || []) {
      const fra = pos.get(f);
      if (!fra || !til) continue;
      const midt = (fra.bunn + til.top) / 2;
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', `M${fra.x},${fra.bunn} C${fra.x},${midt} ${til.x},${midt} ${til.x},${til.top}`);
      p.setAttribute('class', 'kant ' + klasse(n.status));
      svg.append(p);
    }
  }
}

function velg(n) {
  valgt = n;
  for (const b of document.querySelectorAll('.node')) b.setAttribute('aria-pressed', String(b.dataset.id === n.id));
  $('d-tittel').textContent = n.tittel;
  $('d-meta').textContent = n.dato ? STATUS[n.status] + ' i avisan ' + DATO.format(somDato(n.dato)) : STATUS[n.status];
  $('d-sammendrag').textContent = n.sammendrag || (n.status === 'neste' ? 'Kommer i en av de närmaste artiklarna.' : 'Kommer senare.');
  $('d-norge').textContent = n.norge || '';
  $('d-norge').hidden = !n.norge;
  const a = $('d-lenke');
  a.hidden = !n.dato;
  if (n.dato) a.href = '/avis/#' + n.dato;
  $('detalj').hidden = false;
}

let ventende = null;
window.addEventListener('resize', () => {
  cancelAnimationFrame(ventende);
  ventende = requestAnimationFrame(() => { if (noder.length) tegnKanter(); });
});

const params = new URLSearchParams(location.search);
const lokal = ['localhost', '127.0.0.1'].includes(location.hostname) && params.get('fil');

mountAuthBar($('auth'));

if (lokal) {
  fetch('/tools/svenskskola/tre.json').then((r) => r.json()).then(render)
    .catch(() => say('Fant ikke tools/svenskskola/tre.json.'));
} else if (!configured) {
  say('Innloggingen er ikke satt opp ennå: js/firebase-config.js mangler verdiene fra Firebase-prosjektet.');
} else {
  const db = getFirestore(app);
  onUser(async (user) => {
    if (!user) {
      $('tre-side').hidden = true;
      say('Treet er privat.', true);
      return;
    }
    say('Henter treet …');
    try {
      const snap = await getDoc(doc(db, 'private', 'svenskskola'));
      if (!snap.exists()) { say('Treet er ikke laget ennå. Det fylles av nattjobben.'); return; }
      render(JSON.parse(snap.data().json));
    } catch (err) {
      say(err && err.code === 'permission-denied'
        ? 'Denne kontoen har ikke tilgang.'
        : 'Klarte ikke å hente treet (' + (err && err.code ? err.code : 'ukjent feil') + ').');
    }
  });
}
