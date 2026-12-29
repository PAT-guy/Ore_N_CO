/** « Carotte flash » : reconnaître dix carottes, à la loupe puis avec les tests de terrain. */
import { mulberry32, type Rng } from './rng';

type RGB = [number, number, number];
interface Look {
  /** couleurs des grains et leur poids */
  grains: [RGB, number][];
  /** taille des grains, en pixels */
  size: number;
  /** contraste des joints de grains, de 0 à 1 */
  edge?: number;
  /** étirement horizontal des grains */
  stretch?: number;
  bands?: { colors: RGB[]; width: number; wave: number };
  /** gros cristaux ou fragments posés dans la matrice */
  spots?: { color: RGB; n: number; r: number; round?: boolean }[];
  veins?: { color: RGB; n: number; w: number; specks?: RGB }[];
}
export interface CoreSample {
  id: string; name: string; look: Look;
  loupe: string; test: string; why: string;
  /** trois confusions plausibles */
  others: [string, string, string];
}

const QZ: RGB = [205, 205, 200], BLACK: RGB = [38, 38, 40], BRASS: RGB = [214, 172, 58], WHITE: RGB = [240, 240, 234];

export const SAMPLES: CoreSample[] = [
  { id: 'granite', name: 'Granite', look: { grains: [[[226, 160, 150], 4], [QZ, 3], [WHITE, 2], [BLACK, 1]], size: 13, edge: .25 },
    loupe: 'Cristaux tous visibles à l’œil nu et de taille voisine : quartz gris, feldspaths roses et blancs, mica noir.',
    test: 'Raye le verre. Aucune réaction à l’acide. Densité faible, environ 2,65.',
    why: 'Une texture entièrement cristallisée à grains visibles indique un magma refroidi lentement, en profondeur.', others: ['Porphyre cuprifère', 'Grès', 'Pegmatite'] },
  { id: 'porphyre', name: 'Porphyre cuprifère', look: { grains: [[[176, 160, 154], 3], [[158, 144, 142], 2]], size: 4, edge: .1, spots: [{ color: WHITE, n: 34, r: 11 }, { color: BRASS, n: 45, r: 2, round: true }], veins: [{ color: [218, 218, 212], n: 7, w: 4, specks: BRASS }] },
    loupe: 'Grands feldspaths blancs dans une pâte fine, recoupés par un réseau de veinules de quartz à grains jaune laiton.',
    test: 'Les grains jaunes se rayent au couteau et laissent une poudre vert-noir : c’est de la chalcopyrite. Aucune réaction à l’acide.',
    why: 'Deux tailles de cristaux révèlent un refroidissement en deux temps. Le réseau de veinules, ou stockwerk, porte le cuivre.', others: ['Granite', 'Volcanites', 'Kimberlite'] },
  { id: 'skarn', name: 'Skarn', look: { grains: [[[142, 70, 42], 5], [[98, 122, 70], 3], [[112, 50, 34], 2]], size: 12, edge: .4, spots: [{ color: BRASS, n: 26, r: 5 }, { color: BLACK, n: 12, r: 6 }] },
    loupe: 'Grenats bruns et pyroxènes verts en gros grains, avec des plages jaune laiton et des amas noirs.',
    test: 'Dense, souvent plus de 3. Les amas noirs attirent l’aimant : c’est de la magnétite. L’acide ne réagit que sur la calcite restante.',
    why: 'Le skarn naît quand les fluides d’une intrusion transforment un calcaire. Il peut porter du cuivre, du fer, du zinc ou de l’or.', others: ['Péridotite', 'Formation ferrifère', 'Gabbro'] },
  { id: 'fer', name: 'Formation ferrifère', look: { grains: [[[150, 150, 150], 1]], size: 5, bands: { colors: [[146, 48, 44], [62, 62, 70], [170, 70, 56], [52, 50, 58], [196, 180, 168]], width: 15, wave: 4 } },
    loupe: 'Rubans réguliers, rouges et gris métallique, d’un millimètre à quelques centimètres.',
    test: 'Dense, en général plus de 3 quand elle est fraîche. Laisse une trace brun-rouge, celle de l’hématite. Les rubans à magnétite attirent l’aimant.',
    why: 'Ces rubans de fer et de silice se sont déposés dans des mers anciennes, pour la plupart entre 3,8 et 1,7 milliards d’années avant nous.', others: ['Schiste', 'Skarn', 'Limonite'] },
  { id: 'chromitite', name: 'Chromitite', look: { grains: [[[30, 30, 32], 7], [[52, 50, 52], 3], [[112, 122, 88], 1]], size: 7, edge: .35 },
    loupe: 'Petits grains noirs serrés à éclat submétallique, avec un peu de silicate vert entre eux.',
    test: 'Très lourde, plus de 4. Trace brune. Aimant faible ou nul, ce qui la distingue de la magnétite.',
    why: 'La chromite cristallise tôt et s’accumule en couches ou en lentilles dans les roches ultrabasiques. C’est le minerai de chrome.', others: ['Argilite carbonée', 'Gabbro', 'Cornéenne'] },
  { id: 'kimberlite', name: 'Kimberlite', look: { grains: [[[72, 98, 88], 3], [[60, 84, 78], 2]], size: 4, edge: .1, spots: [{ color: [120, 138, 88], n: 24, r: 10, round: true }, { color: [166, 158, 142], n: 12, r: 15 }, { color: [132, 28, 48], n: 9, r: 4, round: true }] },
    loupe: 'Fragments anguleux et olivines arrondies dans une pâte bleu-vert. Quelques grenats rouge foncé.',
    test: 'Assez tendre et altérée. Peut mousser à l’acide, car la pâte contient des carbonates.',
    why: 'Ce magma très profond remonte vite et arrache des morceaux de roche au passage, parfois des diamants. Environ 1 % seulement des kimberlites connues sont exploitables.', others: ['Porphyre cuprifère', 'Péridotite', 'Skarn'] },
  { id: 'peridotite', name: 'Péridotite', look: { grains: [[[134, 150, 72], 6], [[112, 128, 62], 3], [[58, 70, 46], 2]], size: 10, edge: .35 },
    loupe: 'Grains vert olive à éclat vitreux, avec quelques pyroxènes plus sombres. Ni quartz ni feldspath visible.',
    test: 'Dense, environ 3,3 quand elle est fraîche. Aucune réaction à l’acide. Devient magnétique quand elle est serpentinisée.',
    why: 'Riche en olivine, elle forme l’essentiel du manteau supérieur. Son altération tropicale donne les latérites à nickel.', others: ['Gabbro', 'Kimberlite', 'Saprolite'] },
  { id: 'gabbro', name: 'Gabbro', look: { grains: [[[58, 66, 60], 5], [[196, 200, 196], 4], [[86, 98, 84], 2]], size: 14, edge: .3 },
    loupe: 'Gros cristaux emboîtés, sombres (pyroxène) et gris clair (plagioclase). Pas de quartz visible.',
    test: 'Raye le verre. Densité proche de 2,9, donc plus lourd qu’un granite. Aucune réaction à l’acide.',
    why: 'Même texture que le granite, mais une composition basique : c’est l’équivalent profond du basalte.', others: ['Granite', 'Péridotite', 'Volcanites'] },
  { id: 'marbre', name: 'Marbre', look: { grains: [[[236, 238, 238], 6], [[218, 224, 228], 3]], size: 13, edge: .16, veins: [{ color: [178, 186, 192], n: 4, w: 5 }] },
    loupe: 'Mosaïque de cristaux blancs qui brillent sur leurs plans de clivage. Aucun fossile.',
    test: 'Mousse vivement à l’acide dilué, mais faiblement si elle est riche en dolomite. Se raye au couteau.',
    why: 'C’est un calcaire recristallisé par la chaleur ou la pression. Près d’une intrusion, il peut annoncer un skarn.', others: ['Calcaire', 'Grès', 'Granite'] },
  { id: 'calcaire', name: 'Calcaire', look: { grains: [[[176, 184, 188], 3], [[166, 174, 180], 2]], size: 4, edge: .06, spots: [{ color: [216, 220, 216], n: 16, r: 7, round: true }] },
    loupe: 'Pâte grise très fine, sans cristaux visibles, avec des débris clairs de coquilles.',
    test: 'Mousse vivement à l’acide dilué. Se raye au couteau.',
    why: 'L’acide ne suffit pas à le séparer du marbre : ce sont le grain fin et les fossiles qui tranchent.', others: ['Marbre', 'Argilite', 'Volcanites'] },
  { id: 'gres', name: 'Grès', look: { grains: [[[222, 194, 128], 4], [[206, 176, 112], 3], [[234, 214, 160], 2]], size: 5, edge: .3, bands: { colors: [[222, 194, 128], [210, 180, 116]], width: 26, wave: 1 } },
    loupe: 'Grains de sable arrondis et soudés, tous de taille proche. Fines lamines de dépôt.',
    test: 'Rugueux au toucher. Ses grains de quartz rayent le verre. Pas de réaction à l’acide, sauf si le ciment est calcaire.',
    why: 'Des grains arrondis ont été transportés puis cimentés. Dans un granite, les cristaux ont poussé sur place et s’emboîtent.', others: ['Granite', 'Calcaire', 'Limonite'] },
  { id: 'carbonee', name: 'Argilite carbonée', look: { grains: [[[58, 60, 62], 3], [[48, 50, 52], 2]], size: 3, edge: .05, bands: { colors: [[60, 62, 64], [44, 46, 48]], width: 7, wave: 1 }, spots: [{ color: BRASS, n: 20, r: 3 }] },
    loupe: 'Roche noire à grain invisible, en feuillets minces. Petits cubes dorés dispersés.',
    test: 'Tendre, tache les doigts. Les cubes dorés ne se rayent pas au couteau : c’est de la pyrite, pas de l’or.',
    why: 'La matière organique piège des métaux et conduit le courant. Elle donne donc de fausses anomalies en géophysique électrique.', others: ['Chromitite', 'Cornéenne', 'Schiste'] },
  { id: 'corneenne', name: 'Cornéenne', look: { grains: [[[92, 92, 100], 3], [[82, 82, 90], 2], [[104, 102, 108], 1]], size: 4, edge: .08 },
    loupe: 'Roche gris foncé, compacte, à grain très fin. Ni feuillets ni cristaux orientés.',
    test: 'Très dure, elle raye le verre et casse en éclats tranchants. Aucune réaction à l’acide.',
    why: 'C’est une roche, souvent argileuse, cuite au contact d’une intrusion. Difficile à reconnaître seule : la proximité d’une intrusion confirme le diagnostic.', others: ['Argilite carbonée', 'Volcanites', 'Schiste'] },
  { id: 'schiste', name: 'Schiste', look: { grains: [[[150, 138, 160], 3], [[190, 182, 196], 2], [[112, 102, 124], 2]], size: 4, stretch: 11, edge: .12 },
    loupe: 'Feuillets ondulés et brillants, formés de paillettes de mica toutes orientées dans le même sens.',
    test: 'Se débite en plaquettes. Le mica clair se raye à l’ongle, le noir plus difficilement. Aucune réaction à l’acide.',
    why: 'La pression a aligné les micas. Ces feuillets sont métamorphiques et ne correspondent pas forcément aux couches d’origine.', others: ['Formation ferrifère', 'Argilite carbonée', 'Cornéenne'] },
  { id: 'pegmatite', name: 'Pegmatite', look: { grains: [[[240, 214, 214], 4], [[222, 222, 218], 3], [[196, 170, 200], 1]], size: 58, edge: .3, spots: [{ color: [52, 52, 58], n: 5, r: 15 }] },
    loupe: 'Cristaux géants, de plusieurs centimètres : feldspath clair, quartz, mica en livrets.',
    test: 'Raye le verre. Aucune réaction à l’acide. Densité faible, environ 2,6.',
    why: 'Les derniers liquides d’un granite, riches en eau, font pousser de très grands cristaux. Certaines pegmatites portent du lithium, de l’étain ou du tantale.', others: ['Granite', 'Marbre', 'Porphyre cuprifère'] },
  { id: 'limonite', name: 'Limonite', look: { grains: [[[202, 120, 48], 4], [[180, 98, 40], 3], [[222, 150, 74], 2]], size: 5, edge: .08, spots: [{ color: [112, 52, 34], n: 18, r: 6, round: true }] },
    loupe: 'Matière terreuse ocre à brun, sans texture de roche conservée. Petites concrétions brunes.',
    test: 'S’effrite à la main, trace jaune-brun. Aucune réaction à l’acide. Humide, elle est lourde et collante.',
    why: 'C’est l’horizon supérieur d’une latérite. Le nickel et le cobalt y sont piégés dans les oxydes, ce qui oriente vers la lixiviation acide.', others: ['Saprolite', 'Formation ferrifère', 'Grès'] },
  { id: 'saprolite', name: 'Saprolite', look: { grains: [[[172, 176, 94], 4], [[150, 152, 78], 3], [[196, 180, 104], 2]], size: 9, edge: .22, spots: [{ color: [112, 128, 66], n: 10, r: 16, round: true }], veins: [{ color: [96, 178, 126], n: 6, w: 4 }] },
    loupe: 'Roche verdâtre et friable qui garde le dessin de l’ancienne roche. Noyaux sains et filets vert vif.',
    test: 'Se creuse au couteau, sauf dans les noyaux. Aucune réaction à l’acide.',
    why: 'C’est la péridotite en cours d’altération, sous la limonite. Les filets verts sont de la garniérite, un minerai de nickel destiné à la fusion.', others: ['Limonite', 'Péridotite', 'Kimberlite'] },
  { id: 'volcanites', name: 'Volcanites', look: { grains: [[[112, 128, 104], 3], [[102, 118, 96], 2]], size: 4, edge: .08, spots: [{ color: [226, 230, 220], n: 26, r: 4, round: true }, { color: [70, 80, 70], n: 14, r: 5 }] },
    loupe: 'Pâte gris-vert très fine. Petites bulles remplies de minéraux clairs et rares cristaux sombres.',
    test: 'Raye en général le verre. Aucune réaction à l’acide, sauf dans les bulles remplies de calcite.',
    why: 'La pâte fine indique un refroidissement rapide en surface. Les bulles sont celles du gaz échappé de la lave.', others: ['Gabbro', 'Cornéenne', 'Porphyre cuprifère'] },
  { id: 'sulfures', name: 'Sulfures massifs', look: { grains: [[BRASS, 5], [[188, 156, 62], 4], [[92, 76, 58], 2], [[128, 130, 136], 1]], size: 5, edge: .25, bands: { colors: [[206, 170, 70], [176, 146, 66], [104, 84, 60]], width: 20, wave: 3 } },
    loupe: 'Masse métallique jaune à grain fin, avec des rubans bruns et gris. Presque aucun minéral de roche ordinaire.',
    test: 'Très lourde, autour de 4,5. Le jaune pâle ne se raye pas au couteau : c’est de la pyrite. Le jaune plus vif se raye : c’est de la chalcopyrite.',
    why: 'Plus de la moitié de la roche est faite de sulfures, déposés par des sources chaudes sur un fond marin. Cuivre à la base, zinc et plomb vers le sommet.', others: ['Skarn', 'Formation ferrifère', 'Argilite carbonée'] },
];

export const SERIES = 10;

const shuffle = <T>(r: Rng, a: T[]) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};
/** Série de dix : jusqu'à cinq carottes ratées la fois précédente reviennent, les autres sont tirées au sort. */
export function makeSeries(r: Rng, missed: string[] = []): { sample: CoreSample; choices: string[] }[] {
  const pool = shuffle(r, SAMPLES);
  const back = pool.filter((s) => missed.includes(s.id)).slice(0, SERIES / 2);
  const picked = shuffle(r, [...back, ...pool.filter((s) => !back.includes(s))].slice(0, SERIES));
  return picked.map((sample) => ({ sample, choices: shuffle(r, [sample.name, ...sample.others]) }));
}
/** 2 points à la loupe seule, 1 point après les tests de terrain. */
export const points = (right: boolean, tested: boolean) => (right ? (tested ? 1 : 2) : 0);

function drawCore(cv: HTMLCanvasElement, look: Look, seed: number) {
  const W = (cv.width = 760), H = (cv.height = 170), r = mulberry32(seed), g = cv.getContext('2d')!;
  const img = g.createImageData(W, H), st = look.stretch ?? 1, sx = look.size * st, sy = look.size;
  const total = look.grains.reduce((s, x) => s + x[1], 0);
  const nx = Math.ceil(W / sx) + 2, ny = Math.ceil((H + 10) / sy) + 2;
  const seeds = Array.from({ length: nx * ny }, () => {
    let k = r() * total, i = 0;
    while (i < look.grains.length - 1 && (k -= look.grains[i][1]) > 0) i++;
    return { x: r(), y: r(), c: look.grains[i][0], l: .92 + .16 * r() };
  });
  const phase = r() * 7;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = x / sx + .5, gy = (y + (st > 1 ? 5 + 5 * Math.sin(x / 45 + phase) : 0)) / sy + .5, cx = Math.floor(gx), cy = Math.floor(gy);
    let d1 = 9, d2 = 9, best = seeds[0];
    for (let j = Math.max(0, cy - 1); j <= Math.min(ny - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(nx - 1, cx + 1); i++) {
      const s = seeds[j * nx + i], dx = i + s.x - gx, dy = j + s.y - gy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; best = s; } else if (d < d2) d2 = d;
    }
    let col = best.c;
    if (look.bands) {
      const b = look.bands, u = x + y * .3 + Math.sin(y / 22 + phase) * b.wave + Math.sin(x / 31 + phase) * b.width * .5;
      const c = b.colors[Math.abs(Math.floor(u / b.width)) % b.colors.length];
      col = look.grains.length > 1 ? [(c[0] + col[0]) / 2, (c[1] + col[1]) / 2, (c[2] + col[2]) / 2] : c;
    }
    const l = best.l * (d2 - d1 < Math.min(.1, 1.6 / look.size) ? 1 - (look.edge ?? 0) : 1), o = (y * W + x) * 4;
    for (let k = 0; k < 3; k++) img.data[o + k] = col[k] * l;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const css = (c: RGB) => `rgb(${c.join(',')})`;
  for (const v of look.veins ?? []) for (let i = 0; i < v.n; i++) {
    let x = r() * W, y = -5;
    const lean = (r() - .5) * 1.6;
    g.strokeStyle = css(v.color); g.lineWidth = v.w * (.5 + r()); g.beginPath(); g.moveTo(x, y);
    const path: [number, number][] = [];
    while (y < H + 10) { y += 12; x += lean * 12 + (r() - .5) * 9; g.lineTo(x, y); path.push([x, y]); }
    g.stroke();
    if (v.specks) { g.fillStyle = css(v.specks); for (const [a, b] of path) if (r() < .7) { g.beginPath(); g.arc(a + (r() - .5) * 5, b, 1.5 + r() * 2.5, 0, 7); g.fill(); } }
  }
  for (const s of look.spots ?? []) for (let i = 0; i < s.n; i++) {
    const x = r() * W, y = r() * H, q = s.r * (.55 + .8 * r()), n = s.round ? 14 : 5, a0 = r() * 7;
    g.fillStyle = css(s.color); g.beginPath();
    for (let k = 0; k < n; k++) { const a = a0 + k / n * Math.PI * 2, m = q * (s.round ? 1 : .7 + .5 * r()); g.lineTo(x + Math.cos(a) * m * 1.25, y + Math.sin(a) * m); }
    g.closePath(); g.fill();
    g.strokeStyle = '#0003'; g.lineWidth = 1; g.stroke();
  }
  // volume du cylindre
  const sh = g.createLinearGradient(0, 0, 0, H);
  sh.addColorStop(0, '#000b'); sh.addColorStop(.16, '#0003'); sh.addColorStop(.34, '#fff3'); sh.addColorStop(.55, '#0000'); sh.addColorStop(1, '#000c');
  g.fillStyle = sh; g.fillRect(0, 0, W, H);
}

interface Memory { best: number; missed: string[] }
const KEY = 'orenco-carotte';
function readMemory(): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Memory>;
    return { best: Number(m.best) || 0, missed: Array.isArray(m.missed) ? m.missed.filter((x) => typeof x === 'string') : [] };
  } catch { return { best: 0, missed: [] }; }
}
export const bestCoreScore = () => readMemory().best;

/** Joue une série dans `el`. */
export function playCoreQuiz(el: HTMLElement) {
  const memory = readMemory(), seed = Math.floor(Math.random() * 1e9), series = makeSeries(mulberry32(seed), memory.missed);
  const log: { sample: CoreSample; answer: string; pts: number }[] = [];
  let i = 0;
  const score = () => log.reduce((s, x) => s + x.pts, 0);
  const ask = () => {
    const { sample, choices } = series[i];
    let tested = false;
    el.innerHTML = `<div class="hpanel flash"><p class="hint">Carotte ${i + 1} sur ${SERIES} · ${score()} point${score() > 1 ? 's' : ''}</p>
      <canvas role="img" aria-label="Carotte à identifier, dessin de principe"></canvas>
      <p><b>À la loupe.</b> ${sample.loupe}</p>
      <p class="fl-test"><button type="button">Faire les tests de terrain (1 point au lieu de 2)</button></p>
      <div class="fl-choices">${choices.map((c) => `<button type="button" data-c="${c}">${c}</button>`).join('')}</div>
      <div class="fl-out" role="status"></div></div>`;
    drawCore(el.querySelector('canvas')!, sample.look, seed + i);
    const test = el.querySelector<HTMLElement>('.fl-test')!, showTest = () => { test.innerHTML = `<b>Tests.</b> ${sample.test}`; };
    test.querySelector('button')!.onclick = () => { tested = true; showTest(); el.querySelector<HTMLButtonElement>('.fl-choices button')!.focus(); };
    el.querySelectorAll<HTMLButtonElement>('.fl-choices button').forEach((b) => (b.onclick = () => {
      const answer = b.dataset.c!, right = answer === sample.name, pts = points(right, tested);
      log.push({ sample, answer, pts });
      showTest();
      el.querySelectorAll<HTMLButtonElement>('.fl-choices button').forEach((x) => { x.disabled = true; if (x.dataset.c === sample.name) x.classList.add('good'); else if (x === b) x.classList.add('bad'); });
      const other = SAMPLES.find((s) => s.name === answer);
      el.querySelector('.fl-out')!.innerHTML = `<p><b class="${right ? 'ok' : 'ko'}">${right ? `Juste, ${pts} point${pts > 1 ? 's' : ''}.` : `Non, c’était : ${sample.name}.`}</b> ${sample.why}</p>${!right && other ? `<p class="hint">Pour comparer, ${answer} : ${other.loupe}</p>` : ''}<button type="button" class="primary">${i + 1 < SERIES ? 'Carotte suivante' : 'Voir le résultat'}</button>`;
      const next = el.querySelector<HTMLButtonElement>('.fl-out button')!;
      next.onclick = () => { i++; if (i < SERIES) ask(); else end(); };
      next.focus();
    }));
  };
  const end = () => {
    const s = score(), missed = log.filter((x) => !x.pts);
    try { localStorage.setItem(KEY, JSON.stringify({ best: Math.max(memory.best, s), missed: missed.map((x) => x.sample.id) })); } catch { /* stockage indisponible */ }
    el.innerHTML = `<div class="hpanel flash"><h3>${s} points sur ${2 * SERIES}</h3><p class="hint">${log.length - missed.length} roches reconnues sur ${SERIES}. Meilleur résultat : ${Math.max(memory.best, s)}.</p>
      ${missed.length ? `<p><b>À revoir.</b> ${missed.length > SERIES / 2 ? 'Cinq de ces carottes au moins' : 'Ces carottes'} reviendront dans ta prochaine série.</p><ul>${missed.map((x) => `<li><b>${x.sample.name}</b>, prise pour : ${x.answer}. ${x.sample.loupe}</li>`).join('')}</ul>` : '<p>Aucune erreur.</p>'}
      <button type="button" class="primary">Nouvelle série</button></div>`;
    const again = el.querySelector<HTMLButtonElement>('button')!;
    again.onclick = () => playCoreQuiz(el);
    again.focus();
  };
  ask();
}
