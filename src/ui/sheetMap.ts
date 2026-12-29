/**
 * The Journey, tab Places: nine islands on a winding path up one mountain, the Great Geode at its top. A tap looks at
 * a place, and the card at the foot says the one thing that matters there and holds the one button. Styles: map.css.
 */
import { getCrystal, getTier, TIERS } from '../data/catalog';
import { TRAITS, type TraitDef } from '../data/traits';
import { masteryProgress, PRESTIGE_TIER, SHARD_BONUS } from '../game/balance';
import { CHAPTER_PRIZES, tickText } from '../game/chapters';
import { hasSprite, loadPack, spriteUrl } from '../render/sprites';
import { drawGeodePreview } from '../render/geodeRenderer';
import { formatNum } from '../shared/theme';
import { openTitan, openTitans, titanCalls, titanFace, titansMet, titanSign } from '../titan/uiEntry';
import type { TitanEntry } from '../titan/types';
import { glow, placeEggIcon, spriteHtml, spriteImg, standIcon } from './art';
import { rockPays } from './text';
import { animate, button, el, reducedMotion, setClass } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import {
  checkIcon, coinIcon, crossIcon, crystalsIcon, lockIcon, mapIcon, shardIcon, starIcon, toIcon, traitIcon, trophyIcon,
} from './icons';
import type { JourneyView } from './journey';
import { fetchClouds } from './clouds';
import { LANDS, paintLand } from './journeyArt';
import { bar, button as act, stateLine } from './kit';
import { preparePrestige } from './scenes/prestige';
import './map.css';

/** The Lagoon has no Titan of its own: the last one stands for them all there. */
const LAST_TITAN = 8;
const ALL_TRAITS = Object.values(TRAITS);
const traitsAt = (tier: number): TraitDef[] => ALL_TRAITS.filter((t) => tier >= t.place);

/** The one new thing a place brings, for its card and as a dark shape in the mist before. */
const NEW_HERE: Readonly<Record<number, { icon: () => string; text: string }>> = {
  1: { icon: () => traitIcon('studded'), text: 'Rocks studded with gems' },
  2: { icon: () => titanFace(2, true), text: 'Titans, and the Vault' },
  3: { icon: () => traitIcon('volatile'), text: 'Volatile rocks and the cart mole' },
  4: { icon: () => traitIcon('armored'), text: 'Armored rocks' },
  5: { icon: () => traitIcon('twin'), text: 'Twin and charged rocks' },
  6: { icon: shardIcon, text: 'Starlight Prestige' },
  7: { icon: lockIcon, text: 'Sealed rocks: strike early' },
  8: { icon: starIcon, text: 'Star showers' },
  9: { icon: crystalsIcon, text: 'Tidal rocks' },
};

/** The pin that stands on the current place. */
const PIN = `<span class="jp-pin" aria-hidden="true"><svg viewBox="0 0 48 66"><defs><linearGradient id="jp-pin-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a86"/><stop offset=".55" stop-color="#ee3b46"/><stop offset="1" stop-color="#a8122c"/></linearGradient></defs><path d="M24 63C20 51 4 41 4 23.500a20 20 0 1 1 40 0C44 41 28 51 24 63z" fill="url(#jp-pin-fill)" stroke="#2b1a14" stroke-width="3.500" stroke-linejoin="round"/><circle cx="24" cy="23.500" r="9.500" fill="#fff6dc" stroke="#2b1a14" stroke-width="3"/><path d="M10.500 19c1.500-5.500 5.500-9 10.500-10" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.500" stroke-linecap="round"/></svg></span>`;

// ---------------------------------------------------------------- where everything stands
/** From one island to the next, and the size of one. */
const STEP = 132;
const ISLE = 150;
/** The summit over the ninth island, and the ground under the first. */
const PEAK = 236;
const FOOT = 34;
const COUNT = TIERS.length;
export const PLACES_HEIGHT = PEAK + ISLE + (COUNT - 1) * STEP + FOOT;
const WIDE = 460;
const yOf = (tier: number): number => PLACES_HEIGHT - FOOT - ISLE / 2 - (tier - 1) * STEP;

/** Where the mountain begins, under the clouds of the summit. */
const CREST = 150;
/** How much wider the mountain gets on each side with every px down. */
const SLOPE = 130 / (PLACES_HEIGHT - CREST);
/** The edge of the mountain at a height; `side` -1 or 1. On a page 390 px wide. The rocks of its flank lie over it. */
const edge = (y: number, side: number): number => 195 + side * (118 + (y - CREST) * SLOPE);
interface Belt { from: number; to: number; outline: string; lip: string }
/** One belt of it: from its wavy upper lip down to a little behind the belt below. */
function belt(n: number): Belt {
  // (the top one starts behind the clouds of the summit)
  const from = n === COUNT ? CREST + 75 : yOf(n) - STEP / 2 - 6;
  const to = n === 1 ? PLACES_HEIGHT : yOf(n) + STEP / 2 + 10;
  const side = (from: number, to: number, s: number): string => {
    let d = '';
    for (const y of [from, to]) d += `L${edge(y, s).toFixed(0)} ${y.toFixed(0)}`;
    return d;
  };
  const wave = Array.from({ length: 6 }, (_, i) => `q${i % 2 ? '10 14 ' : '16 -14 '}${((edge(from, 1) - edge(from, -1)) / 6).toFixed(1)} 0`).join('');
  const lip = `M${edge(from, -1).toFixed(0)} ${from}${wave}`;
  return { from, to, lip, outline: `${lip}${side(from, to, 1)}${side(to, from, -1)}z` };
}
const BELTS = Array.from({ length: COUNT }, (_, i) => belt(i + 1));

/** The mountain without its pictures, drawn once: nine belts in the colours of the lands, narrower and narrower. */
function mountain(): string {
  const H = PLACES_HEIGHT;
  let belts = '';
  for (let n = 1; n <= COUNT; n++) {
    const { from: a, to: b, outline: d, lip } = BELTS[n - 1]!;
    const l = LANDS[n - 1]!;
    belts = `<path d="${d}" fill="${l.ground}" stroke="#59463f" stroke-width="4" stroke-linejoin="round"/><path d="${d}" fill="url(#f)"/><path d="${lip}" fill="none" stroke="${l.hi}" stroke-width="7" stroke-linecap="round" opacity=".85"/>` + belts;
    for (let i = 0; i < 7; i++) {
      const y = a + 24 + ((i * 37 + n * 13) % Math.max(30, b - a - 40));
      const x = edge(y, -1) + 18 + ((i * 83 + n * 41) % Math.max(20, edge(y, 1) - edge(y, -1) - 70));
      belts += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l9-7 20 0 10 7-7 9-24 1z" fill="${i % 2 ? l.hi : l.deep}" opacity=".5"/>`;
    }
  }
  return `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 ${H}" preserveAspectRatio="none"><defs><linearGradient id="f"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".62" stop-color="#1a0c1c" stop-opacity=".05"/><stop offset="1" stop-color="#1a0c1c" stop-opacity=".5"/></linearGradient></defs>${belts}</svg>`,
  )}")`;
}
let mountainUrl = '';

/** The rocks of both flanks of a belt (art/clouds.py cliff), in the light of its land, and the cloud on its upper edge. */
function flanks(b: Pick<Belt, 'from' | 'to'>, n: number): HTMLElement[] {
  const rims = [-1, 1].map((side) => {
    const rim = el('div', 'jp-rim');
    rim.style.cssText = `top:${b.from - 8}px;height:${b.to - b.from + 8}px;left:${edge(b.from - 8, side) + side * 21}px;transform:${side > 0 ? 'scaleX(-1) ' : ''}skewX(${-Math.atan(SLOPE)}rad);--land:${LANDS[n - 1]!.hi};background-position-y:${n * -115}px;-webkit-mask-position-y:${n * -115}px;mask-position-y:${n * -115}px`;
    return rim;
  });
  if (n === COUNT) return rims;
  const wide = edge(b.from, 1) - edge(b.from, -1) + 96;
  const cloud = el('div', `jp-cloud k${n % 2}`);
  cloud.style.cssText = `top:${b.from - 46}px;left:${195 - wide / 2}px;width:${wide}px${n % 4 > 1 ? ';scale:-1 1' : ''}`;
  return [...rims, cloud];
}

/** The summit until its render is here: snow, and a great shell half open with light in it. */
const PEAK_SVG = `<svg class="jp-peak-pic" viewBox="0 0 390 236" aria-hidden="true"><defs><linearGradient id="jp-snow" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#d5ecfa"/><stop offset="1" stop-color="#7fa3cf"/></linearGradient><linearGradient id="jp-shell" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8924a"/><stop offset=".5" stop-color="#8a4c20"/><stop offset="1" stop-color="#3f2010"/></linearGradient><radialGradient id="jp-heart" cx=".5" cy=".6"><stop offset="0" stop-color="#fffbe0"/><stop offset=".4" stop-color="#ffd23f"/><stop offset="1" stop-color="#f5761f"/></radialGradient><radialGradient id="jp-halo"><stop offset="0" stop-color="#fff3b0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient></defs>
<path d="M46 236l44-62 26 8 34-46 30 10 16-14 22 16 26-8 30 44 28-6 42 58z" fill="url(#jp-snow)"/><path d="M196 132l22 16 26-8 30 44 28-6 42 58H230l-14-48z" fill="#5f86b8" opacity=".45"/>
<circle cx="195" cy="92" r="104" fill="url(#jp-halo)"/>
<path d="M118 104c-4 44 32 72 77 72s81-28 77-72c-10-14-34 6-46-6s-22 8-34 2-24 8-36 0-28 8-38 4z" fill="url(#jp-shell)" stroke="#2a130c" stroke-width="4" stroke-linejoin="round"/>
<path d="M130 60c4-34 36-50 68-48 38 2 62 24 62 54-10 8-20-4-32 4s-20-4-32 2-22-6-34 2-24-6-32-14z" fill="url(#jp-shell)" stroke="#2a130c" stroke-width="4" stroke-linejoin="round" transform="rotate(-9 195 60)"/>
<path d="M128 108l14-26 12 16 12-34 14 28 14-44 16 42 14-28 10 36 12-16 14 26c-16 12-36 10-66 10s-50 2-66-10z" fill="url(#jp-heart)" stroke="#7a3608" stroke-width="3" stroke-linejoin="round"/><path d="M194 48l-8 62M166 64l2 46M224 64l-6 44M142 82l8 26" stroke="#fff" stroke-width="2.500" opacity=".7"/>
<path d="M140 126c6 22 22 34 40 40" fill="none" stroke="#ffd9a0" stroke-width="5" stroke-linecap="round" opacity=".7"/></svg>`;

export function createPlaces(ctx: SheetContext): JourneyView {
  const { engine, sound } = ctx;
  const node = el('section', 'jp');
  const scroller = el('div', 'scroller jp-scroll');
  const world = el('div', 'jp-world');
  world.style.height = `${PLACES_HEIGHT}px`;
  const hill = el('div', 'jp-hill');
  hill.style.backgroundImage = mountainUrl ||= mountain();
  // the painted belts, the lowest in front, each cut out once at the width of a phone and scaled with the page
  const belts = hasSprite('land/1_ground') ? BELTS.map(({ from, to, outline }, i) => {
    const box = el('div', 'jp-belt', '<i></i>');
    const [a, b] = [edge(to, -1), edge(to, 1)];
    box.style.cssText = `top:${from - 16}px;height:${to - from + 16}px;clip-path:path("${outline.replace(/([ML][\d.-]+) ([\d.-]+)/g, (_, x: string, y: string) => `${x} ${Number(y) - from + 16}`)}")`;
    const pic = box.firstElementChild as HTMLElement;
    pic.style.cssText = `left:${a - 8}px;width:${b - a + 16}px;background-color:${LANDS[i]!.ground}`;
    return { box, pic, n: i + 1, from, to, painted: false };
  }) : [];
  for (const b of [...belts].reverse()) {
    hill.append(b.box);
    hill.append(...flanks(b, b.n));
  }
  fetchClouds();
  // the card stands in the same frame of brass, walnut and felt as the desk of the Vault
  void loadPack('vault-desk9').then(() => {
    for (const part of ['panel', 'tray']) {
      const url = spriteUrl(`vault/desk9_${part}`);
      if (url) node.style.setProperty(`--${part}`, `url("${url}")`);
    }
  });
  void loadPack('land-cloud').then(() => {
    for (const part of ['cliff', 'rim', 'strip1', 'strip2']) {
      const url = spriteUrl(`land/cloud_${part}`);
      if (url) hill.style.setProperty(`--${part}`, `url("${url}")`);
    }
  });
  /** Only the lands near the window are fetched. */
  const paintNear = (): void => {
    for (const b of belts) {
      if (b.painted || b.to < scroller.scrollTop - 400 || b.from > scroller.scrollTop + high + 400) continue;
      b.painted = true;
      paintLand(b.pic, b.n);
    }
  };
  scroller.addEventListener('scroll', paintNear, { passive: true });
  const way = el('div', 'jp-way');
  const isles = el('div', 'jp-isles');
  // far clouds beside the mountain, where the page is wider than it: [height, from the left in %, size]
  for (const [y, x, size] of [[430, -26, 0.8], [545, 74, 0.7], [690, -30, 0.95], [835, 76, 0.85], [960, -34, 0.8]] as const) {
    const far = el('i', 'jp-far');
    far.style.cssText = `top:${y}px;left:${x}%;transform:scale(${size})`;
    world.append(far);
  }
  /** Two lights that run along the last stretch of the way you have come. */
  const lights = [0, 1].map(() => el('i', 'jp-light'));
  const lane = el('div', 'jp-lane');
  lane.append(...lights);
  world.append(hill, way, lane, isles);
  scroller.append(world);
  const card = el('section', 'jp-card', '', 'place-card');
  const panel = el('section', 'jp-panel');
  panel.hidden = true;
  node.append(scroller, panel, card);

  let picked = engine.state().selectedTier;
  /** The slate button has been asked once: it now offers the way to the coins. */
  let asked = false;
  let wide = 0;
  let left = 0;
  let high = 0;
  const seen = new Map<number, string>();
  const nodes = new Map<number, HTMLElement>();

  const titanAt = (tier: number): TitanEntry | null => {
    if (engine.state().unlockedTier < 2) return null;
    const t = engine.titan.view().titans.find((x) => x.tier === tier);
    return t && t.state !== 'hidden' ? t : null;
  };
  const awake = (t: TitanEntry | null): boolean => !!t && t.nextRank !== null && t.fights === t.nextRank;
  const xOf = (tier: number): number => Math.round(wide * (tier % 2 ? 0.28 : 0.72));
  const price = (): number | null => engine.costs().nextTier;
  const savings = (): number => {
    const p = price();
    return p === null ? 1 : Math.min(1, engine.state().coins / Math.max(1, p));
  };

  // ---------------------------------------------------------------- the islands
  const makeIsle = (tier: number): HTMLElement => {
    const s = engine.state();
    const open = tier <= s.unlockedTier;
    const here = tier === s.selectedTier;
    const next = tier === s.unlockedTier + 1;
    const t = getTier(tier);
    const stars = open ? masteryProgress(s.tierCracks[tier - 1] ?? 0).stars : 0;
    const titan = open ? titanAt(tier) : null;
    const b = button(`jp-isle ${here ? 'is-here' : open ? 'is-open' : next ? 'is-next' : 'is-far'}`, '', `map-node-${tier}`, () => pick(tier));
    b.setAttribute('aria-label', `${t.place}${here ? ', you are here' : open ? `, ${stars} of 5 stars` : next ? ', the next place' : ', still ahead'}${awake(titan) ? ', its Titan is awake' : ''}`);
    b.append(el('i', 'jp-shade'));
    if (next) {
      b.append(el('span', 'jp-ring', `<svg viewBox="0 0 100 60" aria-hidden="true"><ellipse cx="50" cy="30" rx="46" ry="26" pathLength="100"/><ellipse class="r-fill" cx="50" cy="30" rx="46" ry="26" pathLength="100"/></svg>`));
    }
    const art = el('span', 'jp-art');
    art.append(
      hasSprite(`map/${tier}`)
        ? spriteImg(`map/${tier}`, 'jp-pic')
        : ctx.canvas('jp-pic', (c, time, w, h) => {
            glow(c, w / 2, h / 2, w * 0.5, t.accent, 0.6);
            drawGeodePreview(c, tier, w / 2, h / 2, w * 0.3, 1, time, { locked: !open });
          }),
    );
    if (here) art.insertAdjacentHTML('beforeend', PIN);
    b.append(art);
    if (!open && !next) b.append(el('span', 'jp-mist', `<i></i><i></i><em>${NEW_HERE[tier]!.icon()}</em>`));
    if (titan && (titan.rank || awake(titan))) {
      const up = awake(titan);
      b.append(el('span', `jp-medal${titan.rank ? ' is-won' : ''}${up ? ' is-awake' : ''}`, up ? 'Awake' : 'I'.repeat(titan.rank)));
    }
    const label = el('span', 'jp-label', '<b></b>');
    label.querySelector('b')!.textContent = t.place;
    if (open) label.insertAdjacentHTML('beforeend', `<span class="jp-stars">${Array.from({ length: 5 }, (_, i) => starIcon('', i >= stars)).join('')}</span>`);
    if (!open) {
      const cost = next ? price() : t.unlockCost;
      if (cost) label.insertAdjacentHTML('beforeend', `<span class="jp-price">${lockIcon()}${formatNum(cost)}</span>`);
    }
    b.append(label);
    return b;
  };
  const isleKey = (tier: number): string => {
    const s = engine.state();
    const t = titanAt(tier);
    return [tier <= s.unlockedTier, tier === s.unlockedTier + 1, tier === s.selectedTier, masteryProgress(s.tierCracks[tier - 1] ?? 0).stars, t?.rank, awake(t)].join('|');
  };

  /** How far the way is gold, and the lights that run on it. */
  let lit = -1;
  let runs: Array<Animation | undefined> = [];
  /** The path from island to island, gold as far as you have come and saved. */
  const drawWay = (): void => {
    const pt = (tier: number): [number, number] => [xOf(tier), yOf(tier) + 30];
    let d = `M${pt(1).join(' ')}`;
    for (let n = 2; n <= COUNT; n++) {
      const [x0, y0] = pt(n - 1);
      const [x1, y1] = pt(n);
      d += `C${x0} ${y0 - 72} ${x1} ${y1 + 72} ${x1} ${y1}`;
    }
    const [lx, ly] = pt(COUNT);
    d += `C${lx} ${ly - 80} ${wide / 2} ${PEAK + 40} ${wide / 2} ${PEAK - 30}`;
    const legs = COUNT;
    way.innerHTML = `<svg width="${wide}" height="${PLACES_HEIGHT}" viewBox="0 0 ${wide} ${PLACES_HEIGHT}" aria-hidden="true"><path class="w-glow" d="${d}"/><path class="w-ink" d="${d}"/><path class="w-kerb" d="${d}"/><path class="w-bed" d="${d}"/><path class="w-lit" d="${d}"/><path class="w-dots" d="${d}"/><path class="w-shine" d="${d}"/></svg>`;
    const line = way.querySelector<SVGPathElement>('.w-lit')!;
    const total = line.getTotalLength();
    // where each island stands along the line: the legs are alike but for the last
    const leg = (total - 150) / (legs - 1);
    line.dataset.leg = String(leg);
    way.style.transform = `translateX(${left}px)`;
    lane.style.transform = `translateX(${left}px)`;
    lit = -1;
    paintWay();
  };
  const paintWay = (): void => {
    const line = way.querySelector<SVGPathElement>('.w-lit');
    if (!line) return;
    const done = (engine.state().unlockedTier - 1 + savings()) * Number(line.dataset.leg);
    if (Math.abs(done - lit) < 1) return;
    way.querySelectorAll<SVGPathElement>('.w-lit, .w-glow, .w-shine').forEach((l) => { l.style.strokeDasharray = `${done.toFixed(0)} 9999`; });
    // (the way hardly changes while the page is open: the lights set out anew only when it has changed by a step, or when coins were spent)
    if (lit >= 0 && Math.abs(done - lit) < 8) return;
    lit = done;
    runs.forEach((r) => r?.cancel());
    const leg = Number(line.dataset.leg);
    if (reducedMotion() || done < 40) return;
    const from = Math.max(0, done - leg * 2.4);
    const steps = Array.from({ length: 41 }, (_, i) => {
      const p = line.getPointAtLength(from + ((done - from) * i) / 40);
      return { transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`, opacity: i < 4 ? i / 4 : i > 36 ? (40 - i) / 4 : 1 };
    });
    const time = Math.max(1600, (done - from) * 13);
    runs = lights.map((l, i) => l.animate?.(steps, { duration: time, delay: (-i * time) / 2, iterations: Infinity }));
  };

  // ---------------------------------------------------------------- the card
  const pick = (tier: number): void => {
    if (tier !== picked) sound.ui('tick');
    picked = tier;
    asked = false;
    hidePanel();
    markPicked();
    cardKey = '';
    drawCard();
    if (tier === engine.state().selectedTier || reducedMotion()) return;
    animate(card.firstElementChild ?? card, [{ transform: 'translateY(10px)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
  };
  const markPicked = (): void => nodes.forEach((n, tier) => {
    setClass(n, 'is-picked', tier === picked);
    n.setAttribute('aria-pressed', String(tier === picked));
  });

  /** The one thing worth knowing about an open place. */
  const reason = (tier: number): { icon: string; text: string } => {
    const s = engine.state();
    const titan = titanAt(tier);
    if (awake(titan)) return { icon: titanFace(tier, true), text: 'Its Titan is awake' };
    const cracks = s.tierCracks[tier - 1] ?? 0;
    if (cracks < 25 && tier > 1) return { icon: NEW_HERE[tier]!.icon(), text: `New here: ${NEW_HERE[tier]!.text.charAt(0).toLowerCase()}${NEW_HERE[tier]!.text.slice(1)}` };
    const missing = getTier(tier).crystalIds.filter((id) => !(s.discovered[id]! > 0)).length;
    const wakes = titan?.nextRank && titan.cracksToWake > 0 ? titan : null;
    // a Titan close to waking is the better news
    if (missing && !(wakes && wakes.cracksToWake <= 100)) return { icon: crystalsIcon(), text: `${missing} ${missing === 1 ? 'crystal' : 'crystals'} missing` };
    if (wakes) return { icon: titanFace(tier, wakes.rank > 0), text: `Titan wakes in ${wakes.cracksToWake} ${wakes.cracksToWake === 1 ? 'rock' : 'rocks'}` };
    const open = engine.chapter(tier).ticks.find((t) => !t.done);
    if (open?.id === 'radiant') return { icon: crystalsIcon(), text: `${open.need - open.have} Radiants missing` };
    if (open) return { icon: starIcon(), text: tickText(open.id, tier) };
    return { icon: trophyIcon(), text: 'Everything done here' };
  };

  const tickIcon = (id: string, tier: number): string =>
    id === 'crystals' ? crystalsIcon() : id === 'stars' ? starIcon() : id === 'radiant' ? '<i class="jp-radiant"></i>' : id.startsWith('titan') ? titanFace(tier, true) : mapIcon();

  let cardKey = '';
  const drawCard = (): void => {
    const s = engine.state();
    const tier = picked;
    const t = getTier(tier);
    const open = tier <= s.unlockedTier;
    const next = tier === s.unlockedTier + 1;
    const here = tier === s.selectedTier;
    const cost = price();
    const cracks = s.tierCracks[tier - 1] ?? 0;
    const titan = titanAt(tier);
    const key = [tier, open, here, next ? `${formatNum(s.coins)}|${cost}` : '', cracks, asked, awake(titan), titan?.cracksToWake, engine.chapter(tier).done, Object.keys(s.discovered).length].join('|');
    if (key === cardKey) return;
    cardKey = key;
    const box = el('div', 'jp-card-in');
    const head = el('div', 'jp-card-head', '<div><h3></h3></div>');
    head.querySelector('h3')!.textContent = t.place;
    const title = head.firstElementChild!;
    const gauge = (share: number, words: string): void => {
      title.append(el('span', 'jp-gauge', `<i style="transform:translateX(${(Math.min(1, share) * 100 - 100).toFixed(1)}%)"></i>`), el('small', '', words));
    };
    const line = el('p', 'jp-why');
    const say = (icon: string, text: string): void => {
      line.innerHTML = `<span>${icon}</span><b></b>`;
      line.querySelector('b')!.textContent = text;
    };
    const foot = el('div', 'jp-card-foot');
    if (open) {
      const p = masteryProgress(cracks);
      const to = p.next === null ? 0 : p.next - p.have;
      gauge(p.ratio, p.next === null ? 'All five stars' : `${formatNum(to)} more ${to === 1 ? 'rock' : 'rocks'} to star ${p.stars + 1}`);
      const more = button('jp-more', '<span>More</span>', 'place-more', () => showPanel('more'));
      more.setAttribute('aria-label', `Crystals and rocks of ${t.place}`);
      if (titansMet(engine)) {
        const all = button('jp-more tt-all', `<i>${titanFace(titanAt(tier) ? tier : LAST_TITAN, true)}</i><span>Titans</span>`, 'titans-open', openTitans);
        all.setAttribute('aria-label', 'All Titans');
        head.append(all);
      }
      head.append(more);
      const why = reason(tier);
      say(why.icon, why.text);
      const ch = engine.chapter(tier);
      const ticks = button('jp-ticks', ch.ticks.map((k) => `<i class="${k.done ? 'is-done' : ''}">${tickIcon(k.id, tier)}${k.id.endsWith('3') ? '<em>III</em>' : ''}</i>`).join(''), 'place-chapter', () => showPanel('chapter'));
      ticks.setAttribute('aria-label', `Chapter: ${ch.done} of 5 done. What they are.`);
      foot.append(ticks);
      const travel = (): void => {
        if (engine.selectTier(tier)) sound.ui('tap'); // the trip closes the page itself
      };
      if (awake(titan)) {
        setClass(foot, 'has-two', !here);
        if (!here) foot.append(act({ kind: 'later', label: 'Travel', testid: 'place-travel', onClick: travel }));
        foot.append(act({ kind: 'go', label: 'Fight', testid: 'place-go', onClick: () => openTitan(tier) }));
      } else if (here) foot.append(stateLine('You are here'));
      else foot.append(act({ kind: 'go', label: 'Travel', testid: 'place-go', onClick: travel }));
    } else if (next && cost !== null) {
      const short = cost - s.coins;
      // (no second bar: the one under the goal bar tells the way)
      title.append(el('small', '', `${formatNum(Math.min(cost, s.coins))} of ${formatNum(cost)} coins`));
      say(asked ? coinIcon() : NEW_HERE[tier]!.icon(), asked ? 'Crack rocks to earn the rest' : `Brings: ${NEW_HERE[tier]!.text.charAt(0).toLowerCase()}${NEW_HERE[tier]!.text.slice(1)}`);
      const b: HTMLButtonElement = short <= 0
        ? act({ kind: 'go', label: 'Unlock', price: `${coinIcon()}${formatNum(cost)}`, testid: 'place-go', onClick: () => {
            if (!engine.unlockNextTier()) return ctx.denied(b);
            ctx.refresh();
          } })
        : asked ? act({ kind: 'go', label: 'Back to the rock', testid: 'place-go', onClick: () => ctx.close() })
          : act({ kind: 'later', label: `${formatNum(short)} short`, testid: 'place-go', onClick: () => {
              asked = true;
              sound.ui('denied');
              drawCard();
            } });
      foot.append(b);
    } else {
      title.append(el('small', '', `Opens after ${getTier(tier - 1).place}`));
      say(NEW_HERE[tier]!.icon(), `Brings: ${NEW_HERE[tier]!.text.charAt(0).toLowerCase()}${NEW_HERE[tier]!.text.slice(1)}`);
      foot.append(el('p', 'jp-far', `${coinIcon()}<span>${formatNum(t.unlockCost)} coins, when you get there</span>`));
    }
    box.append(head, line, foot);
    card.replaceChildren(box);
  };

  // ---------------------------------------------------------------- the two things behind the card
  let shown = '';
  const hidePanel = (): void => {
    panel.hidden = true;
    shown = '';
  };
  const showPanel = (what: 'more' | 'chapter'): void => {
    sound.ui('tick');
    if (shown === what) return hidePanel();
    shown = what;
    const s = engine.state();
    const tier = picked;
    const t = getTier(tier);
    panel.textContent = '';
    const head = el('header', '', '<h4></h4>');
    head.querySelector('h4')!.textContent = what === 'more' ? t.place : `${t.place}: 5 tasks`;
    const x = button('close-btn', `<span>${crossIcon()}</span>`, 'place-panel-close', hidePanel);
    x.setAttribute('aria-label', 'Close');
    head.append(x);
    const body = el('div', 'jp-panel-body');
    if (what === 'chapter') {
      const ch = engine.chapter(tier);
      for (const k of ch.ticks) {
        const row = el('p', `jp-tick${k.done ? ' is-done' : ''}`, `<i>${tickIcon(k.id, tier)}</i><span></span><b>${k.done ? checkIcon() : `${formatNum(k.have)} of ${formatNum(k.need)}`}</b>`);
        row.querySelector(':scope > span')!.textContent = tickText(k.id, tier);
        body.append(row);
      }
      const prizes = CHAPTER_PRIZES.map((p) => `<p class="${ch.done >= p.at ? 'is-done' : ''}">${ch.done >= p.at ? checkIcon() : `<b>${p.at}</b>`}${
        p.trophy ? `${trophyIcon()}<span>Trophy for your bench</span>` : `${standIcon()}${placeEggIcon()}<span>Hammer stand and a place egg</span>`}</p>`).join('');
      body.append(el('div', 'jp-prizes', prizes));
    } else {
      const worth = rockPays(engine, tier);
      body.append(el('p', 'jp-pays', `${coinIcon()}<span>A rock here pays <b>${formatNum(worth)}</b></span>`));
      const finds = el('div', 'jp-finds');
      for (const id of t.crystalIds) {
        const have = (s.discovered[id] ?? 0) > 0;
        const cell = el('span', have ? '' : 'is-unknown');
        cell.append(spriteImg(`crystal/${id}`, 'jp-find', crystalsIcon()), el('small', '', have ? getCrystal(id).name : 'Not found yet'));
        finds.append(cell);
      }
      body.append(finds);
      for (const r of traitsAt(tier)) body.append(el('p', 'jp-rock', `<i>${traitIcon(r.id)}</i><span><b>${r.name}</b>${r.rule}</span>`));
      const titan = titanAt(tier);
      if (titan?.fights) {
        const row = el('p', 'jp-rock', `<i>${titanFace(tier, true)}</i><span><b>${titan.def.name}</b>${awake(titan) ? 'Awake' : 'Beaten. You can fight again.'}</span>`);
        row.append(button('jp-again', '<span>Fight</span>', `titan-go-${tier}`, () => openTitan(tier)));
        body.append(row);
      }
    }
    panel.append(head, body);
    panel.hidden = false;
    animate(panel, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
  };
  scroller.addEventListener('click', hidePanel);

  // ---------------------------------------------------------------- the summit
  const peak = button('jp-peak', '', 'prestige-btn', () => {
    sound.ui('tap');
    ctx.open('prestige');
  });
  peak.append(hasSprite('land/peak') ? spriteImg('land/peak', 'jp-peak-pic') : el('span', 'jp-peak-art', PEAK_SVG), el('span', 'jp-peak-words', '<b>The Great Geode</b><small></small>'));
  let peakKey = '';
  const drawPeak = (): void => {
    const p = engine.prestigeInfo();
    const words = p.eligible ? `Prestige: +${formatNum(p.shards)} Star Shards` : p.unlocked ? `Prestige: +${Math.round(SHARD_BONUS * 100)}% coins a shard` : `Prestige opens at ${getTier(PRESTIGE_TIER).place}`;
    if (words === peakKey) return;
    peakKey = words;
    peak.querySelector('small')!.textContent = words;
    setClass(peak, 'is-ready', p.eligible);
  };

  const patch = (): void => {
    for (let tier = 1; tier <= COUNT; tier++) {
      const key = isleKey(tier);
      if (seen.get(tier) !== key) {
        seen.set(tier, key);
        const n = makeIsle(tier);
        const old = nodes.get(tier);
        if (old) old.replaceWith(n);
        else isles.append(n);
        nodes.set(tier, n);
        put(tier);
      }
      const ring = nodes.get(tier)!.querySelector<SVGElement>('.r-fill');
      if (ring) ring.style.strokeDasharray = `${(savings() * 100).toFixed(1)} 200`;
    }
    markPicked();
    paintWay();
    drawPeak();
    drawCard();
  };
  const put = (tier: number): void => {
    const n = nodes.get(tier);
    if (n && wide) n.style.transform = `translate(${left + xOf(tier) - ISLE / 2}px, ${yOf(tier) - ISLE / 2}px)`;
  };
  isles.append(peak);

  const measure = (): boolean => {
    const w = scroller.clientWidth;
    high = scroller.clientHeight;
    if (!w || !high) return false;
    const now = Math.min(WIDE, w);
    if (now === wide && left === Math.round((w - now) / 2)) return true;
    wide = now;
    left = Math.round((w - now) / 2);
    hill.style.transform = `translateX(${left}px) scaleX(${wide / 390})`;
    for (let tier = 1; tier <= COUNT; tier++) put(tier);
    drawWay();
    return true;
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => void (wide && measure())).observe(scroller);

  return {
    node,
    sign() {
      const s = engine.state();
      const p = price();
      return [s.unlockedTier, s.selectedTier, s.tierCracks.join(), Object.keys(s.discovered).length, p === null ? '' : `${formatNum(s.coins)}|${s.coins >= p}`,
        engine.prestigeInfo().shards, titanSign(engine)].join('|');
    },
    patch,
    arrive(tier) {
      const s = engine.state();
      hidePanel();
      asked = false;
      const p = price();
      // you stand in the middle; the card already speaks of the next place once it can be opened, or a Titan calls
      const opens = p !== null && s.coins >= p;
      const calls = opens ? null : titanCalls(engine);
      picked = tier ?? calls ?? (opens ? s.unlockedTier + 1 : s.selectedTier);
      if (!measure()) return;
      patch();
      scroller.scrollTop = yOf(tier ?? calls ?? s.selectedTier) - high / 2;
      paintNear();
    },
  };
}

/** So great a step is not taken by a slip of the thumb. */
const PRESTIGE_HOLD_MS = 1000;
/** Fires once the button has been held down that long; its fill (`--held`, map.css) shows how far it is. */
function holdFor(node: HTMLElement, ms: number, done: () => void): void {
  let timer = 0;
  node.style.setProperty('--held', `${ms}ms`);
  const stop = (): void => {
    window.clearTimeout(timer);
    node.classList.remove('is-held');
  };
  node.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    stop();
    node.classList.add('is-held');
    timer = window.setTimeout(() => {
      stop();
      done();
    }, ms);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) node.addEventListener(type, stop);
  node.addEventListener('contextmenu', (ev) => ev.preventDefault());
}

export const prestigeSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  return {
    title: 'Prestige',
    icon: shardIcon(),
    wallet: () => `${shardIcon()}<span>${formatNum(engine.state().totalShards)}</span>`,
    signature() {
      const s = engine.state();
      const i = engine.prestigeInfo();
      return [i.unlocked, i.eligible, i.shards, i.totalShards, s.unlockedTier, Math.floor(s.lifetimeCoins / 1000)].join('|');
    },
    render(root) {
      const info = engine.prestigeInfo();
      const s = engine.state();
      const card = el('div', `pr-sky${info.eligible ? ' is-ready' : ''}`);
      card.append(
        hasSprite('land/peak') ? spriteImg('land/peak', 'pr-peak') : el('span', 'pr-peak', PEAK_SVG),
        info.unlocked
          ? el('div', 'pr-shards', `<b>${spriteHtml('land/shard', 'pr-star', shardIcon())}+${formatNum(info.shards)}</b><span>Star ${info.shards === 1 ? 'Shard' : 'Shards'} for you</span>`)
          : el('div', 'pr-shards is-locked', `<b>${lockIcon()}</b><span>Unlock ${getTier(PRESTIGE_TIER).place} first</span>`),
      );
      root.appendChild(card);
      if (info.eligible) {
        root.appendChild(el(
          'div', 'pr-mult',
          `<span><small>Coins now</small><b>×${info.multiplier.toFixed(1)}</b></span>${toIcon('to')}<span class="is-after"><small>After Prestige</small><b>×${info.nextMultiplier.toFixed(1)}</b></span>`,
        ));
      } else {
        const ratio = info.unlocked ? Math.min(1, s.lifetimeCoins / Math.max(1, info.nextShardAt)) : s.unlockedTier / PRESTIGE_TIER;
        const progress = el('div', 'pr-progress');
        progress.append(
          bar(ratio, { label: `${Math.floor(ratio * 100)}%` }).node,
          el('small', '', info.unlocked
            ? `Next shard at ${formatNum(info.nextShardAt)} coins earned in total`
            : `${s.unlockedTier} of ${PRESTIGE_TIER} places unlocked`),
        );
        root.appendChild(progress);
      }
      root.appendChild(el(
        'div', 'pr-keep',
        `<div class="keep"><h4>${checkIcon()}You keep</h4><p>Skins, keys, buddies, hammers, gems, crystals, Titan medals, stars and your level</p></div>` +
          `<div class="lose"><h4>${toIcon()}Starts over</h4><p>Coins, places, and the levels of Power, Fortune and Buddy</p></div>`,
      ));
      const foot = ctx.page.foot;
      if (info.eligible) {
        preparePrestige();
        const go = button('kb kb-claim pr-go', '<i></i><span>Hold to prestige</span>', 'prestige-go', (ev) => {
          // a keyboard has no hold: the key is the answer
          if (ev.detail === 0 && !engine.prestige()) ctx.denied(go);
        });
        holdFor(go, PRESTIGE_HOLD_MS, () => {
          if (!engine.prestige()) ctx.denied(go);
        });
        foot.replaceChildren(go);
      } else foot.replaceChildren(act({ kind: 'go', label: 'Back to the Journey', testid: 'prestige-go', onClick: () => ctx.open('map') }));
    },
  };
};
