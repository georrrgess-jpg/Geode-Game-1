/**
 * What stands in for a picture that cannot be had. The pages show their pictures as <img>, and one whose file
 * never comes would leave the browser's torn page on a button. Here every such picture is caught in one place,
 * gets a small drawing of what it is about, and is asked for again a while later: once the file does come, the
 * render takes its place. With the files there none of this runs.
 */
import { getCrystal } from '../data/catalog';
import { LINE } from '../shared/theme';
import { drawHammerPreview, isHammer } from './hammerRenderer';
import { drawWith, spriteUrl } from './sprites';

const pictures = new Map<string, string>();
const svg = (body: string, stretch = false): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="96" height="96"${stretch ? ' preserveAspectRatio="none"' : ''}>${body}</svg>`)}`;
/** For scenery: whatever lies behind it is enough. */
const NOTHING = svg('');

const inked = (body: string, width = 2.5): string => `<g stroke="${LINE}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;
const eyes = (y: number, c = '#FFE27A'): string => `<path d="M14 ${y}l7 3M34 ${y}l-7 3" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;

/** Ground and light of the nine places, in their order. */
const LANDS = [
  ['#5FA84A', '#A6DE6E'], ['#4B5A68', '#93A6B4'], ['#C9782E', '#F6BE62'], ['#6B3FA8', '#B98CF0'], ['#4A9CCB', '#CDEEFF'],
  ['#8E2F1C', '#FF8A3A'], ['#6A5A3A', '#FFD968'], ['#3A3F8C', '#8FA2FF'], ['#2E8C93', '#8FF0DC'],
] as const;
const landOf = (n: number): readonly [string, string] => LANDS[(n - 1 + LANDS.length) % LANDS.length]!;
/** Soil, stone and hard rock of the four depths of the dig, and the pit they leave. */
const DEPTHS: Record<string, readonly [string, string, string, string]> = {
  soil: ['#A86234', '#A08366', '#6E5250', '#2A1710'], crystal: ['#3F8A80', '#6E9DAE', '#3C5A7C', '#0E2A30'],
  magma: ['#94402A', '#8A625A', '#4C343A', '#2A0E0A'], abyss: ['#5059AC', '#8580B4', '#3A3070', '#120F2E'],
};
const EGGS: Record<string, readonly [string, string]> = {
  common: ['#B9AFA3', '#F1EADF'], rare: ['#3F9DFF', '#BDE3FF'], epic: ['#B05CF5', '#EBCBFF'], legendary: ['#FFB62E', '#FFF0B4'], celestial: ['#7FE6FF', '#FFFFFF'],
};

const medal = (n: number): string => {
  const [dark, lite] = n <= 3 ? ['#A5562A', '#E9A06A'] : n <= 6 ? ['#8796AC', '#E4EDF8'] : n <= 9 ? ['#C98A12', '#FFD968'] : ['#0E8E84', '#8FF0DC'];
  return svg(inked(`<path d="M14 26l-5 18 8-3 6 5 3-16zM34 26l5 18-8-3-6 5-3-16z" fill="#C23A2E"/><circle cx="24" cy="20" r="16" fill="${dark}"/>`)
    + `<circle cx="24" cy="20" r="11.500" fill="${lite}"/><path d="M24 11l2.700 5.900 6.400.8-4.700 4.400 1.200 6.300-5.600-3.100-5.600 3.100 1.200-6.300-4.700-4.400 6.400-.8z" fill="${dark}"/>`);
};
const land = (n: number): string => {
  const [dark, lite] = landOf(n);
  return svg(inked(`<path d="M5 28c4 10 12 16 19 16s15-6 19-16z" fill="#7A4A2A"/><path d="M9 28L20 9l7 10 4-5 9 14z" fill="${dark}"/><ellipse cx="24" cy="28" rx="20" ry="6" fill="${lite}"/>`));
};
const titan = (n: number, board: boolean): string => {
  const [dark, lite] = landOf(n);
  return svg((board ? inked('<path d="M4 6h40v28L24 46 4 34z" fill="#9C5A2A"/>') : '')
    + inked(`<path d="M10 20l6-10h16l6 10-2 14-7 6H19l-7-6z" fill="${dark}"/><path d="M12 18l5-7h14l5 7-12-3z" fill="${lite}"/>`) + eyes(22) + `<path d="M18 33h12" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/>`);
};
const face = (c: string): string => svg(inked(`<circle cx="24" cy="26" r="17" fill="${c}"/>`)
  + `<g fill="#fff"><circle cx="18" cy="23" r="5"/><circle cx="31" cy="23" r="5"/></g><g fill="${LINE}"><circle cx="19" cy="24" r="2.500"/><circle cx="32" cy="24" r="2.500"/></g>`
  + `<path d="M20 33c3 3 7 3 10 0" fill="none" stroke="${LINE}" stroke-width="2.500" stroke-linecap="round"/>`);
const gem = (c: string): string => svg(inked(`<path d="M10 42l-5-14 6-7 6 6 1 15zM38 42l5-12-5-7-7 6-1 13z" fill="${c}"/><path d="M15 43l-1-26L24 4l10 13-1 26z" fill="${c}"/>`)
  + '<path d="M24 6v36l-8-1-1-23z" fill="#fff" opacity=".38"/><path d="M8 27l3-3 3 4v12z" fill="#fff" opacity=".3"/>');

/** One symbol, one picture: what the icon set has, the mine borrows. */
const BORROWED: Record<string, string> = {
  'peek-coins': 'icon/coin', 'peek-gem': 'icon/gem', 'peek-chest': 'chest/closed', 'peek-swings': 'icon/lantern', 'relic-hammer': 'icon/power',
  'relic-flame': 'icon/fever', 'relic-coin': 'icon/coin', 'relic-gem': 'icon/gem', 'relic-star': 'icon/star', 'relic-clover': 'icon/fortune',
  'relic-cog': 'icon/settings', 'relic-bolt': 'icon/boost', 'relic-eye': 'icon/skill-keen', 'relic-heart': 'icon/skill-fever', 'relic-crown': 'icon/trophy',
};
const TOOLS: Record<string, string> = {
  pick: '<path d="M22 14l6 5-15 26-7-4z" fill="#9C5A2A"/><path d="M6 15C16 3 34 3 43 18l-4 3C31 11 19 9 8 19z" fill="#B9C6D6"/>',
  ore: '<path d="M6 32l7-17 14-7 13 10 3 15-12 9H15z" fill="#7B6A78"/><path d="M17 20l6-4 5 6-5 6-6-2zM30 26l6-2 2 6-5 4-4-3z" fill="#FF9A3C"/>',
  satchel: '<path d="M14 18V9h20v9" fill="none"/><path d="M6 17h36l-3 26H9z" fill="#B4703A"/><path d="M6 17h36l-2 12H8z" fill="#D8924A"/><path d="M20 26h8v8h-8z" fill="#FFC53F"/>',
  stairs: '<path d="M5 43V11h9v8h9v8h9v8h11v8z" fill="#B9A08A"/>',
  'peek-tnt': '<path d="M8 18h10v24H8zM19 18h10v24H19zM30 18h10v24H30z" fill="#E5324A"/><path d="M7 26h34v7H7z" fill="#FFF0D2"/><path d="M24 18c0-8 8-4 9-12" fill="none"/>',
  'relic-hourglass': '<path d="M12 5h24v5L27 24l9 14v5H12v-5l9-14-9-14z" fill="#FFE9B8"/><path d="M17 38l7-9 7 9z" fill="#F5A623"/>',
  'relic-drop': '<path d="M24 4c10 13 14 19 14 26a14 14 0 0 1-28 0c0-7 4-13 14-26z" fill="#F5A623"/>',
  'relic-feather': '<path d="M41 6C22 8 11 20 13 34l-6 9 11-7c14 0 22-12 23-30z" fill="#8FE0F0"/><path d="M34 14L13 36" fill="none"/>',
  'relic-bomb': '<circle cx="21" cy="29" r="15" fill="#4A4458"/><path d="M30 17l6-8 6 2" fill="none"/><circle cx="42" cy="10" r="3" fill="#FFC53F"/>',
  'relic-skull': '<path d="M8 23a16 16 0 0 1 32 0c0 6-3 9-6 11v8H14v-8c-3-2-6-5-6-11z" fill="#F1EADF"/><circle cx="18" cy="24" r="4" fill="#2A130C"/><circle cx="30" cy="24" r="4" fill="#2A130C"/>',
  'relic-magnet': '<path d="M7 8h11v17a6 6 0 0 0 12 0V8h11v17a17 17 0 0 1-34 0z" fill="#E5324A"/><path d="M7 8h11v8H7zM30 8h11v8H30z" fill="#E4EDF8"/>',
  'relic-rope': '<circle cx="24" cy="24" r="19" fill="#D8A860"/><circle cx="24" cy="24" r="12.500" fill="#B4803A"/><circle cx="24" cy="24" r="6" fill="#5C2F17"/>',
  'relic-scales': '<path d="M22 7h4v32h9v4H13v-4h9z" fill="#FFC53F"/><path d="M7 13h34" fill="none"/><path d="M3 27l6-13 6 13zM33 27l6-13 6 13z" fill="#FFE9B8"/>',
};

function mine(part: string): string {
  if (BORROWED[part]) return spriteUrl(BORROWED[part]) ?? NOTHING;
  if (TOOLS[part]) return svg(inked(TOOLS[part]));
  const pit = /^tile-pit-(\w+)$/.exec(part);
  if (pit) return svg(`<path d="M0 0h48v48H0z" fill="${DEPTHS[pit[1]!]?.[3] ?? '#2A1710'}"/>`, true);
  const tile = /^tile-(\w+)-(\d)-(\d)$/.exec(part);
  if (tile) {
    const c = DEPTHS[tile[1]!]?.[Number(tile[2])] ?? '#A86234';
    const marks = [
      '<circle cx="13" cy="15" r="2.500"/><circle cx="33" cy="30" r="3"/><circle cx="18" cy="36" r="2"/>', '<path d="M2 26h20V8M22 26v20M22 18h24" fill="none" stroke-width="2.500"/>',
      '<path d="M2 30l14-12 12 10 18-14M16 18V3M28 28l4 17" fill="none" stroke-width="3"/>',
    ][Number(tile[2])]!;
    return svg(`<rect x="1.500" y="1.500" width="45" height="45" rx="6" fill="${c}" stroke="${LINE}" stroke-width="2.500"/><path d="M6 6h36" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".3"/>`
      + `<g fill="${LINE}" stroke="${LINE}" opacity=".32"${tile[3] === '1' ? ' transform="matrix(-1 0 0 1 48 0)"' : ''}>${marks}</g>`, true);
  }
  if (part.startsWith('crack-')) return svg(`<path d="M24 4l-4 12 7 7-5 9 4 12M27 23l12-4M22 32l-13 3${part.endsWith('2') ? 'M20 16L8 11M27 23l12 14' : ''}" fill="none" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/>`, true);
  if (part.startsWith('chunk-')) return svg(inked('<path d="M8 30l6-15 15-5 12 12-4 15-17 3z" fill="#A08366"/>'));
  const boss = /^boss-(\w+)/.exec(part);
  if (boss) {
    const c = DEPTHS[boss[1]!] ?? DEPTHS.soil!;
    return svg(inked(`<path d="M5 43C3 20 11 7 24 7s21 13 19 36l-6-4-6 4-7-4-7 4-6-4z" fill="${c[1]}"/>`)
      + (/-(down|shut|blink)$/.test(part) ? `<path d="M13 25h8M27 25h8" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/>` : eyes(22)) + `<path d="M17 33h14" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/>`);
  }
  return NOTHING;
}

/** The hammer as the bench draws it, painted once. */
function hammer(visual: string): string | undefined {
  if (!isHammer(visual)) return undefined;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  drawHammerPreview(ctx, visual, 80, 80, 156, 0);
  return c.toDataURL();
}

function make(name: string): string | undefined {
  const at = name.indexOf('/');
  const group = name.slice(0, at);
  const part = name.slice(at + 1);
  const n = Number(/\d+/.exec(part)?.[0] ?? 0);
  switch (group) {
    case 'rank': return medal(n);
    case 'map': return n ? land(n) : undefined;
    case 'titan': return /^(head|trophy)-/.test(part) ? titan(n, part.startsWith('trophy')) : undefined;
    case 'buddy': return /-idle$|_still$/.test(part) ? face('#FFDD66') : undefined;
    case 'nest': {
      const egg = EGGS[/^egg_(\w+)$/.exec(part)?.[1] ?? ''];
      return egg && svg(inked(`<path d="M24 4c10 0 16 14 16 24S33 45 24 45 8 38 8 28 14 4 24 4z" fill="${egg[0]}"/>`) + `<ellipse cx="18" cy="18" rx="4" ry="7" fill="${egg[1]}" transform="rotate(20 18 18)"/>`);
    }
    case 'crystal': return part.startsWith('cabinet_') ? undefined : gem(getCrystal(part.replace('hero/', '')).color);
    case 'hammer': return hammer(part);
    case 'dig': return mine(part);
    case 'vault': return part === 'icon'
      ? svg(inked('<circle cx="24" cy="24" r="20" fill="#C98A12"/><circle cx="24" cy="24" r="14" fill="#FFC53F"/><path d="M24 12v24M12 24h24" fill="none"/><circle cx="24" cy="24" r="6" fill="#0E8E84"/>')) : undefined;
    default: return undefined;
  }
}

/** A drawing for this picture, or undefined where the page does better without. */
export function standIn(name: string): string | undefined {
  let url = pictures.get(name);
  if (url === undefined) pictures.set(name, (url = make(name) ?? ''));
  return url || undefined;
}

type Shown = HTMLImageElement | SVGImageElement;
const urlOf = (node: Shown): string => node.getAttribute(node instanceof HTMLImageElement ? 'src' : 'href') ?? '';
const put = (node: Shown, url: string): void => node.setAttribute(node instanceof HTMLImageElement ? 'src' : 'href', url);

const AGAIN_MS = [5_000, 25_000];
const asked = new Map<string, Promise<string | null>>();

/** Asks for a file that failed a few more times. */
function again(url: string): Promise<string | null> {
  let job = asked.get(url);
  if (!job) {
    job = new Promise((done) => {
      let tries = 0;
      const next = (): void => {
        const wait = AGAIN_MS[tries++];
        if (wait === undefined) {
          asked.delete(url);
          return done(null);
        }
        setTimeout(() => {
          const img = new Image();
          const from = `${url}?again=${tries}`;
          img.onload = () => done(from);
          img.onerror = next;
          img.src = from;
        }, wait);
      };
      next();
    });
    asked.set(url, job);
  }
  return job;
}

/** A picture that failed before it was put on the page told nobody: from the first failure on, new parts are looked over. */
let watching = false;
function watch(): void {
  if (watching) return;
  watching = true;
  const look = (root: ParentNode): void => {
    for (const img of root.querySelectorAll('img')) if (img.complete && img.naturalWidth === 0) draw(img);
  };
  look(document);
  if (typeof MutationObserver !== 'function') return;
  new MutationObserver((changes) => {
    for (const { addedNodes } of changes) {
      for (const node of addedNodes) if (node instanceof Element && node.isConnected) look(node.parentNode ?? document);
    }
  }).observe(document.body, { childList: true, subtree: true });
}

function draw(node: Shown): void {
  const url = urlOf(node);
  const name = /(?:^|\/)art\/(.+)\.webp$/.exec(url)?.[1];
  if (!name) return;
  // the page's own answer to a missing picture comes first
  setTimeout(() => {
    if (!node.isConnected || urlOf(node) !== url) return;
    const drawing = standIn(name);
    put(node, drawing ?? NOTHING);
    if (drawing) node.style.visibility = '';
    void again(url).then((late) => {
      if (!late || urlOf(node) !== (drawing ?? NOTHING)) return;
      put(node, late);
      node.style.visibility = '';
    });
  }, 0);
}

if (typeof document !== 'undefined') {
  document.addEventListener('error', (ev) => {
    const node = ev.target;
    if (!(node instanceof HTMLImageElement || node instanceof SVGImageElement)) return;
    draw(node);
    if (urlOf(node).includes('art/')) watch();
  }, true);
  drawWith(standIn);
}
