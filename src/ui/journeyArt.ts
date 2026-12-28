/**
 * The ground of the Journey, the bases its prizes stand on and the prizes themselves. The rendered files
 * (src/assets/land/) are used as soon as they are there; until then, and wherever one is missing, the same thing is
 * drawn here. A drawing is made once and then kept as a picture address.
 */
import { hasSprite, spriteArrived, spriteUrl } from '../render/sprites';
import { goldRockIcon, spriteImg } from './art';
import { el } from './dom';
import {
  boostIcon, buddyIcon, chestIcon, cloverIcon, coinIcon, geodeIcon, gemIcon, hammerIcon, keyIcon, skillsIcon, trophyIcon, workshopIcon,
} from './icons';

export interface Land {
  /** First and last level whose stop stands in it: the levels a player has while the place is his newest. */
  from: number;
  to: number;
  /** Ground: lit, plain, shaded. The plain one is also what stands there without a picture. */
  hi: string;
  ground: string;
  deep: string;
  /** Stone of the path here. */
  path: string;
  /** Its gem on the rail. */
  gem: string;
}

export const LANDS: readonly Land[] = [
  { from: 1, to: 4, hi: '#93d65a', ground: '#63b344', deep: '#3c8a3a', path: '#cbbd9c', gem: '#5fd35a' },
  { from: 5, to: 7, hi: '#7fa3bb', ground: '#54788f', deep: '#365468', path: '#a9b7c0', gem: '#ffb52e' },
  { from: 8, to: 11, hi: '#f3b562', ground: '#dd8d40', deep: '#b0602b', path: '#f0cf9c', gem: '#ff8a4a' },
  { from: 12, to: 15, hi: '#a785d8', ground: '#7a56ad', deep: '#523682', path: '#c9b6de', gem: '#c97bff' },
  { from: 16, to: 20, hi: '#e8f8ff', ground: '#a8d8ec', deep: '#6fadcb', path: '#eef6fa', gem: '#5fe0ff' },
  { from: 21, to: 27, hi: '#8c4b3c', ground: '#5f2f2a', deep: '#3a1b1b', path: '#a48a80', gem: '#ff5a2e' },
  { from: 28, to: 36, hi: '#7cc9a0', ground: '#3f9774', deep: '#23694f', path: '#f1e6c8', gem: '#ffd23f' },
  { from: 37, to: 41, hi: '#5a6bb4', ground: '#364585', deep: '#20295a', path: '#aab4d8', gem: '#8f7bff' },
  { from: 42, to: 60, hi: '#f6dda2', ground: '#d9b878', deep: '#a98548', path: '#fff1cf', gem: '#2fd6c8' },
];
export const landOf = (level: number): number => {
  const i = LANDS.findIndex((l) => level <= l.to);
  return i < 0 ? LANDS.length : i + 1;
};

const uri = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const made = new Map<string, string>();
const once = (key: string, draw: () => string): string => {
  let url = made.get(key);
  if (!url) made.set(key, (url = uri(draw())));
  return url;
};

// ====================================================================== the ground
/** Size of one tile in CSS px; the rendered ones have twice that. */
export const TILE_W = 390;
export const TILE_H = 550;

type Prop = (x: number, y: number, s: number) => string;
const at = (x: number, y: number, s: number, inner: string): string =>
  `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="3" cy="3" rx="25" ry="8" fill="#1a0e08" opacity=".28"/>${inner}</g>`;

const tree: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-5 2l2-22h7l2 22z" fill="#7a4a24"/><circle cx="-13" cy="-28" r="16" fill="#2f8a3a"/><circle cx="13" cy="-27" r="16" fill="#27782f"/><circle cx="0" cy="-42" r="19" fill="#43a845"/><path d="M-15-45a16 16 0 0 1 22-12a22 22 0 0 0-22 12z" fill="#a5e66a"/>');
const reed: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-12 2q-4-24-9-34M-4 2q0-28-2-44M5 2q2-24 8-38M12 2q3-16 12-24" stroke="#4d9a3a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-6-34v-13M13-32l3-11" stroke="#8a5428" stroke-width="7" stroke-linecap="round"/>');
const boulder = (a: string, b: string, c: string): Prop => (x, y, s) => at(x, y, s,
  `<path d="M-24 3l-3-15 12-15 19-3 17 10 4 17-7 7z" fill="${b}"/><path d="M-27-12l12-15 19-3-5 13-15 9z" fill="${a}"/><path d="M4-30l17 10 4 17-7 7-11-8-8-13z" fill="${c}"/>`);
const hexes: Prop = (x, y, s) => at(x, y, s, [[-14, 0, 34], [12, 2, 22], [-1, 6, 46], [-24, 8, 16], [22, 9, 12]].map(([a, b, h]) =>
  `<path d="M${a! - 11} ${b}v${-h!}h22v${h}l-6 5h-10z" fill="#3c5566"/><path d="M${a! - 11} ${b}v${-h!}h9v${h! + 5}l-3 0z" fill="#5b7c90"/><path d="M${a! - 11} ${b! - h!}l5-6h12l5 6-5 6h-12z" fill="#93b4c4"/>`).join(''));
const mesa: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-27 4l5-20 5-26 9-6h17l8 7 4 25 6 20z" fill="#c65f2b"/><path d="M-27 4l5-20 5-26 9-6h6l-5 30-2 22z" fill="#f09a4e"/><path d="M-21-17h44M-18-32h38" stroke="#8c3b1b" stroke-width="3" opacity=".55"/><path d="M-17-42l9-6h17l8 7-14 4z" fill="#ffc27c"/>');
const cactus: Prop = (x, y, s) => at(x, y, s,
  '<path d="M0 2v-42M0-14h-14v-13M0-9h14v-16" stroke="#2f7d46" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-3 0v-40M-17-15v-12M11-11v-14" stroke="#6fca76" stroke-width="3" fill="none" stroke-linecap="round"/>');
const gems = (a: string, b: string, c: string): Prop => (x, y, s) => at(x, y, s, [[-13, -14, 26, -16], [13, -12, 24, 15], [0, 2, 48, 0]].map(([a0, , h, r]) =>
  `<g transform="translate(${a0} 2) rotate(${r})"><path d="M-9 0v${-h! + 8}l9-10 9 10v${h! - 8}z" fill="${b}"/><path d="M-9 0v${-h! + 8}l9-10 0 ${h! + 2}z" fill="${a}"/><path d="M4 0v${-h! + 6}l5 2v${h! - 8}z" fill="${c}"/></g>`).join(''));
const lantern: Prop = (x, y, s) => at(x, y, s,
  '<circle cx="8" cy="-36" r="22" fill="#ffd46a" opacity=".3"/><path d="M-6 3v-54h16" stroke="#5a3218" stroke-width="5" fill="none"/><path d="M2-46h13l3 6v13h-19v-13z" fill="#8a5a1c"/><path d="M4-40h10v11h-10z" fill="#fff0a8"/>');
const fir: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-4 3v-12h8v12z" fill="#6b4a34"/><path d="M-22-6L0-34 22-6z" fill="#256a78"/><path d="M-18-22L0-48 18-22z" fill="#2f8391"/><path d="M-13-38L0-62 13-38z" fill="#3b9aa6"/><path d="M-13-38L0-62l5 9-9 6-4 9zM-18-22l9-13 5 6-6 7zM-22-6l10-13 6 6-6 7z" fill="#f3fbff"/>');
const coal: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-26 4l4-24 16-19 14 3 16 22 3 18z" fill="#2c1a1f"/><path d="M-26 4l4-24 16-19 4 12-9 17-4 14z" fill="#57393b"/><path d="M-6-22l7 8-3 8 6 9M8-20l-7 6" stroke="#ff8a2a" stroke-width="3.500" fill="none" stroke-linecap="round"/><path d="M-6-22l7 8-3 8" stroke="#ffe27a" stroke-width="1.500" fill="none"/>');
const pool: Prop = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="34" ry="17" fill="#2a1213"/><ellipse cy="2" rx="28" ry="13" fill="#ff6a1f"/><ellipse cy="4" rx="18" ry="7" fill="#ffd04a"/></g>`;
const banner: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-3 3v-68h6v68z" fill="#d79a2c"/><circle cy="-67" r="5" fill="#ffe08a"/><path d="M3-60h24v36l-12-8-12 8z" fill="#c42f45"/><path d="M3-60h8v31l-8 5z" fill="#e8596a"/><path d="M10-50l5-5 5 5-5 6z" fill="#ffd56a"/>');
const pillar: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-15 4v-7h30v7z" fill="#c9a24a"/><path d="M-10-3v-44h20v44z" fill="#e9e2cb"/><path d="M-10-3v-44h8v44z" fill="#fffaf0"/><path d="M4-3v-44h2v44z" fill="#b9ad90"/><path d="M-15-47v-8h30v8z" fill="#ffd56a"/>');
const crater: Prop = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="33" ry="18" fill="#5667ac"/><ellipse cy="3" rx="27" ry="13" fill="#171d45"/><path d="M-24 8a27 13 0 0 0 48 0a30 10 0 0 1-48 0z" fill="#3a4890"/></g>`;
const coral: Prop = (x, y, s) => at(x, y, s,
  '<path d="M0 2v-24M0-10l-16-14v-14M0-16l15-12v-15M0-22l-4-28M-16-26l-9-6M15-30l9-5" stroke="#d8465c" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-2 0v-20M-17-26v-10M13-30v-10M-5-34l-1-13" stroke="#ffa0a0" stroke-width="2.500" fill="none" stroke-linecap="round"/>');
const shell: Prop = (x, y, s) => at(x, y, s,
  '<path d="M-22 0q-2-28 22-32q24 4 22 32q-22 10-44 0z" fill="#ffe3c4"/><path d="M0 3v-34M-11 2l5-31M11 2l-5-31M-19 0l9-24M19 0l-9-24" stroke="#e59a82" stroke-width="2.500"/>');

/** What stands along the two edges of each land. The path runs between, on plain ground. */
const EDGE: readonly (readonly Prop[])[] = [
  [tree, reed, boulder('#c9cfc6', '#98a29a', '#6d7874'), tree],
  [hexes, boulder('#9db4c0', '#6b8494', '#415866'), hexes, gems('#ffe08a', '#ffb52e', '#c97a10')],
  [mesa, cactus, boulder('#ffcf94', '#e39450', '#ab5a2a'), cactus],
  [gems('#f0c8ff', '#b36be8', '#6c3aa8'), lantern, boulder('#a896c8', '#735ca0', '#483673'), gems('#ffc6f0', '#e86ad0', '#983a92')],
  [fir, gems('#ffffff', '#8fe4ff', '#3f9fd0'), fir, boulder('#ffffff', '#c9e6f2', '#86b4cc')],
  [coal, pool, coal, gems('#ffc08a', '#ff5a2e', '#a01c14')],
  [banner, pillar, pillar, gems('#fff2b0', '#ffc53f', '#b87410')],
  [crater, gems('#d8ceff', '#8f7bff', '#4b3aa8'), boulder('#7a86bc', '#4b5890', '#2a3364'), crater],
  [coral, shell, boulder('#fff0cc', '#d9bd88', '#9c7a48'), coral],
];

const noise = (n: number): number => {
  const v = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return v - Math.floor(v);
};

function drawLand(n: number): string {
  const l = LANDS[n - 1]!;
  const props = EDGE[n - 1]!;
  const spots: Array<{ x: number; y: number; s: number; p: Prop }> = [];
  for (let i = 0; i < 14; i++) {
    const left = i % 2 === 0;
    const out = noise(i + n * 20) * 34;
    spots.push({ x: left ? 8 + out : TILE_W - 8 - out, y: 44 + i * 35, s: 0.85 + noise(i * 3 + n) * 0.5, p: props[(i * 5 + Math.floor(i / 4)) % props.length]! });
  }
  let marks = '';
  for (let i = 0; i < 16; i++) {
    const x = noise(i * 7 + n) * TILE_W;
    const y = 30 + noise(i * 11 + n * 3) * (TILE_H - 60);
    const r = 18 + noise(i * 5 + n) * 46;
    marks += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${r.toFixed(0)}" ry="${(r * 0.42).toFixed(0)}" fill="${i % 2 ? l.hi : l.deep}" opacity="${i % 2 ? 0.28 : 0.2}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TILE_W} ${TILE_H}" preserveAspectRatio="none"><defs><linearGradient id="g"><stop offset="0" stop-color="${l.hi}"/><stop offset=".28" stop-color="${l.ground}"/><stop offset=".72" stop-color="${l.ground}"/><stop offset="1" stop-color="${l.deep}"/></linearGradient></defs>` +
    `<rect width="${TILE_W}" height="${TILE_H}" fill="url(#g)"/>${marks}${spots.map((s) => s.p(s.x, s.y, s.s)).join('')}</svg>`;
}

export const landPicture = (n: number): string => once(`land-${n}`, () => drawLand(n));

/** The tile of a land as the background of `node`: the drawing at once, the render once it is here. */
export function paintLand(node: HTMLElement, n: number): void {
  const name = `land/${n}_ground`;
  const put = (url: string): void => void (node.style.backgroundImage = `url("${url}")`);
  const url = spriteUrl(name);
  if (url) return put(url);
  put(landPicture(n));
  if (hasSprite(name)) void spriteArrived(name).then((late) => late && put(late));
}

/** The bank of cloud over a seam; without its picture the css draws one. */
export function paintMist(node: HTMLElement): void {
  // (a plain band stays behind the thick of the cloud: a picture that never comes must not lay the seam bare)
  const band = 'linear-gradient(180deg, transparent 38%, #f4ead8 50%, #f4ead8 60%, transparent 72%)';
  const put = (url: string): void => void (node.style.background = `url("${url}") 50% 0 / ${TILE_W}px 100% repeat-x, ${band}`);
  const url = spriteUrl('land/mist');
  if (url) put(url);
  else if (hasSprite('land/mist')) void spriteArrived('land/mist').then((late) => late && put(late));
}

// ====================================================================== the bases
export type BaseKind = 'stone' | 'tile' | 'crate' | 'hexagon' | 'pedestal' | 'crown';
/** Their widths on the road, in CSS px. */
export const BASE_W: Record<BaseKind, number> = { stone: 64, tile: 68, crate: 72, hexagon: 72, pedestal: 96, crown: 110 };
/** The file may carry the shorter or the longer word of its order. */
const BASE_FILES: Record<BaseKind, readonly string[]> = {
  stone: ['stone'], tile: ['tile', 'brass'], crate: ['crate', 'chest'], hexagon: ['hexagon', 'hex'], pedestal: ['pedestal'], crown: ['crown'],
};

/** A flat shape pushed down into a solid one: its top, and copies of it below in the colour of the side. */
const slab = (id: string, d: string, deep: number, top: string, side: string, rim: string): string =>
  `<defs><path id="${id}" d="${d}"/></defs>${Array.from({ length: deep }, (_, i) => `<use href="#${id}" y="${deep - i}" fill="${side}"/>`).join('')}` +
  `<use href="#${id}" fill="${top}" stroke="${rim}" stroke-width="2.500" stroke-linejoin="round"/>`;
const grad = (id: string, a: string, b: string, c: string): string =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const sideGrad = (id: string, a: string, b: string, c: string): string =>
  `<linearGradient id="${id}"><stop offset="0" stop-color="${b}"/><stop offset=".28" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;

const oval = (cx: number, cy: number, rx: number, ry: number): string => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0z`;
const HEX = 'M6 34L26 14H74L94 34L74 54H26z';

function drawBase(kind: BaseKind): string {
  const ink = '#2a130c';
  const body: Record<BaseKind, string> = {
    stone: `<defs>${grad('t', '#fffaf0', '#dccfb8', '#ab9a84')}${sideGrad('s', '#b8a68e', '#8b7a68', '#5b4c42')}</defs>${slab('a', oval(50, 32, 45, 25), 17, 'url(#t)', 'url(#s)', '#fff7e6')}<path d="${oval(50, 33, 33, 17)}" fill="none" stroke="#a8977f" stroke-width="2.500" opacity=".7"/>`,
    tile: `<defs>${grad('t', '#ffe9a0', '#ffc53f', '#cf8a1c')}${sideGrad('s', '#d8942a', '#a8620c', '#6a3a08')}</defs>${slab('a', 'M19 10H81Q86 10 88 15L96 48Q97 55 90 55H10Q3 55 4 48L12 15Q14 10 19 10z', 15, 'url(#t)', 'url(#s)', '#fff0b4')}<path d="M24 17H76L85 47H15z" fill="#b8741a" opacity=".45"/><g fill="#fff0b4" stroke="#8a500c" stroke-width="1.500"><circle cx="19" cy="16" r="2.600"/><circle cx="81" cy="16" r="2.600"/><circle cx="12" cy="48" r="3"/><circle cx="88" cy="48" r="3"/></g>`,
    crate: `<defs>${grad('t', '#f0b878', '#c98544', '#8f5426')}${sideGrad('s', '#a8662f', '#7d451d', '#4b2510')}</defs>${slab('a', 'M16 10H84L95 48H5z', 24, 'url(#t)', 'url(#s)', '#ffd9a0')}<path d="M14 18H86M11 29H89M8 39H92" stroke="#7d451d" stroke-width="2" opacity=".6"/><g fill="#ffc53f" stroke="#7a4708" stroke-width="1.500"><path d="M5 48h13v24H5zM82 48h13v24H82z"/></g><path d="M20 60h60" stroke="#4b2510" stroke-width="2"/>`,
    hexagon: `<defs>${grad('t', '#a8fff0', '#2cc4b0', '#0d7d76')}${sideGrad('s', '#1aa396', '#0a6a66', '#063f42')}</defs>${slab('a', HEX, 17, 'url(#t)', 'url(#s)', '#d8fff6')}<path d="M18 34L31 21H69L82 34L69 47H31z" fill="#0a5f5e" opacity=".45"/><path d="M18 34L31 21H69" fill="none" stroke="#e6fffa" stroke-width="2" opacity=".8"/>`,
    pedestal: `<defs>${grad('t', '#ffe0ac', '#d8924a', '#8a4c20')}${sideGrad('s', '#b8702f', '#8a4c20', '#4a2410')}${sideGrad('b', '#fff0b4', '#ffc53f', '#8f520a')}</defs>` +
      `${slab('c', oval(50, 44, 48, 23), 12, '#7a431c', 'url(#s)', '#ffc53f')}${slab('a', oval(50, 30, 40, 20), 13, 'url(#t)', 'url(#b)', '#fff0b4')}<path d="${oval(50, 30, 29, 13.5)}" fill="#6a3516" opacity=".5"/>`,
    crown: `<defs>${grad('t', '#ff8c94', '#d22b45', '#84132a')}${sideGrad('s', '#ffdf86', '#d8901c', '#7a4408')}${sideGrad('b', '#fff6cc', '#ffc53f', '#9a5a0c')}</defs>` +
      `${slab('c', oval(50, 47, 48, 22), 11, '#b06c12', 'url(#s)', '#fff0b4')}${slab('a', oval(50, 31, 41, 20), 15, '#ffc53f', 'url(#b)', '#fff6cc')}<path d="${oval(50, 31, 34, 15.5)}" fill="url(#t)"/>` +
      '<g stroke="#5a1020" stroke-width="1.200"><circle cx="17" cy="48" r="4" fill="#2cc4b0"/><circle cx="50" cy="59" r="5" fill="#e5324a"/><circle cx="83" cy="48" r="4" fill="#2cc4b0"/></g>',
  };
  const high = { stone: 78, tile: 76, crate: 78, hexagon: 78, pedestal: 84, crown: 86 }[kind];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 0 106 ${high + 4}"><ellipse cx="53" cy="${high - 13}" rx="50" ry="13" fill="#1a0a04" opacity=".42"/><g stroke-linejoin="round" stroke="${ink}" stroke-width="0">${body[kind]}</g></svg>`;
}

export function basePicture(kind: BaseKind): HTMLElement {
  const name = BASE_FILES[kind].map((f) => `land/base_${f}`).find(hasSprite);
  if (name) return spriteImg(name, 'jl-base', `<img alt="" draggable="false" src="${once(`base-${kind}`, () => drawBase(kind))}">`);
  const img = el('img', 'jl-base');
  img.alt = '';
  img.draggable = false;
  img.src = once(`base-${kind}`, () => drawBase(kind));
  return img;
}

// ====================================================================== the prizes
export type PrizeArt =
  | 'coins' | 'coins2' | 'gems' | 'double' | 'power' | 'fortune' | 'buddy' | 'chest' | 'chests' | 'key' | 'skillrow' | 'point' | 'hammer' | 'skin' | 'egg'
  | 'bench' | 'title' | 'fever' | 'boost';

const EGG = `<img class="ico" alt="" draggable="false" src="${uri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${grad('e', '#fff4dc', '#d9a86a', '#7a4522')}${grad('g', '#d2fff6', '#2cc4b0', '#0a6a66')}</defs><ellipse cx="50" cy="84" rx="42" ry="12" fill="#7a4a1c"/><path d="M8 80q12-12 42-10t42 10q-10 16-42 16T8 80z" fill="#b8782f"/><path d="M12 82q18-9 38-2t38 0M18 90q16-8 32-3t32-2" stroke="#6a3b12" stroke-width="3" fill="none"/><path d="M50 6c19 0 31 30 31 48 0 19-14 30-31 30S19 73 19 54C19 36 31 6 50 6z" fill="url(#e)" stroke="#2a130c" stroke-width="3"/><path d="M52 24l15 14-4 22-13 12-13-10 1-24z" fill="url(#g)" stroke="#5a2f14" stroke-width="3" stroke-linejoin="round"/><path d="M52 24l-2 48M38 38l25 22M67 38l-30 24" stroke="#e6fffa" stroke-width="1.500" opacity=".7"/><path d="M31 34c2-9 7-16 13-20" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".85"/></svg>`)}">`;

const STAND_IN: Record<PrizeArt, () => string> = {
  coins: coinIcon, coins2: coinIcon, gems: gemIcon, double: boostIcon, boost: boostIcon, power: hammerIcon, fortune: cloverIcon, buddy: buddyIcon,
  chest: chestIcon, chests: chestIcon, key: keyIcon, skillrow: skillsIcon, point: skillsIcon, hammer: hammerIcon, skin: hammerIcon, egg: () => EGG,
  bench: workshopIcon, title: trophyIcon, fever: () => goldRockIcon(),
};

/** A prize: its own picture if the game has one (`own`), else the road's picture of its kind, else the icon. */
export function prizePicture(kind: PrizeArt, cls: string, own?: string): HTMLElement {
  if (own && hasSprite(own)) return spriteImg(own, cls, STAND_IN[kind]());
  return spriteImg(`land/road_${kind}`, cls, STAND_IN[kind]() || geodeIcon());
}
