/**
 * The middle weight: a second and a half over the bench, one word, nothing to press; any touch sends it away. It ends
 * above the timing bar, so CRACK still strikes with the needle in view. Where the bar cannot be left in view (the cloth
 * over the bench, a very low stage) a strike would be blind: there the touch only sends the moment away.
 */
import './moment.css';
import { CRYSTALS, ERAS, getCrystal, getHammer, getTier } from '../../data/catalog';
import { ARTISAN_MAX, HAMMER_LOOK_LEVELS, HAMMER_MASTERY_AT, SHELF_BONUS } from '../../game/balance';
import { hasSprite } from '../../render/sprites';
import { formatNum, RARITY_COLOR } from '../../shared/theme';
import type { UiSound } from '../../shared/types';
import { spriteHtml } from '../art';
import type { Reveal } from '../celebrate';
import { animate, el, reducedMotion, type UiContext } from '../dom';
import { checkIcon, crystalsIcon, hammerIcon, masteryStarIcon, starIcon, trophyIcon } from '../icons';
import { rankAt, rankSprite } from '../sheetRoad';
import { levelWeight } from './level';

/** The part of the screen a moment may use, and where the bench is in it, in the shell's pixels. */
export interface MomentBox { x: number; y: number; w: number; h: number; rock: { x: number; y: number; r: number }; benchY: number; foot: number; /** Top of the timing bar; null when a menu covers it. */ bar: number | null }

export interface Moment {
  cls: string;
  /** What kind of thing: small, over the word. */
  kicker: string;
  word: string;
  html: string;
  ms: number;
  hue: string;
  sounds: ReadonlyArray<readonly [ms: number, sound: UiSound]>;
}

/** Bits of light thrown out when the thing lands; pure CSS, so they cost nothing to make. */
const SPARKS = `<span class="mo-sparks">${'<i></i>'.repeat(10)}</span>`;
const PLANK = '<i class="mo-plank"></i>';

const pips = (have: number, need: number, icon: (off: boolean) => string): string =>
  `<ol class="mo-pips">${Array.from({ length: need }, (_, i) => `<li class="${i < have - 1 ? 'is-had' : i === have - 1 ? 'is-new' : ''}">${icon(i >= have)}</li>`).join('')}</ol>`;

/** Two branches of laurel, drawn: they close round the badge from below. */
const LAUREL = ((): string => {
  const leaves = Array.from({ length: 7 }, (_, i) => {
    const a = (112 + i * 20) * (Math.PI / 180);
    const x = 100 + Math.cos(a) * 80;
    const y = 100 + Math.sin(a) * 80;
    const turn = 112 + i * 20 + 90;
    const leaf = (side: number): string =>
      `<path d="M0 0C6 -9 20 -10 29 0C20 6 7 6 0 0Z" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(turn + side * 34).toFixed(0)}) scale(${(0.98 - i * 0.04).toFixed(2)})"/>`;
    return leaf(1) + leaf(-1);
  }).join('');
  return `<svg class="mo-laurel" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="mo-leaf" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#FFF6C8"/><stop offset=".45" stop-color="#FFC53F"/><stop offset="1" stop-color="#B9700F"/></linearGradient></defs>`
    + ['is-left', 'is-right'].map((side) => `<g class="${side}"><g${side === 'is-right' ? ' transform="translate(200 0) scale(-1 1)"' : ''} fill="url(#mo-leaf)" stroke="#2A130C" stroke-width="2.6" stroke-linejoin="round"><path d="M92 181A82 82 0 0 1 38 46" fill="none" stroke="#2A130C" stroke-width="8" stroke-linecap="round"/><path d="M92 181A82 82 0 0 1 38 46" fill="none" stroke="#D98E1E" stroke-width="4" stroke-linecap="round"/>${leaves}</g></g>`).join('') + '</svg>';
})();

/** The name of a title is cut in letter by letter; each word stays whole. */
const engraved = (text: string): string => {
  let n = 0;
  return text.split(' ').map((word) => `<span class="mo-cut">${[...word].map((c) => `<i style="--i:${n++}">${c}</i>`).join('')}</span>`).join(' ');
};

const crystalRow = (tier: number): string => {
  const set = CRYSTALS.filter((c) => c.tier === tier).sort((a, b) => a.slot - b.slot);
  return `<div class="mo-row"><i class="mo-lamp"></i>${spriteHtml('workshop/lamp-3', 'mo-shade')}<ol>${set.map((c, i) =>
    `<li style="--rar:${RARITY_COLOR[c.rarity]};--i:${i}">${spriteHtml(`crystal/${c.id}`, 'mo-gem', crystalsIcon())}</li>`).join('')}</ol>${PLANK}</div>`;
};

/** What a reveal looks like as a moment; null when it has a scene of its own. */
export function momentFor(r: Reveal, ui: UiContext): Moment | null {
  switch (r.kind) {
    case 'level': {
      if (levelWeight(r.level) === 'big') return null;
      const rank = rankAt(r.level);
      return {
        cls: 'is-title', kicker: `Level ${r.level}, new title`, word: rank.name, hue: rank.hue, ms: 1600,
        html: `<div class="mo-badge">${LAUREL}${spriteHtml(rankSprite(r.level), 'mo-art', trophyIcon())}${SPARKS}</div>`,
        sounds: [[250, 'press'], [520, 'countUp']],
      };
    }
    case 'era': {
      const era = ERAS[r.era]!;
      return { cls: 'is-bench', kicker: 'New bench', word: era.name, hue: '#E9C46A', ms: 1700, html: '', sounds: [[180, 'press'], [620, 'pageTurn']] };
    }
    case 'chapter': {
      if (r.at === 5) return null;
      const cup = `titan/trophy-${r.place}`;
      return {
        cls: 'is-trophy', kicker: getTier(r.place).place, word: 'Trophy won', hue: '#FFC53F', ms: 1600,
        html: `<div class="mo-shelf">${spriteHtml(hasSprite(cup) ? cup : `map/${r.place}`, 'mo-art', trophyIcon())}${SPARKS}${PLANK}</div>${pips(3, 5, (off) => (off ? '<b></b>' : checkIcon()))}`,
        sounds: [[330, 'press']],
      };
    }
    case 'place-star':
      return {
        cls: 'is-star', kicker: getTier(r.place).place, word: r.stars >= 5 ? 'All five stars' : `Star ${r.stars}`, hue: '#FFC53F', ms: 1500,
        html: `<div class="mo-shelf">${spriteHtml(`map/${r.place}`, 'mo-art', trophyIcon())}</div>${pips(r.stars, 5, (off) => starIcon('', off))}`,
        sounds: [[480, 'starLand']],
      };
    case 'hammer-mastery': {
      const look = [...HAMMER_LOOK_LEVELS].reverse().find((l) => ui.engine.state().hammerLevel >= l.level) ?? HAMMER_LOOK_LEVELS[0]!;
      const own = r.id === 'standard' ? null : getHammer(r.id);
      return {
        cls: 'is-notches', kicker: own?.name ?? 'Trusty Hammer', word: r.level >= HAMMER_MASTERY_AT.length ? 'Mastered' : `Notch ${r.level}`, hue: own?.accent ?? '#FFC53F', ms: 1500,
        html: `<div class="mo-shelf">${spriteHtml(`hammer/${own?.id ?? look.visual}`, 'mo-art', hammerIcon())}${SPARKS}</div>${pips(r.level, HAMMER_MASTERY_AT.length, () => '<b></b>')}`,
        sounds: [[480, 'starLand']],
      };
    }
    case 'mastery-star':
      return {
        cls: 'is-master', kicker: 'Master level', word: formatNum(ARTISAN_MAX + r.stars), hue: '#FFD27A', ms: 1400,
        html: `<div class="mo-shelf"><span class="mo-art">${masteryStarIcon()}</span>${SPARKS}</div>`, sounds: [[330, 'starLand']],
      };
    case 'crystal-star': {
      const c = getCrystal(r.id);
      return {
        cls: 'is-framed', kicker: c.name, word: `${['Bronze', 'Silver', 'Gold'][Math.min(2, r.stars - 1)]} frame`, hue: RARITY_COLOR[c.rarity], ms: 1200,
        html: `<div class="mo-shelf">${spriteHtml(`crystal/${c.id}`, 'mo-art', crystalsIcon())}${SPARKS}${PLANK}</div>`, sounds: [[330, 'starLand']],
      };
    }
    case 'shelf-complete':
    case 'shelf-claim':
      return {
        cls: 'is-row', kicker: getTier(r.tier).place, word: r.kind === 'shelf-claim' ? `+${Math.round(SHELF_BONUS * 100)}% coins` : 'Row complete', hue: '#FFC53F', ms: 1600,
        html: crystalRow(r.tier), sounds: r.kind === 'shelf-claim' ? [] : [[620, 'learn']],
      };
    default:
      return null;
  }
}

/** A sheet of crimson velvet over rock and bench, cut to this stage. */
function cloth(b: MomentBox, zoom: number): string {
  const at = (x: number, y: number): [number, number] => [b.rock.x + (x - b.rock.x) * zoom - b.x, b.foot + (y - b.foot) * zoom - b.y];
  const [cx, top] = at(b.rock.x, b.rock.y - b.rock.r * 1.06);
  const [, table] = at(0, b.benchY - b.rock.r * 0.3);
  const [, hem] = at(0, b.foot - 3);
  const r = b.rock.r * zoom;
  const [l, w, h] = [-24, b.w + 24, b.h];
  const edge = `M${l} ${table}C${cx - r * 1.7} ${table} ${cx - r * 1.35} ${table - r * 0.1} ${cx - r * 1.02} ${top + r * 0.62}C${cx - r * 0.8} ${top + r * 0.1} ${cx - r * 0.45} ${top} ${cx} ${top}C${cx + r * 0.45} ${top} ${cx + r * 0.8} ${top + r * 0.1} ${cx + r * 1.02} ${top + r * 0.62}C${cx + r * 1.35} ${table - r * 0.1} ${cx + r * 1.7} ${table} ${w} ${table}`;
  const n = Math.max(7, Math.round(b.w / 46));
  const step = (w - l) / n;
  let wave = '';
  for (let i = n; i > 0; i--) wave += `Q${l + (i - 0.5) * step} ${hem + 9} ${l + (i - 1) * step} ${hem}`;
  const body = `${edge}L${w} ${hem}${wave}Z`;
  // folds run down from the rock and spread over the table
  const folds = Array.from({ length: n * 2 }, (_, i) => {
    const foot = l + (i + 0.5) * (step / 2);
    const head = cx + (foot - cx) * 0.5;
    const y = Math.abs(head - cx) < r ? top + r * 0.12 + ((head - cx) / r) ** 2 * r * 0.55 : table;
    const wide = step * (i % 2 ? 0.17 : 0.12);
    return `<path d="M${head} ${y}C${head} ${table} ${foot - wide} ${table} ${foot - wide} ${hem + 5}L${foot + wide} ${hem + 5}C${foot + wide * 0.4} ${table} ${head + 3} ${table} ${head} ${y}Z" fill="${i % 2 ? '#4A0914' : '#FF7A80'}" opacity="${i % 2 ? 0.5 : 0.3}"/>`;
  }).join('');
  return `<svg class="mo-cloth" width="${b.w + 48}" height="${h}" viewBox="-24 0 ${b.w + 48} ${h}" aria-hidden="true"><defs>
<linearGradient id="mo-velvet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E0455A"/><stop offset=".45" stop-color="#B01E36"/><stop offset="1" stop-color="#6E0D1D"/></linearGradient>
<radialGradient id="mo-sheen" cx=".36" cy=".2" r=".55"><stop offset="0" stop-color="#FFC0B4" stop-opacity=".6"/><stop offset="1" stop-color="#FF8A80" stop-opacity="0"/></radialGradient>
<clipPath id="mo-shape"><path d="${body}"/></clipPath></defs>
<path d="${body}" fill="url(#mo-velvet)" stroke="#2A130C" stroke-width="4" stroke-linejoin="round"/>
<g clip-path="url(#mo-shape)">${folds}<ellipse cx="${cx}" cy="${top + r * 0.7}" rx="${r * 1.05}" ry="${r * 0.9}" fill="url(#mo-sheen)"/>
<path d="M${w} ${hem - 9}${wave.replace(/ (-?[\d.]+)(?=Q|$)/g, (_m, y: string) => ` ${Number(y) - 9}`)}" fill="none" stroke="#2A130C" stroke-width="13"/>
<path d="M${w} ${hem - 9}${wave.replace(/ (-?[\d.]+)(?=Q|$)/g, (_m, y: string) => ` ${Number(y) - 9}`)}" fill="none" stroke="#FFC53F" stroke-width="8"/>
<path d="M${w} ${hem - 11}${wave.replace(/ (-?[\d.]+)(?=Q|$)/g, (_m, y: string) => ` ${Number(y) - 11}`)}" fill="none" stroke="#FFF0B4" stroke-width="2"/></g></svg>`;
}

/** How near the bench comes while its cloth is pulled away. */
const ZOOM = 1.4;
const IGNORE = 200;
const LEAVE = 180;
/** The jewel of the needle stands this far out of the bar. */
const JEWEL = 16;
/** With less than this above the bar the words and the picture would not fit. */
const LEAST = 132;

/** Would this press swing the hammer? (dock.ts, main.ts) */
function strikes(e: Event): boolean {
  const on = e.target instanceof Element ? e.target : null;
  if (on?.closest('[data-testid="crack-btn"]')) return !(e instanceof KeyboardEvent) || e.code === 'Space' || e.code === 'Enter';
  if (e instanceof KeyboardEvent) return (e.code === 'Space' || e.code === 'Enter') && !on?.closest('button, input, [role="dialog"]');
  return on?.id === 'stage-canvas';
}

export interface Playing {
  readonly node: HTMLElement;
  /** Fades it out; called by itself when its time is up. */
  close(now?: boolean): void;
}

/** `covered`: the cloth lies over the bench, so what is under it may change. */
export function playMoment(host: HTMLElement, ui: UiContext, m: Moment, box: MomentBox, done: () => void, covered: () => void): Playing {
  const calm = reducedMotion();
  const bench = m.cls === 'is-bench';
  const above = box.bar === null ? 0 : box.bar - box.y - JEWEL;
  const inView = !bench && above >= LEAST;
  /** The needle cannot be seen, so nothing may be struck. (With reduced motion the bench changes in plain sight.) */
  const blind = box.bar !== null && !inView && !(bench && calm);
  const node = el('div', `mo ${m.cls}${inView ? ' is-above' : ''}`, '', 'moment');
  node.setAttribute('role', 'status');
  node.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${inView ? above : box.h}px;--hue:${m.hue}`;
  node.innerHTML = `${bench ? (calm ? '' : cloth(box, ZOOM)) : '<i class="mo-dim"></i>'}<div class="mo-col">${m.html ? `<div class="mo-pic">${m.html}</div>` : ''}<div class="mo-words"><p class="mo-kick"></p><h2 class="mo-word${m.word.length > 14 ? ' is-long' : ''}" aria-label="${m.word}">${m.cls === 'is-title' && !calm ? engraved(m.word) : m.word}</h2></div></div>`;
  node.querySelector('.mo-kick')!.textContent = m.kicker;
  // a picture that cannot be loaded leaves its place empty, never the browser's torn page
  node.addEventListener('error', (e) => {
    if (e.target instanceof HTMLImageElement) e.target.style.visibility = 'hidden';
  }, true);
  host.append(node);

  const timers: number[] = [];
  const at = (ms: number, fn: () => void): void => {
    timers.push(window.setTimeout(fn, ms));
  };
  for (const [ms, name] of m.sounds) at(ms, () => ui.sound.ui(name));

  let near: Animation | null = null;
  if (bench) {
    const canvas = document.getElementById('stage-canvas');
    if (canvas && !calm) {
      canvas.style.transformOrigin = `${box.rock.x}px ${box.foot}px`;
      near = animate(canvas, [
        { transform: 'scale(1)', easing: 'cubic-bezier(.3,0,.2,1)' }, { transform: `scale(${ZOOM})`, offset: 0.16 },
        { transform: `scale(${ZOOM})`, offset: 0.88, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: 'scale(1)' },
      ], { duration: m.ms + LEAVE });
    }
    at(calm ? 0 : 260, covered);
  }

  let over = false;
  const close = (now = false): void => {
    if (over) return;
    over = true;
    covered();
    timers.forEach((t) => window.clearTimeout(t));
    // the second of two quick taps would still come before the needle is in view
    window.setTimeout(() => {
      window.removeEventListener('pointerdown', touched, true);
      window.removeEventListener('keydown', touched, true);
    }, now ? 0 : LEAVE);
    if (performance.now() - from < m.ms - 60) near?.cancel(); // sent away early: the bench is simply back
    node.classList.add('leaving');
    if (now) node.remove();
    else window.setTimeout(() => node.remove(), LEAVE);
    done();
  };
  const from = performance.now();
  const touched = (e: Event): void => {
    const blow = strikes(e);
    if (blow && blind) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (performance.now() - from > IGNORE || (blow && !blind)) close();
  };
  window.addEventListener('pointerdown', touched, true);
  window.addEventListener('keydown', touched, true);
  at(m.ms, close);
  return { node, close };
}
