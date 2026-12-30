// Dagens sjakkstilling i avisa: et brett og tre kort som snus (trekk, planer, variant).
//
// Kortet lages av tools/sjakk.py fra repertoaret på sjakk.skogvoll.com. Det har stillingen (FEN uten
// trekktellere), motstanderens forrige trekk og vårt trekk som felt («e2e4»), og tekstene. Brettet
// står alltid fra vår side. Når trekkortet snus, spilles trekket på brettet. Når planene snus, kommer
// også trekket (planene gjelder stillingen etter det), og ideene (grønt) og truslene (rødt, stiplet)
// tegnes med lapper på brettet, som på sjakk.skogvoll.com (js/lapper.js der). Ingenting lagres.
// Brikkene (/avis/sjakk/brikker.svg) er tegnet av Cburnett og Rfc1394, CC BY-SA 3.0.
const SVG = 'http://www.w3.org/2000/svg';
const BRIKKER = '/avis/sjakk/brikker.svg#';
const NAVN = { p: 'bonde', n: 'springer', b: 'løper', r: 'tårn', q: 'dronning', k: 'konge' };
const RUTE = 40; // brikkene er tegnet i 40 × 40

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function s(tag, attr, text) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

function lagBrett(kort) {
  const svart = kort.farge === 'svart';
  // Øvre venstre hjørne av ruta, sett fra vår side.
  const hjorne = (felt) => {
    const x = 'abcdefgh'.indexOf(felt[0]);
    const y = 8 - Number(felt[1]);
    return (svart ? [7 - x, 7 - y] : [x, y]).map((n) => n * RUTE);
  };
  const brett = s('svg', { viewBox: '0 0 320 320', class: 'sjakkbrett', role: 'img' });
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const lys = (x + y) % 2 === 0; // likt fra begge sider
      brett.append(s('rect', { class: lys ? 'lys' : 'mork', x: x * RUTE, y: y * RUTE, width: RUTE, height: RUTE }));
      const paa = lys ? ' pa-lys' : ' pa-mork';
      if (x === 0) brett.append(s('text', { class: 'koord' + paa, x: 2, y: y * RUTE + 9 }, svart ? y + 1 : 8 - y));
      if (y === 7) brett.append(s('text', { class: 'koord' + paa, x: x * RUTE + 38, y: 318, 'text-anchor': 'end' }, 'abcdefgh'[svart ? 7 - x : x]));
    }
  }
  const lag = s('g', {}); // det siste trekket og brikkene
  const tegning = s('g', {}); // ringer og piler
  brett.append(lag, tegning);
  const midt = (felt) => hjorne(felt).map((n) => n + RUTE / 2);

  const still = (fen, siste) => {
    lag.replaceChildren();
    for (const felt of siste ? [siste.slice(0, 2), siste.slice(2, 4)] : []) {
      const [x, y] = hjorne(felt);
      lag.append(s('rect', { class: 'sist', x, y, width: RUTE, height: RUTE }));
    }
    const liste = { w: [], b: [] };
    fen.split(' ')[0].split('/').forEach((rad, i) => {
      let x = 0;
      for (const t of rad) {
        if (/\d/.test(t)) { x += Number(t); continue; }
        const felt = 'abcdefgh'[x++] + (8 - i);
        const side = t === t.toLowerCase() ? 'b' : 'w';
        const [bx, by] = hjorne(felt);
        lag.append(s('use', { href: BRIKKER + side + t.toLowerCase(), x: bx, y: by }));
        liste[side].push(NAVN[t.toLowerCase()] + ' ' + felt);
      }
    });
    brett.setAttribute('aria-label', 'Sjakkbrett. Hvit: ' + liste.w.join(', ') + '. Svart: ' + liste.b.join(', ') + '.');
  };

  // «Gf1c4» er en pil og «Gd5» en ring. R er trussel, alle andre farger er vår idé.
  const tegn = (t) => {
    const slag = t[0] === 'R' ? 'trussel' : 'ide';
    const [x1, y1] = midt(t.slice(1, 3));
    if (t.length < 5) {
      tegning.append(s('circle', { class: 'ring-' + slag, cx: x1, cy: y1, r: 17 }));
      return;
    }
    const [x2, y2] = midt(t.slice(3, 5));
    const lengde = Math.hypot(x2 - x1, y2 - y1);
    const [dx, dy] = [(x2 - x1) / lengde, (y2 - y1) / lengde];
    const [bx, by] = [x2 - dx * 15, y2 - dy * 15]; // der spissen begynner
    tegning.append(
      s('line', { class: 'pil pil-' + slag, x1: x1 + dx * 8, y1: y1 + dy * 8, x2: bx - dx * 3, y2: by - dy * 3 }),
      s('polygon', { class: 'spiss-' + slag, points: [[x2, y2], [bx - dy * 10, by + dx * 10], [bx + dy * 10, by - dx * 10]].map((p) => p.join()).join(' ') }),
    );
  };
  still(kort.stilling, kort.forrige);
  return { brett, still, tegn, midt };
}

// Lappene ved pilene: nær pila, helst over tomme ruter, og aldri over hverandre. Mål i ruter fra
// øvre venstre hjørne. Et trykk lukker en lapp til en prikk, og et nytt trykk åpner den.
const overlapp = (a, b) => Math.max(0, Math.min(a.x + a.b / 2, b.x + b.b / 2) - Math.max(a.x - a.b / 2, b.x - b.b / 2))
  * Math.max(0, Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2));

function visLapper(planer, fen, midt, ramme) {
  const punkt = (felt) => { const [x, y] = midt(felt); return { x: x / RUTE, y: y / RUTE }; };
  const opptatt = [];
  fen.split(' ')[0].split('/').forEach((rad, i) => {
    let x = 0;
    for (const t of rad) {
      if (/\d/.test(t)) x += Number(t);
      else opptatt.push({ ...punkt('abcdefgh'[x++] + (8 - i)), b: 0.8, h: 0.8 });
    }
  });
  const maal = planer.flatMap((p) => p.tegn || []).map((t) => ({ ...punkt(t.slice(-2)), b: 0.5, h: 0.5 }));
  const lapper = [];
  const plasser = (l) => {
    const rute = ramme.clientWidth / 8;
    if (!rute) return;
    const [b, h] = [l.e.offsetWidth / rute, l.e.offsetHeight / rute];
    let best = Infinity;
    for (let y = h / 2 + 0.03; y <= 8 - h / 2; y += 0.125) {
      for (let x = b / 2 + 0.03; x <= 8 - b / 2; x += 0.125) {
        const her = { x, y, b, h };
        let pris = Math.hypot((x - l.anker.x) * 0.8, y - l.anker.y);
        if (pris >= best) continue;
        for (const o of opptatt) pris += 2.2 * overlapp(her, o);
        for (const m of maal) pris += 1.2 * overlapp(her, m);
        for (const a of lapper) if (a !== l && a.sted) pris += 60 * overlapp({ x, y, b: b + 0.1, h: h + 0.1 }, a.sted);
        if (pris < best) { best = pris; l.sted = her; }
      }
    }
    l.e.style.left = l.sted.x * 12.5 + '%';
    l.e.style.top = l.sted.y * 12.5 + '%';
  };
  const smal = matchMedia('(max-width: 700px)').matches;
  planer.forEach((p, i) => {
    const t = (p.tegn || [])[0];
    if (!t) return;
    const a = punkt(t.slice(1, 3));
    const c = punkt(t.slice(-2));
    const e = el('button', 'merkelapp ' + (p.slag === 'Trussel' ? 'trussel' : 'ide'));
    e.type = 'button';
    const navn = p.kort || p.slag;
    e.setAttribute('aria-label', navn);
    const l = { e, anker: { x: a.x + (c.x - a.x) * 0.6, y: a.y + (c.y - a.y) * 0.6 } };
    const sett = (apen) => {
      e.textContent = apen ? navn : '';
      e.classList.toggle('lukket', !apen);
      e.setAttribute('aria-expanded', String(apen));
    };
    e.addEventListener('click', () => { sett(e.classList.contains('lukket')); l.sted = null; plasser(l); });
    sett(!smal || i < 2); // på mobil er de to første åpne
    ramme.append(e);
    lapper.push(l);
  });
  const alle = () => { for (const l of lapper) l.sted = null; lapper.forEach(plasser); };
  new ResizeObserver(alle).observe(ramme); // går også med en gang
}

export function tegn(kort, flate, svarboks) {
  const { brett, still, tegn: tegnPaa, midt } = lagBrett(kort);
  const ramme = el('div', 'sjakk-ramme');
  ramme.append(brett);
  const tur = el('p', 'sjakk-tur', 'Du er ' + kort.farge + ', og det er ditt trekk.');
  const boks = el('div', 'sjakk-brettboks');
  boks.append(ramme, tur);

  const sider = [
    ['Trekk', () => {
      if (kort.etter) still(kort.etter, kort.uci);
      tur.textContent = 'Du er ' + kort.farge + ', og spilte ' + kort.trekk + '.';
      return el('span', 'land-ord', kort.trekk);
    }],
    ['Planer', () => {
      snu.Trekk?.();
      for (const p of kort.planer) (p.tegn || []).forEach(tegnPaa);
      visLapper(kort.planer, kort.etter || kort.stilling, midt, ramme);
      const ul = el('ul', 'sjakk-planer');
      for (const p of kort.planer) {
        const li = el('li');
        li.append(el('strong', p.slag === 'Trussel' ? 'trussel' : 'ide', p.kort || p.slag));
        li.append(p.tekst);
        ul.append(li);
      }
      return ul;
    }],
    ['Variant', () => {
      const v = el('div', 'sjakk-variant');
      v.append(el('span', 'land-ord', kort.variant));
      if (kort.undervariant) v.append(el('span', null, kort.undervariant));
      v.append(el('span', 'land-hint', kort.linje));
      return v;
    }],
  ];
  const snu = {}; // kortene som ikke er snudd ennå
  let igjen = sider.length;
  const svar = () => {
    if (igjen) {
      svarboks.replaceChildren(el('p', 'land-hint', 'Snu alle kortene, så kommer forklaringen.'));
      return;
    }
    const kilde = el('p', 'land-hint');
    const a = el('a', null, 'Åpne linja på sjakk.skogvoll.com');
    Object.assign(a, { href: kort.lenke, target: '_blank', rel: 'noopener noreferrer' });
    kilde.append(a);
    svarboks.replaceChildren(el('h3', null, kort.prinsipp || 'Forklaring'), el('p', 'huskeregel', kort.forklaring), kilde);
  };

  const rad = el('div', 'sjakk-kort');
  for (const [navn, innhold] of sider) {
    const b = el('button', 'landkort');
    b.type = 'button';
    b.setAttribute('aria-label', 'Vis ' + navn.toLowerCase());
    b.append(el('span', 'land-navn', navn), el('span', 'land-skjult', '?'));
    snu[navn] = () => {
      delete snu[navn];
      const apent = el('div', 'landkort apent');
      apent.tabIndex = -1;
      apent.append(el('span', 'land-navn', navn), innhold());
      b.replaceWith(apent);
      igjen--;
      svar();
      return apent;
    };
    b.addEventListener('click', () => snu[navn]().focus({ preventScroll: true }));
    rad.append(b);
  }
  flate.replaceChildren(boks, rad);
  svar();
}
