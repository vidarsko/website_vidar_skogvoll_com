// Dagens sjakkstilling i avisa: et brett og tre kort som snus (trekk, planer, variant).
//
// Kortet lages av tools/sjakk.py fra repertoaret på sjakk.skogvoll.com. Det har stillingen (FEN uten
// trekktellere), motstanderens forrige trekk og vårt trekk som felt («e2e4»), og tekstene. Brettet
// står alltid fra vår side. Pila med trekket kommer når trekkortet snus. Ingenting lagres.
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
  for (const felt of kort.forrige ? [kort.forrige.slice(0, 2), kort.forrige.slice(2, 4)] : []) {
    const [x, y] = hjorne(felt);
    brett.append(s('rect', { class: 'sist', x, y, width: RUTE, height: RUTE }));
  }
  const liste = { w: [], b: [] };
  kort.stilling.split(' ')[0].split('/').forEach((rad, i) => {
    let x = 0;
    for (const t of rad) {
      if (/\d/.test(t)) { x += Number(t); continue; }
      const felt = 'abcdefgh'[x++] + (8 - i);
      const side = t === t.toLowerCase() ? 'b' : 'w';
      const [bx, by] = hjorne(felt);
      brett.append(s('use', { href: BRIKKER + side + t.toLowerCase(), x: bx, y: by }));
      liste[side].push(NAVN[t.toLowerCase()] + ' ' + felt);
    }
  });
  brett.setAttribute('aria-label', 'Sjakkbrett. Hvit: ' + liste.w.join(', ') + '. Svart: ' + liste.b.join(', ') + '.');

  const pil = () => {
    const [[x1, y1], [x2, y2]] = [kort.uci.slice(0, 2), kort.uci.slice(2, 4)].map((f) => hjorne(f).map((n) => n + RUTE / 2));
    const lengde = Math.hypot(x2 - x1, y2 - y1);
    const [dx, dy] = [(x2 - x1) / lengde, (y2 - y1) / lengde];
    const [bx, by] = [x2 - dx * 15, y2 - dy * 15]; // der spissen begynner
    brett.append(
      s('line', { class: 'pil', x1: x1 + dx * 8, y1: y1 + dy * 8, x2: bx - dx * 3, y2: by - dy * 3 }),
      s('polygon', { class: 'pilspiss', points: [[x2, y2], [bx - dy * 10, by + dx * 10], [bx + dy * 10, by - dx * 10]].map((p) => p.join()).join(' ') }),
    );
  };
  return { brett, pil };
}

export function tegn(kort, flate, svarboks) {
  const { brett, pil } = lagBrett(kort);
  const boks = el('div', 'sjakk-brettboks');
  boks.append(brett, el('p', 'sjakk-tur', 'Du er ' + kort.farge + ', og det er ditt trekk.'));

  const sider = [
    ['Trekk', () => { pil(); return el('span', 'land-ord', kort.trekk); }],
    ['Planer', () => {
      const ul = el('ul', 'sjakk-planer');
      for (const p of kort.planer) {
        const li = el('li');
        if (p.kort) li.append(el('strong', null, p.kort));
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
    b.addEventListener('click', () => {
      const apent = el('div', 'landkort apent');
      apent.tabIndex = -1;
      apent.append(el('span', 'land-navn', navn), innhold());
      b.replaceWith(apent);
      igjen--;
      svar();
      apent.focus({ preventScroll: true });
    });
    rad.append(b);
  }
  flate.replaceChildren(boks, rad);
  svar();
}
