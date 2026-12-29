/**
 * The Journey, tab Levels: one road that climbs through nine lands, level 1 at the bottom. Its length is known before
 * anything is built and never changes; only the stops near the window exist, each moved to its place. The shape of a
 * stop says what kind of prize stands on it. Collecting happens on the road. Styles: road.css; the pictures: journeyArt.ts.
 */
import { lookOf, wornLook } from '../buddy/skins';
import { reachOf } from '../buddy/portrait';
import { buddyModule } from '../buddy/cast';
import { drawBuddyModule } from '../buddy/draw';
import { ERAS, getHammer, getTier } from '../data/catalog';
import { levelRewards } from '../data/rewards';
import * as B from '../game/balance';
import { LATE_GEMS, stopAt } from '../game/roadExtra';
import { hasSprite, spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Engine, HammerId, LevelRoadInfo, Reward } from '../shared/types';
import { skinById } from '../vault/catalog';
import { onBoard } from '../game/firstGoals';
import { PIP_EGG, spriteImg } from './art';
import { animate, burst, button, centreIn, el, pop, reducedMotion, setClass, setText } from './dom';
import type { SheetContext } from './drawers';
import { rewardFrame, type RewardFrame } from './frame';
import { chestIcon, checkIcon, giftIcon, hammerIcon, masteryStarIcon, pinIcon, skillsIcon } from './icons';
import type { JourneyView } from './journey';
import { BASE_W, basePicture, landOf, LANDS, paintLand, paintMist, type BaseKind, type PrizeArt, prizePicture, TILE_H, TILE_W } from './journeyArt';
import { button as act } from './kit';
import { type Rank, rankEmblem, RANKS, rewardTile, rankFor } from './text';
import './goals.css';
import './road.css';

// ---------- ranks and unlocks (also used by Goals and the level-up reveal) ----------
/** All twelve ranks (text.ts carries the v4 three). */
export const ALL_RANKS: Rank[] = RANKS;
export const rankAt = rankFor;

export const rankSprite = (level: number): string => `rank/${ALL_RANKS.indexOf(rankAt(level)) + 1}`;

/** A rank badge, with the level on a plate under it when asked. */
export function rankBadge(level: number, cls = '', showLevel = false): string {
  const r = rankAt(level);
  const art = spriteUrl(rankSprite(level));
  if (!art) return rankEmblem(Math.min(level, RANKS[RANKS.length - 1]!.level), cls, showLevel);
  return `<span class="rbadge ${cls}" style="--hue:${r.hue};--deep:${r.deep}"><img alt="" src="${art}">${showLevel ? `<b>${level}</b>` : ''}</span>`;
}

export interface Unlock {
  key: 'skill' | 'power' | 'row' | 'mastery';
  icon: string;
  text: string;
}

/** Power levels an old save keeps on top of the rank maximum (engine.upgradeLimit counts them). */
export function powerCredit(engine: Engine): number {
  const cap = engine.upgradeLimit?.('hammer').cap;
  const rank = B.powerCap?.(engine.levelRoad().level);
  return cap !== undefined && rank !== undefined && Number.isFinite(cap) && Number.isFinite(rank) ? Math.max(0, cap - rank) : 0;
}

/** What reaching `level` opens, beyond its road rewards. `credit` comes from powerCredit. */
export function unlocksAt(level: number, credit = 0): Unlock[] {
  const out: Unlock[] = [];
  if (level < 2) return out;
  const cap = B.powerCap?.(level);
  if (cap !== undefined && cap > B.powerCap(level - 1)) {
    out.push({ key: 'power', icon: hammerIcon(), text: Number.isFinite(cap) ? `Power max ${cap + credit}` : 'Power: no limit' });
  }
  if (B.SKILL_ROW_LEVELS?.includes(level)) out.push({ key: 'row', icon: skillsIcon(), text: 'New skill row' });
  if (level - 1 <= (B.SKILL_POINTS_MAX ?? 0)) out.push({ key: 'skill', icon: skillsIcon(), text: '+1 skill point' });
  if (level === B.ARTISAN_MAX) out.push({ key: 'mastery', icon: masteryStarIcon(), text: 'Master levels begin' });
  return out;
}

/** The same, as it may be told now: skill points count silently until the Skills button is on the board of a new game. */
export const opensNow = (engine: Engine, level: number): Unlock[] =>
  unlocksAt(level, powerCredit(engine)).filter((u) => (u.key !== 'skill' && u.key !== 'row') || onBoard(engine.state(), 'skills'));

/** Rewards of several claims as one hand: amounts added up, one card per kind, and one each per hammer and skin. */
export function mergeRewards(list: Reward[]): Reward[] {
  const by = new Map<string, Reward>();
  for (const x of list) {
    const key = x.kind === 'hammer' ? `hammer:${x.hammer}` : x.kind === 'skin' ? `skin:${x.skin}` : x.kind === 'egg' && x.epic ? 'egg:epic' : x.kind;
    const seen = by.get(key);
    if (!seen) by.set(key, { ...x });
    else if (x.kind === 'workshop') seen.era = Math.max(seen.era ?? 0, x.era ?? 0);
    else if (x.kind !== 'hammer') seen.amount += x.amount;
  }
  return [...by.values()];
}

// ---------------------------------------------------------------- what stands at a level
interface Stop {
  base: BaseKind;
  art: PrizeArt;
  /** Its own picture, where the game has one. */
  own?: string;
  name: string;
  /** What comes with it, in a few words each. */
  more: string[];
  what: string;
  hero: boolean;
  hammer?: HammerId;
  /** For "Next hammer: 3 levels". */
  sort: string;
}

const WHAT: Record<Reward['kind'], (x: Reward) => string> = {
  coins: () => 'Coins buy upgrades and places.',
  gems: () => 'Gems buy and forge hammers.',
  power: () => 'Every crack pays more.',
  fortune: () => 'More rare rocks.',
  buddy: (x) => (x.amount === 1 ? 'Crack rocks to warm it. Your first buddy hatches from it.' : 'Your buddies chip for more.'),
  boost: (x) => `Double coins for ${x.amount} rocks.`,
  chest: (x) => (x.amount === 1 ? 'A chest with three prizes.' : 'Three prizes in every chest.'),
  hammer: (x) => `${getHammer(x.hammer!).perk}.`,
  fever: () => 'A burst of Gold Fever.',
  workshop: (x) => ERAS[x.era ?? 0]?.blurb ?? 'A new bench to work at.',
  keys: () => 'Keys open skins in the Vault.',
  skin: () => 'A new look for your hammer.',
  egg: () => 'Crack rocks to warm it, then a buddy hatches.',
  forge: () => 'One of your hammers is forged a step, free.',
};
const ART: Record<Reward['kind'], PrizeArt> = {
  coins: 'coins', gems: 'gems', power: 'power', fortune: 'fortune', buddy: 'buddy', boost: 'double', chest: 'chest', hammer: 'hammer', fever: 'fever',
  workshop: 'bench', keys: 'key', skin: 'skin', egg: 'egg', forge: 'power',
};
const BASE: Partial<Record<Reward['kind'], BaseKind>> = { power: 'tile', fortune: 'tile', buddy: 'tile', chest: 'crate' };

/** A prize in a few plain words. */
const prizeName = (x: Reward, tier: number): string => {
  const t = rewardTile(x, tier);
  switch (x.kind) {
    case 'coins': return `${t.short} coins`;
    case 'gems': return `${t.short} gems`;
    case 'fever': return 'Gold Fever';
    case 'hammer': return getHammer(x.hammer!).name;
    case 'boost': return `Double coins, ${x.amount} rocks`;
    case 'buddy': return x.amount === 1 ? "Pip's egg" : t.short;
    case 'chest': return x.amount === 1 ? 'Geode chest' : t.short;
    case 'workshop': return ERAS[x.era ?? 0]?.name ?? 'New bench';
    default: return t.short;
  }
};

const skinPicture = (id: string): string | undefined => [`skins/stills_${id}`, `skins/${id}`].find(hasSprite);

/** The thing a stop from level 42 on is about, once it is in the game; before that the stop pays gems. */
function lateStop(level: number): Partial<Stop> | null {
  const x = stopAt(level);
  if (!x) return null;
  if (x.what === 'egg') return { art: 'egg', name: x.name, what: WHAT.egg({ kind: 'egg', amount: 1 }), sort: 'egg' };
  if (x.what === 'forge') return { art: 'power', name: x.name, what: WHAT.forge({ kind: 'forge', amount: 1 }), sort: 'forge' };
  if (x.what === 'skin' && skinById(x.skin ?? '')) {
    return { art: 'skin', own: skinPicture(x.skin!), name: x.name, what: 'A new look for your hammer.', sort: 'skin' };
  }
  if (x.what === 'bench' && ERAS[x.era ?? 0]) {
    return { art: 'bench', own: `land/road_bench${x.era}`, name: ERAS[x.era!]!.name, what: ERAS[x.era!]!.blurb, sort: 'bench' };
  }
  return null;
}

/** `had`: the ordinary prize of this level was collected before the later one came, so only that one stands here. */
export function stopOf(level: number, tier: number, credit: number, had = false): Stop {
  const list = had ? [] : levelRewards(level);
  const title = had ? undefined : RANKS.find((r) => r.level === level && level > 1);
  const late = lateStop(level);
  const extra = stopAt(level);
  const lead = list.find((x) => x.kind === 'hammer') ?? list.find((x) => x.kind === 'workshop') ?? list.find((x) => x.kind === 'buddy' && x.amount === 1);
  const main = lead ?? list[0];
  const rest = list.filter((x) => x !== main || late).map((x) => prizeName(x, tier));
  // (the thing is named once it can be handed over; before that the stop says what it really pays)
  if (extra?.chests) rest.push(`${extra.chests}${had ? '' : ' more'} ${extra.chests === 1 ? 'chest' : 'chests'}`);
  if (extra && !late && !had) rest.unshift(`${LATE_GEMS} gems more`);
  const opens = had ? [] : unlocksAt(level, credit).filter((u) => u.key === 'power' || u.key === 'row').map((u) => u.text);
  const hero = !!(late || lead);
  let s: Stop;
  if (had && !late) {
    s = { base: 'stone', art: 'gems', name: `${LATE_GEMS} gems`, more: rest, what: WHAT.gems({ kind: 'gems', amount: LATE_GEMS }), hero: false, sort: 'prize' };
  } else if (level === 1 || !main && !late) {
    s = { base: 'stone', art: 'point', name: 'Your road starts here', more: [], what: 'Crack rocks to climb.', hero: false, sort: 'prize' };
  } else if (late) {
    s = { base: 'pedestal', art: 'egg', name: '', what: '', sort: 'prize', ...late, more: rest, hero: true };
  } else {
    const own = main.kind === 'buddy' && main.amount === 1 ? PIP_EGG : main.kind === 'hammer' ? `hammer/${main.hammer}` : main.kind === 'workshop' ? `land/road_bench${main.era}` : undefined;
    s = {
      base: hero ? 'pedestal' : B.SKILL_ROW_LEVELS.includes(level) ? 'hexagon' : BASE[main.kind] ?? 'stone',
      art: main.kind === 'buddy' && main.amount === 1 ? 'egg' : main.kind === 'chest' && main.amount > 1 ? 'chests' : main.kind === 'coins' && level > 20 ? 'coins2' : ART[main.kind],
      own, hammer: main.hammer, name: prizeName(main, tier), more: rest, what: WHAT[main.kind](main), hero,
      sort: main.kind === 'hammer' ? 'hammer' : main.kind === 'workshop' ? 'bench' : main.kind === 'buddy' ? 'egg' : 'prize',
    };
  }
  if (title) {
    // a new title is a stop of its own rank: the prize stands on it, or the badge itself
    s.base = 'crown';
    if (s.hero) s.more.unshift(`Title: ${title.name}`);
    else {
      s = {
        ...s, art: 'title', own: `rank/${RANKS.indexOf(title) + 1}`, name: title.name, more: [prizeName(main!, tier), ...s.more], what: 'Your new title and badge.',
        hero: true, sort: 'title',
      };
    }
  }
  if (level === B.ARTISAN_MAX) s = { ...s, base: 'crown', hero: true };
  s.more.push(...opens);
  return s;
}

/** What a level has just paid. */
interface Taken { level: number; stop: Stop; got: Reward[] }
/** The prizes that get a page of their own, the greatest first. */
const GREAT = ['skin', 'hammer', 'bench', 'egg'] as const;
/** More pages in a row than this would be a wait: the others are named on the tray. */
const MOST_PAGES = 4;
const MOST_CHIPS = 3;
const greatOf = ({ stop, got }: Taken): (typeof GREAT)[number] | null =>
  got.some((x) => x.kind === 'skin') ? 'skin' : got.some((x) => x.kind === 'hammer') ? 'hammer'
    : stop.sort === 'bench' && got.some((x) => x.kind === 'workshop') ? 'bench'
      : stop.sort === 'egg' && got.some((x) => x.kind === 'egg' || x.kind === 'buddy') ? 'egg' : null;
/** What came with the thing the page is about. */
const besides = (s: Stop, got: Reward[]): Reward[] => mergeRewards(got.filter((x) => !['hammer', 'skin', 'egg', 'forge'].includes(x.kind)
  && !(x.kind === 'workshop' && s.sort === 'bench') && !(x.kind === 'buddy' && s.sort === 'egg')));

// ---------------------------------------------------------------- where everything stands
/** Room of a level, of the bridge between two lands, and of the master road at the top. */
const STEP = 104;
const GATE = 136;
/** On either side of the seam the road runs straight this far: over the planks. */
const PLANKS = 55;
const MASTER = 230;
/** The summit over it: the end of the climb. */
const PEAK = 300;
/** Open ground under level 1, so nothing that floats at the foot of the page covers it. */
const FOOT = 64;
const TOP_LEVEL = B.ARTISAN_MAX;
export const ROAD_HEIGHT = TOP_LEVEL * STEP + (LANDS.length - 1) * GATE + MASTER + PEAK + FOOT;
/** How far outside the window stops are kept. */
const NEAR = 700;
/** The road is never wider than this, however wide the screen. */
const WIDE = 460;
/** Kept free at the right edge for the rail. */
const RAIL = 28;

const yOf = (level: number): number => ROAD_HEIGHT - FOOT - STEP / 2 - (level - 1) * STEP - (landOf(level) - 1) * GATE;
/** The middle of the bridge above land `n`; for the last land the top of the world. */
const seamOf = (n: number): number => (n >= LANDS.length ? 0 : n <= 0 ? ROAD_HEIGHT : yOf(LANDS[n - 1]!.to) - STEP / 2 - GATE / 2);

interface Spot { x: number; y: number }
type Curve = [Spot, Spot, Spot, Spot];
const curve = (a: Spot, b: Spot): Curve => {
  const k = (b.y - a.y) * 0.56;
  return [a, { x: a.x, y: a.y + k }, { x: b.x, y: b.y - k }, b];
};
const mix = (a: Spot, b: Spot, t: number): Spot => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const along = ([a, b, c, d]: Curve, t: number): Spot => {
  const bc = mix(b, c, t);
  return mix(mix(mix(a, b, t), bc, t), mix(bc, mix(c, d, t), t), t);
};
const lengthOf = (c: Curve): number => {
  let sum = 0;
  for (let i = 0, p = c[0]; i < 12; i++) {
    const q = along(c, (i + 1) / 12);
    sum += Math.hypot(q.x - p.x, q.y - p.y);
    p = q;
  }
  return sum;
};
const trace = (list: Curve[]): string =>
  `M${list[0]![0].x.toFixed(1)} ${list[0]![0].y.toFixed(1)}${list.map(([, b, c, d]) => `C${[b, c, d].map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')}`).join('')}`;

/** Prizes that are spent and gone: once collected these stand smallest. */
const PLAIN: readonly PrizeArt[] = ['coins', 'coins2', 'gems'];

type State = 'start' | 'ahead' | 'next' | 'ready' | 'collected';
interface Leg { node: SVGSVGElement; lit: SVGPathElement; shine: SVGPathElement; key: number }
interface Row { node: HTMLElement; state: State; leg: Leg | null }

/** Which of its two living pictures stands at the entrance of a land: those that are at home on the ground or in the air. */
const LIFE: readonly number[] = [2, 2, 2, 1, 2, 2, 2, 2];

const SVG = 'http://www.w3.org/2000/svg';
const levels = (n: number): string => `${n} ${n === 1 ? 'level' : 'levels'}`;
const totalXp = (level: number, xp: number): number => {
  let sum = xp;
  for (let l = 1; l < level; l++) sum += B.xpForLevel(l);
  return sum;
};

/** True while a prize of the road is being paid: the road shows it itself, so nobody else opens a page for it. */
let paying = false;
export const roadIsPaying = (): boolean => paying;

export function createLevels(ctx: SheetContext): JourneyView {
  const { engine, sound } = ctx;
  const node = el('section', 'jl');

  // ---- who you are
  const head = el('header', 'jl-head',
    '<span class="jl-badge"></span><div class="jl-who"><p><b></b><span></span></p><span class="jl-xp" role="progressbar" aria-label="Way to the next level"><i></i></span></div><span class="jl-goal"></span>');
  const badge = head.querySelector<HTMLElement>('.jl-badge')!;
  const levelText = head.querySelector('b')!;
  const titleText = head.querySelector('p span')!;
  const xpBar = head.querySelector<HTMLElement>('.jl-xp')!;
  const xpFill = xpBar.firstElementChild as HTMLElement;
  const goalPic = head.querySelector<HTMLElement>('.jl-goal')!;

  // ---- the road
  const stage = el('div', 'jl-stage');
  const scroller = el('div', 'scroller jl-scroll', '', 'level-road');
  scroller.setAttribute('aria-label', 'All levels and their prizes');
  const world = el('div', 'jl-world');
  world.style.height = `${ROAD_HEIGHT}px`;
  const ground = el('div', 'jl-ground');
  const paths = el('div', 'jl-paths',
    '<svg width="0" height="0" aria-hidden="true"><defs><linearGradient id="jl-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc83d"/><stop offset="1" stop-color="#f08a1c"/></linearGradient></defs></svg>');
  const stops = el('div', 'jl-stops');
  const me = el('div', 'jl-me', '<i></i><span class="jl-me-badge"></span><span class="jl-me-pal"></span>');
  me.setAttribute('aria-hidden', 'true');
  const master = el('div', 'jl-master');
  stops.append(me);
  world.append(ground, master, paths, stops);
  scroller.append(world);

  const rail = el('div', 'jl-rail', `<span class="jl-rail-track"><u></u>${LANDS.map((l) => `<i style="--gem:${l.gem}"></i>`).join('')}<s></s></span><b class="jl-rail-name" hidden></b>`, 'road-rail');
  rail.tabIndex = 0;
  rail.setAttribute('role', 'slider');
  rail.setAttribute('aria-orientation', 'vertical');
  rail.setAttribute('aria-label', 'Jump to a land');
  rail.setAttribute('aria-valuemin', '1');
  rail.setAttribute('aria-valuemax', String(LANDS.length));
  const thumb = rail.querySelector<HTMLElement>('u')!;
  const railMe = rail.querySelector<HTMLElement>('s')!;
  const railName = rail.querySelector<HTMLElement>('b')!;

  const foot = el('div', 'jl-foot');
  const collectAll = act({ kind: 'claim', label: 'Collect', testid: 'level-claim-all', onClick: () => takeAll() });
  const toMe = button('jl-chip', `${pinIcon()}<span>Back to me</span>`, 'road-jump', () => jump(0));
  foot.append(toMe);
  // several prizes at once are taken in the head, where nothing lies under the button
  head.append(collectAll);
  stage.append(scroller, rail, foot);
  node.append(head, stage);

  // ---------------------------------------------------------------- state
  let info: LevelRoadInfo = engine.levelRoad();
  /** Collected in an older version, before a later prize came to stand here. */
  const hadBefore = (level: number): boolean => info.claimed.includes(level) && info.claimable.includes(level);
  let tier = engine.state().selectedTier;
  let credit = powerCredit(engine);
  let wide = 0;
  let high = 0;
  let left = 0;
  const rows = new Map<number, Row>();
  const lands = new Map<number, HTMLElement[]>();
  /** Paid already, still standing there until its turn in "Collect all". */
  const waiting = new Set<number>();
  let card: { node: HTMLElement; at: number } | null = null;
  let hero: RewardFrame | null = null;

  const pace = { time: engine.view().time, xp: totalXp(info.level, info.xp) };
  /** Minutes to a level at the pace of this visit, once there is enough of it to go by. */
  const minutesTo = (level: number): number | null => {
    const played = (engine.view().time - pace.time) / 60;
    const now = totalXp(info.level, info.xp);
    if (played < 3 || now <= pace.xp) return null;
    return ((totalXp(level, 0) - now) / (now - pace.xp)) * played;
  };

  const stateOf = (level: number): State => {
    if (level === 1) return 'start';
    if (waiting.has(level) || info.claimable.includes(level)) return 'ready';
    if (level <= info.level) return 'collected';
    return level === info.level + 1 ? 'next' : 'ahead';
  };
  const xOf = (level: number): number => Math.round((wide - RAIL) * (level % 2 ? 0.27 : 0.68));
  const part = (): number => Math.min(1, info.xp / Math.max(1, info.xpNeeded));

  const legOf = (level: number): { list: Curve[]; high: number } => {
    const from = { x: xOf(level), y: 0 };
    if (level >= TOP_LEVEL) {
      const y = PEAK + 108 - yOf(level);
      return { list: [curve(from, { x: wide / 2 - RAIL / 2, y })], high: -y };
    }
    const to = { x: xOf(level + 1), y: yOf(level + 1) - yOf(level) };
    if (landOf(level) === landOf(level + 1)) return { list: [curve(from, to)], high: -to.y };
    // over the bridge in a straight line
    const mid = to.y / 2;
    const x = (wide - RAIL) / 2;
    return {
      list: [curve(from, { x, y: mid + PLANKS }), [{ x, y: mid + PLANKS }, { x, y: mid + 18 }, { x, y: mid - 18 }, { x, y: mid - PLANKS }], curve({ x, y: mid - PLANKS }, to)],
      high: -to.y,
    };
  };

  /** How much of the stretch above a level is gold: all of it, none, or up to where you stand. */
  const WALK = 0.4;
  /** On a bridge you stand on its first planks, under the sign and clear of the prizes on both sides. */
  const ONTO = 0.1;
  /** At the top: past the last prize, just under the master road. */
  const LAST = 0.72;
  const walked = (level: number): number => {
    if (level !== info.level) return level < info.level ? 1 : 0;
    if (level >= TOP_LEVEL) return LAST;
    const { list } = legOf(level);
    if (list.length === 1) return WALK + 0.2 * part();
    const [a, b, c] = list.map(lengthOf) as [number, number, number];
    return (a + b * ONTO * part()) / (a + b + c);
  };

  const makeLeg = (level: number): Leg => {
    const { list, high: h } = legOf(level);
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `0 ${-h} ${wide} ${h}`);
    svg.setAttribute('width', String(wide));
    svg.setAttribute('height', String(h));
    svg.setAttribute('class', 'jl-leg');
    svg.style.setProperty('--stone', LANDS[landOf(level) - 1]!.path);
    svg.style.setProperty('--gem', LANDS[landOf(level) - 1]!.gem);
    svg.style.transform = `translate(${left}px, ${yOf(level) - h}px)`;
    const d = trace(list);
    svg.innerHTML = `<path class="p-ink" d="${d}"/><path class="p-kerb" d="${d}"/><path class="p-bed" d="${d}"/><path class="p-joint" d="${d}"/>` +
      `<path class="p-lit" pathLength="100" d="${d}"/><path class="p-shine" pathLength="100" d="${d}"/>` +
      `<path class="p-set" d="${d}"/><path class="p-gem" d="${d}"/><path class="p-star" d="${d}"/>`;
    paths.append(svg);
    const leg: Leg = { node: svg, lit: svg.querySelector('.p-lit')!, shine: svg.querySelector('.p-shine')!, key: -1 };
    return leg;
  };
  const paintLeg = (leg: Leg, level: number): void => {
    const p = walked(level);
    if (p === leg.key) return;
    leg.key = p;
    leg.node.classList.toggle('is-walked', p >= 1);
    for (const line of [leg.lit, leg.shine]) {
      line.style.strokeDasharray = `${(p * 100).toFixed(1)} 200`;
      line.style.display = p > 0 ? '' : 'none';
    }
  };

  const fillRow = (row: HTMLElement, level: number, state: State): void => {
    const s = stopOf(level, tier, credit, hadBefore(level));
    const right = level % 2 === 0;
    const base = BASE_W[s.base];
    row.className = `jl-row is-${state}${right ? ' is-right' : ''}${s.hero ? ' is-hero' : PLAIN.includes(s.art) ? ' is-plain' : ''} on-${s.base}`;
    row.textContent = '';
    row.style.setProperty('--x', `${xOf(level)}px`);
    row.style.setProperty('--base', `${base}px`);
    row.style.setProperty('--room', `${right ? xOf(level) - base / 2 - 24 : wide - RAIL - xOf(level) - base / 2 - 24}px`);
    const stop = button('jl-stop', '', `road-stop-${level}`, () => {
      const now = stateOf(level);
      if (now === 'ready') take(level);
      else tell(level);
    });
    stop.setAttribute('aria-label', `Level ${level}: ${s.name}${s.more.length ? `, ${s.more.join(', ')}` : ''}. ${
      state === 'ready' ? 'Collect it.' : state === 'collected' ? 'Collected.' : state === 'start' ? '' : 'Ahead.'}`);
    // (the button keeps its size when what stands on it shrinks)
    const look = el('span', 'jl-look');
    if (s.hero && state !== 'collected') look.append(el('i', 'jl-rays'));
    look.append(basePicture(s.base));
    if (state === 'next') {
      const ring = el('span', 'jl-ring', '<svg viewBox="0 0 100 62" aria-hidden="true"><ellipse cx="50" cy="31" rx="46" ry="27" pathLength="100"/><ellipse class="r-fill" cx="50" cy="31" rx="46" ry="27" pathLength="100"/></svg>');
      look.append(ring);
    }
    if (state !== 'start') {
      const prize = prizePicture(s.art, 'jl-prize', s.own);
      const box = el('span', state === 'collected' ? 'jl-prize-box' : 'jl-prize-box is-cased');
      box.append(prize);
      if (s.base === 'crown' && s.art !== 'title') box.append(spriteImg(`rank/${RANKS.findIndex((r) => r.level === level) + 1}`, 'jl-mark'));
      look.append(box);
    }
    if (state === 'ready') look.append(el('i', 'jl-glint'));
    if (state === 'start') look.append(el('span', 'jl-tick', '<b>1</b>'));
    else if (state !== 'collected') look.append(el('b', 'jl-num', String(level)));
    stop.append(look);
    // what was won keeps standing, smaller; the number beside it does not shrink, so it can still be read
    if (state === 'collected') stop.append(el('b', 'jl-num', String(level)), el('span', 'jl-tick', checkIcon()));
    row.append(stop);
    if (state === 'collected' || state === 'start') return;
    const words = el('div', 'jl-words');
    const name = el('b');
    name.textContent = s.name;
    words.append(name);
    if (state === 'ready') {
      words.append(button('jl-take', '<span>Collect</span>', `level-claim-${level}`, () => take(level)));
    } else if (s.more.length) {
      const more = el('small');
      const also = s.more.slice(0, s.hero ? 1 : 2).join(', ');
      more.textContent = also.startsWith('+') ? also : `+ ${also}`;
      words.append(more);
    }
    row.append(words);
  };

  const patchRow = (level: number): void => {
    const row = rows.get(level);
    if (!row) return;
    const state = stateOf(level);
    if (row.state !== state) {
      const was = row.state;
      row.state = state;
      fillRow(row.node, level, state);
      setClass(row.node, 'is-stamped', was === 'ready' && state === 'collected');
    }
    if (state === 'next') row.node.querySelector<SVGElement>('.r-fill')!.style.strokeDasharray = `${(part() * 100).toFixed(1)} 200`;
    if (row.leg) paintLeg(row.leg, level);
  };

  /** A land, and the bridge that leaves it. */
  const makeLand = (n: number): HTMLElement[] => {
    const top = seamOf(n);
    const h = seamOf(n - 1) - top;
    const land = LANDS[n - 1]!;
    const box = el('div', `jl-land is-${n}`);
    box.style.cssText = `height:${h}px;background-color:${land.ground};background-size:max(100%, ${TILE_W}px) auto;--tile:${TILE_H}px;transform:translateY(${top}px)`;
    paintLand(box, n);
    ground.append(box);
    const out: HTMLElement[] = [box];
    if (n < LANDS.length) {
      const gate = el('div', 'jl-gate');
      gate.style.transform = `translate(${left - RAIL / 2}px, ${top - 55}px)`;
      gate.style.width = `${wide}px`;
      if (hasSprite('land/gate')) gate.append(spriteImg('land/gate', 'jl-gate-pic', '<span class="jl-gate-drawn"><i></i><i></i><u></u></span>'));
      else gate.append(el('span', 'jl-gate-drawn', '<i></i><i></i><u></u>'));
      const sign = el('b', 'jl-gate-sign');
      sign.textContent = getTier(n + 1).place;
      gate.append(sign);
      const mist = el('div', 'jl-mist');
      mist.style.transform = `translateY(${top - 47}px)`;
      paintMist(mist);
      ground.append(mist);
      paths.append(gate);
      out.push(gate, mist);
    } else if (hasSprite('land/peak')) {
      const peak = el('div', 'jl-peak');
      peak.append(spriteImg('land/peak', 'jl-peak-pic'));
      ground.append(peak);
      out.push(peak);
    }
    // something alive just inside each land, where neither the road nor the words go
    const beast = LIFE[n - 1];
    if (beast && hasSprite(`land/${n}_life${beast}`)) {
      const right = land.from % 2 === 1;
      const pic = el('span', 'jl-life');
      pic.append(spriteImg(`land/${n}_life${beast}`, 'jl-life-pic'));
      const y = n === 1 ? yOf(1) - 40 : seamOf(n - 1) - 98;
      pic.style.transform = `translate(${left + (right ? wide - RAIL - 74 : 26)}px, ${y}px)`;
      paths.append(pic);
      out.push(pic);
    }
    return out;
  };

  let first = 0;
  let last = -1;
  /** Build what comes near the window and take away what has left it. */
  const sync = (): void => {
    if (!high) return;
    const top = scroller.scrollTop;
    const from = top - NEAR;
    const to = top + high + NEAR;
    let a = 0;
    let b = -1;
    for (let l = 1; l <= TOP_LEVEL; l++) {
      const y = yOf(l);
      if (y < from || y > to) continue;
      a ||= l;
      b = l;
    }
    if (a !== first || b !== last) {
      first = a;
      last = b;
      for (const [l, row] of rows) {
        if (l >= a && l <= b) continue;
        row.node.remove();
        row.leg?.node.remove();
        rows.delete(l);
      }
      for (let l = a; l <= b; l++) {
        if (rows.has(l)) continue;
        const state = stateOf(l);
        const n = el('div', '');
        fillRow(n, l, state);
        n.dataset.level = String(l);
        n.style.transform = `translate(${left}px, ${yOf(l)}px)`;
        n.style.zIndex = String(TOP_LEVEL + 1 - l);
        stops.append(n);
        rows.set(l, { node: n, state, leg: makeLeg(l) });
        patchRow(l);
      }
      LANDS.forEach((_, i) => {
        const n = i + 1;
        const seen = seamOf(n) - 60 < to && seamOf(n - 1) > from;
        if (seen && !lands.has(n)) lands.set(n, makeLand(n));
        else if (!seen && lands.has(n)) {
          lands.get(n)!.forEach((x) => x.remove());
          lands.delete(n);
        }
      });
    }
    thumb.style.transform = `translateY(${((top / ROAD_HEIGHT) * railHigh()).toFixed(1)}px)`;
    syncFoot(top);
    if (card && Math.abs(card.at - top) > 60) hush();
  };
  /** Where you stand in the window: low, so what is ahead shows. */
  const stand = (): number => Math.min(high * 0.7, high - 150);
  const railHigh = (): number => high - 24;

  const meSpot = (): Spot => {
    const level = Math.min(info.level, TOP_LEVEL);
    const { list } = legOf(level);
    const p = level >= TOP_LEVEL ? along(list[0]!, LAST) : list.length > 1 ? along(list[1]!, ONTO * part()) : along(list[0]!, walked(level));
    return { x: p.x, y: yOf(level) + p.y };
  };

  const syncFoot = (top: number): void => {
    const y = meSpot().y;
    const lost = y < top + 20 || y > top + high - 10;
    const ready = info.claimable.length - [...waiting].filter((l) => info.claimable.includes(l)).length;
    const seen = info.claimable.some((l) => yOf(l) > top + 30 && yOf(l) < top + high - 20);
    collectAll.hidden = !(ready > 1 || (ready === 1 && !seen));
    if (!collectAll.hidden) setText(collectAll.querySelector('b')!, `Collect ${ready}`);
    // one gold button at a time: while this one shows, those at the stops are quiet
    setClass(node, 'has-all', !collectAll.hidden);
    toMe.hidden = !lost;
    // words do not shine through the way back; they return as soon as the stop comes clear of it
    const clear = toMe.hidden ? Infinity : top + high - (wide < 350 ? 38 : 30);
    for (const [l, row] of rows) row.node.toggleAttribute('data-under', yOf(l) > clear);
  };

  // ---------------------------------------------------------------- moving about
  /** Scroll so that this level (0: where you are) stands at a good height. */
  function jump(level: number): void {
    sound.ui('tick');
    const y = level ? yOf(level) : meSpot().y;
    scroller.scrollTo({ top: y - (level ? high * 0.5 : stand()), behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  const railTo = (clientY: number): void => {
    const box = rail.getBoundingClientRect();
    const share = Math.max(0, Math.min(1, (clientY - box.top - 12) / Math.max(1, box.height - 24)));
    const y = share * ROAD_HEIGHT;
    scroller.scrollTop = y - high / 2;
    nameLand(LANDS.findIndex((_, i) => y >= seamOf(i + 1)) + 1, share);
  };
  let nameAway = 0;
  const nameLand = (n: number, share: number): void => {
    const land = Math.max(1, n);
    railName.hidden = false;
    setText(railName, getTier(land).place);
    railName.style.transform = `translateY(${(share * railHigh()).toFixed(0)}px)`;
    rail.setAttribute('aria-valuenow', String(land));
    rail.setAttribute('aria-valuetext', getTier(land).place);
    window.clearTimeout(nameAway);
    nameAway = window.setTimeout(() => (railName.hidden = true), 900);
  };
  rail.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
    rail.setPointerCapture?.(ev.pointerId);
    railTo(ev.clientY);
  });
  rail.addEventListener('pointermove', (ev) => {
    if (ev.buttons) railTo(ev.clientY);
  });
  rail.addEventListener('keydown', (ev) => {
    const step = ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    ev.preventDefault();
    ev.stopPropagation();
    const n = Math.max(1, Math.min(LANDS.length, Number(rail.getAttribute('aria-valuenow') ?? landOf(info.level)) + step));
    jump(LANDS[n - 1]!.from);
    nameLand(n, yOf(LANDS[n - 1]!.from) / ROAD_HEIGHT);
  });
  scroller.addEventListener('scroll', sync, { passive: true });
  scroller.addEventListener('click', () => hush());

  // ---------------------------------------------------------------- what is this?
  const hush = (): void => {
    card?.node.remove();
    card = null;
  };
  const tell = (level: number): void => {
    const open = card?.node.dataset.of === String(level);
    hush();
    if (open) return;
    sound.ui('tick');
    const s = stopOf(level, tier, credit, hadBefore(level));
    const box = el('div', 'jl-card', '<b></b><p></p><small></small>');
    box.dataset.of = String(level);
    box.setAttribute('role', 'status');
    box.querySelector('b')!.textContent = s.name;
    box.querySelector('p')!.textContent = s.more.length ? `${s.what} With ${s.more.join(', ')}.` : s.what;
    const mins = minutesTo(level);
    const far = level - info.level;
    box.querySelector('small')!.textContent = level === 1 ? 'Level 1' : far <= 0 ? `Level ${level}, collected`
      : `Level ${level}, ${mins === null ? `${levels(far)} to go` : mins < 90 ? `about ${Math.max(1, Math.round(mins / 5) * 5 || Math.ceil(mins))} minutes` : `about ${Math.round(mins / 60)} hours`}`;
    const w = Math.min(260, wide - RAIL - 24);
    box.style.width = `${w}px`;
    stops.append(box);
    const x = left + Math.max(8, Math.min(wide - RAIL - w - 8, xOf(level) - w / 2));
    const up = (s.hero && far > 0 ? 82 : 56) + box.offsetHeight;
    const y = yOf(level);
    const above = y - up > scroller.scrollTop + 6;
    box.style.transform = `translate(${x}px, ${above ? y - up : y + 40}px)`;
    animate(box, [{ opacity: 0, scale: '0.9' }, { opacity: 1, scale: '1.03', offset: 0.7 }, { opacity: 1, scale: '1' }], { duration: 200, easing: 'ease-out' });
    card = { node: box, at: scroller.scrollTop };
  };

  // ---------------------------------------------------------------- collecting
  /** The prize leaves its stop: up, larger, and away to your badge. */
  const fly = (level: number): void => {
    const row = rows.get(level)?.node;
    const prize = row?.querySelector<HTMLElement>('.jl-prize');
    const w = prize?.offsetWidth ?? 0;
    if (!prize || !w || reducedMotion()) return;
    const from = centreIn(ctx.root, prize);
    const view = centreIn(ctx.root, scroller);
    if (Math.abs(from.y - view.y) > high / 2 + 20) return;
    const to = centreIn(ctx.root, badge);
    const flyer = el('div', 'jl-flyer');
    flyer.style.cssText = `width:${w}px;height:${w}px;left:${from.x - w / 2}px;top:${from.y - w / 2}px`;
    const copy = prize.cloneNode(true) as HTMLElement;
    copy.className = 'jl-flyer-pic';
    flyer.append(copy);
    ctx.fx.append(flyer);
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const run = animate(flyer, [
      { transform: 'translateY(6px) scale(1)', easing: 'cubic-bezier(.2,.8,.3,1.2)' },
      { transform: 'translateY(-26px) scale(1.35)', offset: 0.28, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${dx * 0.35 + (dx < 0 ? 30 : -30)}px, ${dy * 0.5 - 20}px) scale(1.05)`, offset: 0.66, easing: 'linear' },
      { transform: `translate(${dx}px, ${dy}px) scale(0.35)` },
    ], { duration: 580, delay: 60, fill: 'backwards' });
    if (!run) return flyer.remove();
    run.onfinish = () => {
      flyer.remove();
      pop(badge, 1.14, 240);
    };
    burst(ctx.fx, from.x, from.y, ['#FFD23F', '#FFF4DC', LANDS[landOf(level) - 1]!.gem], 10, 52);
  };

  /** Collect a level. `forged`: the hammer that went a step further by it. */
  const pay = (level: number): { got: Reward[] | null; forged?: HammerId } => {
    const before = engine.state().forge;
    paying = true;
    try {
      const got = engine.claimLevel(level);
      const after = engine.state().forge;
      return { got, forged: (Object.keys(after) as HammerId[]).find((id) => after[id] !== before[id]) };
    } finally {
      paying = false;
    }
  };

  function take(level: number): void {
    if (waiting.has(level)) return;
    hush();
    const s = stopOf(level, tier, credit, hadBefore(level));
    const { got, forged } = pay(level);
    if (!got) return ctx.denied(rows.get(level)?.node ?? collectAll);
    sound.ui('roadStep');
    window.setTimeout(() => sound.ui('roadStamp'), 240);
    fly(level);
    ctx.refresh();
    // drawn at once, whatever else the signature waits for
    patch();
    if (s.hero) window.setTimeout(() => show(level, s, got, forged), reducedMotion() ? 0 : 380);
  }

  function takeAll(): void {
    const due = info.claimable.filter((l) => !waiting.has(l));
    if (!due.length) return;
    if (due.length === 1) {
      if (!rows.has(due[0]!)) jump(due[0]!);
      return take(due[0]!);
    }
    hush();
    const taken: Taken[] = [];
    const paid = due.filter((l) => {
      const stop = stopOf(l, tier, credit, hadBefore(l));
      const { got, forged } = pay(l);
      // a hammer that was owned already is forged a step; the engine lists only what lies in the hand
      if (got) taken.push({ level: l, stop, got: forged && !got.some((x) => x.kind === 'forge') ? [...got, { kind: 'forge', amount: 1 }] : got });
      return !!got;
    });
    paid.forEach((l) => waiting.add(l));
    const gap = reducedMotion() ? 0 : Math.min(90, 1200 / paid.length);
    ctx.refresh();
    paid.forEach((l, i) => window.setTimeout(() => {
      waiting.delete(l);
      if (node.isConnected) {
        if (i % 3 === 0) sound.ui('roadStamp');
        fly(l);
      }
      patchRow(l);
      if (i < paid.length - 1) return;
      patch();
      if (taken.length) window.setTimeout(() => tellAll(taken), reducedMotion() ? 0 : 420);
    }, i * gap));
  }

  /** Several levels at once: each great prize has the page to itself, one after another, then the tray holds the rest. */
  function tellAll(taken: Taken[]): void {
    const of = (kind: string): Taken[] => taken.filter((t) => greatOf(t) === kind);
    // several eggs lie in the nest together and the tray says so; of several benches only the last one stands there now
    const bench = of('bench').reduce<Taken | undefined>((a, b) => (a && a.level > b.level ? a : b), undefined);
    const great = [...of('skin'), ...of('hammer'), ...(bench ? [bench] : []), ...(of('egg').length === 1 ? of('egg') : [])]
      .sort((a, b) => GREAT.indexOf(greatOf(a)!) - GREAT.indexOf(greatOf(b)!) || a.level - b.level).slice(0, MOST_PAGES);
    const next = (): void => {
      // (whoever has left the Journey meanwhile gets all that is left on the tray)
      const page = node.isConnected ? great.shift() : undefined;
      if (page) return show(page.level, page.stop, page.got, undefined, next);
      const rest = taken.filter((t) => !shown.has(t) || great.includes(t));
      const over = taken.filter((t) => shown.has(t) && !great.includes(t)).flatMap((t) => besides(t.stop, t.got).slice(MOST_CHIPS));
      const all = [...rest.flatMap((t) => (bench && shown.has(bench) ? t.got.filter((x) => x.kind !== 'workshop') : t.got)), ...over];
      if (!all.length) return;
      const title = rest.length === 1 && !over.length ? `Level ${rest[0]!.level} reward` : shown.size ? 'And also' : `${rest.length} level rewards`;
      ctx.rewards.granted(title, all);
    };
    const shown = new Set(great);
    next();
  }

  /** A great prize fills the page for a moment, with one button that puts it to use. `next`: what is told after it. */
  function show(level: number, s: Stop, got: Reward[], forged?: HammerId, next?: () => void): void {
    if (!node.isConnected) return;
    hero?.el.remove();
    const done = (): void => {
      void hero?.close();
      hero = null;
      ctx.page.el.classList.remove('has-prize');
      if (next) window.setTimeout(next, reducedMotion() ? 0 : 200);
    };
    const fresh = got.find((x) => x.kind === 'hammer')?.hammer;
    const inHand = fresh ?? forged ?? s.hammer;
    const hammer = inHand && inHand !== engine.state().equippedHammer ? inHand : undefined;
    const skin = got.find((x) => x.kind === 'skin')?.skin;
    const points = engine.skills().points;
    // (while more is to come no button leads away from the page)
    const use: [string, () => void] | null =
      next ? (hammer ? ['Equip', () => void engine.equipHammer(hammer)] : skin ? ['Use it', () => void engine.vault.wear(skin)] : null)
        : hammer ? ['Equip', () => void engine.equipHammer(hammer)]
        : fresh ? ['Try it', () => ctx.close()] // (it took the place of the plain hammer by itself)
        : skin ? ['Use it', () => void engine.vault.wear(skin)]
          : s.sort === 'egg' || s.sort === 'bench' ? [s.sort === 'egg' ? 'To the egg' : 'To the bench', () => ctx.close()]
            : points > 0 ? ['Spend point', () => ctx.open('skills')] : null;
    const picture = el('div', 'jl-hero');
    picture.append(el('i', 'jl-hero-rays'), forged ? prizePicture('hammer', 'jl-hero-pic', `hammer/${forged}`) : prizePicture(s.art, 'jl-hero-pic', s.own));
    const main = act({ kind: 'go', label: use ? use[0] : 'Continue', testid: 'road-prize-ok', onClick: () => { sound.ui('tap'); done(); use?.[1](); } });
    const step = forged ? 'I'.repeat(engine.state().forge[forged] ?? 1) : '';
    hero = rewardFrame({
      kicker: `Level ${level}`, title: s.name, picture,
      lines: [forged ? `${s.hammer ? 'You had it already, so it' : getHammer(forged).name} is forged to step ${step}.`
        : s.hammer && !fresh ? 'It is forged as far as it goes, so it pays gems.'
        : s.sort === 'skin' && !skin ? 'You own it already, so it pays gems.'
          : got.some((x) => x.follows) ? `${got.find((x) => x.follows)!.follows} follows later, free.`
            : s.sort === 'forge' && !got.some((x) => x.kind === 'forge') ? 'Nothing is left to forge, so it pays gems.' : s.what],
      chips: besides(s, got).slice(0, MOST_CHIPS).map((x) => ({ icon: rewardTile(x, tier).icon, word: rewardTile(x, tier).short })),
      buttons: use ? [main, act({ kind: 'quiet', label: 'Later', testid: 'road-prize-later', onClick: done })] : [main],
      cls: 'jl-frame', testid: 'road-prize',
    });
    ctx.page.el.append(hero.el);
    hero.fit();
    sound.ui('claim');
    main.focus({ preventScroll: true });
    const pic = picture.querySelector('.jl-hero-pic')!;
    animate(pic, [
      { transform: 'translateY(60px) scale(0.3)', opacity: 0 }, { transform: 'translateY(-10px) scale(1.12)', opacity: 1, offset: 0.55 },
      { transform: 'none', opacity: 1 },
    ], { duration: 460, easing: 'cubic-bezier(.2,.8,.3,1)' });
    window.setTimeout(() => {
      if (!pic.isConnected) return;
      const p = centreIn(ctx.root, pic);
      burst(ctx.fx, p.x, p.y, ['#FFD23F', '#FFF4DC', '#7CF0A0', '#FFB347'], 24, 130);
    }, 240);
  }

  // ---------------------------------------------------------------- bringing it up to date
  let headKey = '';
  const patchHead = (): void => {
    const top = info.level >= TOP_LEVEL;
    const rank = rankAt(info.level);
    const stars = info.masteryStars ?? 0;
    const key = `${info.level}|${stars}`;
    if (key !== headKey) {
      headKey = key;
      badge.innerHTML = rankBadge(info.level);
      levelText.textContent = top ? `Master level ${TOP_LEVEL + stars}` : `Level ${info.level}`;
      setClass(levelText, 'is-long', top);
      titleText.textContent = top ? '' : rank.name; // (the badge tells it; both do not fit)
      goalPic.textContent = '';
      if (top) goalPic.innerHTML = masteryStarIcon('jl-goal-pic');
      else {
        const s = stopOf(info.level + 1, tier, credit);
        goalPic.append(prizePicture(s.art, 'jl-goal-pic', s.own), el('small', '', String(info.level + 1)));
      }
      me.querySelector('.jl-me-badge')!.innerHTML = rankBadge(info.level);
      drawMaster(stars, top);
    }
    const p = part();
    xpFill.style.transform = `translateX(${(p * 100 - 100).toFixed(2)}%)`;
    xpBar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    xpBar.title = `${Math.floor((info.xp / Math.max(1, info.xpNeeded)) * 100)}% to the next level`;
  };

  /** Past the last stop the road goes on in steps of ten: a chest at the fifth, a skin at the tenth. */
  function drawMaster(stars: number, top: boolean): void {
    const from = Math.floor(stars / 10) * 10;
    const dots = Array.from({ length: 10 }, (_, i) => {
      const n = from + i + 1;
      const prize = i === 4 ? chestIcon() : i === 9 ? giftIcon() : '';
      return `<i class="${n <= stars ? 'is-done' : ''}${prize ? ' has-prize' : ''}">${prize}${prize ? `<small>${TOP_LEVEL + n}</small>` : ''}</i>`;
    }).join('');
    master.innerHTML = `<b>${top ? 'The master road' : 'Past level 60'}</b><p>${top ? `Every level: +1% coins. You have +${formatNum(stars)}%.` : 'The road goes on: +1% coins a level'}</p><span class="jl-master-road">${dots}</span>`;
  }

  let palKey = '';
  const patchMe = (): void => {
    const p = meSpot();
    me.style.transform = `translate(${left + p.x}px, ${p.y}px)`;
    // the buddy walks on the side away from the prize you have just passed
    setClass(me, 'is-turned', info.level >= TOP_LEVEL || (info.level % 2 === 0 && landOf(info.level) !== landOf(info.level + 1)));
    railMe.style.transform = `translateY(${((p.y / ROAD_HEIGHT) * railHigh()).toFixed(1)}px)`;
    const lead = engine.state().buddies.lead ?? '';
    if (lookOf(lead) === palKey) return;
    palKey = lookOf(lead);
    const form = PALS.indexOf(lead);
    const pal = me.querySelector('.jl-me-pal')!;
    pal.textContent = '';
    const built = buddyModule(lead);
    if (form >= 0 && !wornLook(lead)) pal.append(spriteImg(`buddy/${form}-idle`, 'jl-pal'));
    else if (built) {
      const reach = reachOf(built); // (some looks are larger than the window)
      pal.append(ctx.canvas('jl-pal', (c, time, w, h) => {
        c.translate(w / 2, h * 0.9);
        const k = Math.min(h / 140, (w * 0.45) / Math.max(reach.left, reach.right), (h * 0.84) / reach.tall);
        c.scale(k, k);
        drawBuddyModule(c, built, 'idle', 'idle', 1, time);
      }));
    }
  };

  const read = (): void => {
    info = engine.levelRoad();
    tier = engine.state().selectedTier;
    credit = powerCredit(engine);
  };

  function patch(): void {
    read();
    patchHead();
    if (!high) return;
    for (const l of rows.keys()) patchRow(l);
    let lowest = 0;
    for (const [l, row] of rows) if (row.state === 'ready' && (!lowest || l < lowest)) lowest = l;
    for (const [l, row] of rows) setClass(row.node, 'is-calling', l === lowest);
    patchMe();
    syncFoot(scroller.scrollTop);
  }

  /** The room there is. False while the page has none. */
  const measure = (): boolean => {
    const w = scroller.clientWidth;
    const h = scroller.clientHeight;
    if (!w || !h) return false;
    if (w === wide + left * 2 && h === high) return true;
    high = h;
    wide = Math.min(WIDE, w);
    left = Math.round((w - wide) / 2);
    for (const row of rows.values()) {
      row.node.remove();
      row.leg?.node.remove();
    }
    rows.clear();
    lands.forEach((list) => list.forEach((x) => x.remove()));
    lands.clear();
    first = 0;
    last = -1;
    thumb.style.height = `${Math.max(14, (high / ROAD_HEIGHT) * railHigh())}px`;
    rail.querySelectorAll<HTMLElement>('i').forEach((gem, i) => {
      gem.style.transform = `translateY(${(((seamOf(i) + seamOf(i + 1)) / 2 / ROAD_HEIGHT) * railHigh()).toFixed(1)}px)`;
    });
    hush();
    return true;
  };
  if (typeof ResizeObserver === 'function') {
    const watch = new ResizeObserver(() => {
      const keep = (scroller.scrollTop + high * 0.7) || 0;
      const was = high;
      if (!was || !measure()) return;
      if (first !== 0) return;
      scroller.scrollTop = keep - high * 0.7;
      sync();
      patch();
    });
    watch.observe(scroller);
  }

  return {
    node,
    sign: () => {
      const s = engine.state();
      return [s.artisanLevel, s.artisanXp, s.claimedLevels.length, s.roadExtra.paid.length, s.masteryStars, s.selectedTier, s.buddies.lead].join('|');
    },
    waits: () => engine.levelRoad().claimable.length > 0,
    patch,
    arrive() {
      hero?.el.remove();
      hero = null;
      read();
      if (!measure()) return;
      const land = landOf(Math.min(TOP_LEVEL, info.level));
      const y = meSpot().y - stand();
      scroller.scrollTop = y;
      sync();
      patch();
      // the first look at a new land is a climb into it; every other time it is a short glide
      const fresh = land > 1 && !engine.state().tips.includes(`road-land-${land}`);
      if (fresh) engine.markTip(`road-land-${land}`);
      const room = ROAD_HEIGHT - high - scroller.scrollTop;
      const by = Math.min(fresh ? 620 : 260, Math.max(0, room));
      if (by > 20) {
        animate(world, [{ transform: `translateY(${-by}px)` }, { transform: 'none' }],
          { duration: fresh ? 1600 : 450, easing: fresh ? 'cubic-bezier(.45,.05,.3,1)' : 'cubic-bezier(.2,.8,.3,1)' });
      }
    },
  };
}

/** The five buddies with one still picture each; the others are built of parts and drawn. */
const PALS: readonly string[] = ['pip', 'sprocket', 'golem', 'sprite', 'automaton'];
