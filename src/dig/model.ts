/**
 * The Deep Dig as pure logic: no DOM, no timers. A floor is laid out from the run's own seed and saved
 * with it, and every roll during play comes from the seed and the swing count, so reloading never
 * rerolls a floor, a Power Swing or a relic draft.
 */
import type { EquippedHammer, HammerId } from '../shared/types';
import * as D from './data';
import type {
  BossView, CellView, DigBoss, DigBossId, DigCell, DigController, DigEvent, DigHaul, DigRun, DigSave, DigView, Find, GearId,
  Hardness, RelicId,
} from './types';

/** What the Deep Dig needs from the game around it. */
export interface DigHost {
  /** The live save; read afresh every time, since a save reset replaces it. */
  data(): DigSave;
  totalCracks(): number;
  /** Coins a plain Good common crack pays right now; the dig scales it by the player's recent average. */
  crackWorth(): number;
  equippedHammer(): EquippedHammer;
  rng(): number;
  pay(coins: number, gems: number): void;
  grantHammer(id: HammerId): void;
  /** Artisan XP for a cleared floor. */
  grantXp(xp: number): void;
  save(): void;
}

export interface DigModel extends DigController {
  /** One ordinary rock was cracked; `worths` is what it paid, in plain Good common cracks. */
  crack(worths?: number): void;
  /** A Gold Fever has paid this much, in plain cracks. */
  fever(worths: number): void;
  /** After loading: open the dig for a player already past the unlock, pay off an old-style run, hand over hammers. */
  sync(): void;
  /** End a live run keeping the whole haul (the workshop is being started over). */
  forceBank(): void;
  /** The "your old dig was banked" note has been read. */
  seenReturn(): void;
}

export const defaultDig = (): DigSave => ({
  lanterns: 0, charge: 0, ore: 0, gear: { picks: 0, lamp: 0, satchel: 0, rope: 0, assay: 0 }, bestFloor: 0, runs: 0,
  relicsSeen: [], milestones: [], run: null, opened: false, crackSamples: 0, collectionPaid: false, bossKills: 0, fiveWins: 0,
});

// ---------------------------------------------------------------- loading

const MAX_COUNT = 1e18;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, min: number, max: number, fallback: number = min): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback;
const relicList = (v: unknown): RelicId[] =>
  Array.isArray(v) ? [...new Set(v)].filter((r): r is RelicId => typeof r === 'string' && D.RELIC_IDS.has(r)) : [];
const haulOf = (v: unknown): DigHaul => {
  const h = isRecord(v) ? v : {};
  return { coins: int(h.coins, 0, MAX_COUNT), gems: int(h.gems, 0, MAX_COUNT), ore: int(h.ore, 0, MAX_COUNT) };
};

const FINDS: ReadonlySet<string> = new Set<Find>(['coins', 'ore', 'crystal', 'gem', 'swings', 'tnt', 'chest', 'gas', 'stairs']);

function cellsOf(v: unknown): DigCell[] | null {
  if (!Array.isArray(v) || v.length !== D.CELLS) return null;
  const out: DigCell[] = [];
  for (const raw of v as unknown[]) {
    if (!isRecord(raw)) return null;
    const k = int(raw.k, 0, 2) as Hardness;
    const cell: DigCell = { k, hp: int(raw.hp, 0, k + 1, k + 1) };
    if (typeof raw.q === 'number' && raw.q >= 0 && raw.q <= 1) cell.q = raw.q;
    if (typeof raw.f === 'string' && FINDS.has(raw.f)) cell.f = raw.f as Find;
    if (typeof raw.v === 'number') cell.v = int(raw.v, 1, 9);
    if (typeof raw.t === 'number') cell.t = int(raw.t, 0, 5);
    out.push(cell);
  }
  return out;
}

function bossOf(v: unknown, floor: number): DigBoss | null {
  if (!D.isBossFloor(floor) || !isRecord(v)) return null;
  const max = int(v.max, 1, 1e6, D.bossHp(floor));
  return {
    hp: int(v.hp, 0, max, max),
    max,
    weak: int(v.weak, 0, D.CELLS - 1, D.BOSS_CELLS[0]!),
    cracked: Array.isArray(v.cracked) ? D.BOSS_CELLS.filter((c) => (v.cracked as unknown[]).includes(c)) : [],
    beat: int(v.beat, 0, 1e9),
    ...(typeof v.since === 'number' ? { since: int(v.since, 0, 1e9) } : {}),
    ...(D.BOSS_CELLS.includes(v.mark as number) ? { mark: v.mark as number } : {}),
  };
}

/**
 * A stored run, or null when there is nothing left of it. A run that cannot be continued (the old needle
 * dig's, or a damaged one) keeps its haul and is marked to be paid out.
 */
function sanitizeRun(v: unknown): DigRun | null {
  if (!isRecord(v)) return null;
  const phase = (['floor', 'relic', 'choice', 'over'] as const).find((p) => p === v.phase);
  if (!phase || typeof v.floor !== 'number' || !Number.isFinite(v.floor)) return null;
  const floor = int(v.floor, 1, D.MAX_FLOOR);
  const cells = cellsOf(v.cells);
  const boss = bossOf(v.boss, floor);
  const whole = !!cells && phase !== 'choice' && (D.isBossFloor(floor) ? !!boss : true) &&
    (cells.some((c) => c.f === 'stairs') || (!!boss && boss.hp > 0));
  const outcome = v.outcome === 'banked' || v.outcome === 'collapsed' ? v.outcome : undefined;
  const legacy = (): DigRun => ({
    seed: int(v.seed, 0, 0xffffffff), floor, swings: 0, used: 0, cells: [], boss: null, haul: haulOf(v.haul),
    relics: [], offer: [], chain: 0, phase: 'floor', legacy: true,
  });
  if (!whole) return v.legacy === true || phase !== 'over' ? legacy() : null;
  const offer = relicList(v.offer).slice(0, D.OFFER_SIZE);
  const run: DigRun = {
    seed: int(v.seed, 0, 0xffffffff),
    floor,
    swings: int(v.swings, 0, 999),
    used: int(v.used, 0, 1e9),
    cells,
    boss,
    haul: haulOf(v.haul),
    relics: relicList(v.relics),
    offer: phase === 'relic' ? offer : [],
    chain: int(v.chain, 0, 9999),
    phase: phase === 'relic' && offer.length === 0 ? 'floor' : (phase as DigRun['phase']),
    hammer: typeof v.hammer === 'string' && Object.hasOwn(D.DIG_PERKS, v.hammer) ? v.hammer : 'standard',
    spent: relicList(v.spent),
  };
  if (typeof v.fresh === 'boolean') run.fresh = v.fresh;
  if (typeof v.bossKeys === 'number') run.bossKeys = int(v.bossKeys, 0, 9);
  if (typeof v.drafts === 'number') run.drafts = int(v.drafts, 0, D.CART_FLOORS.length);
  if (outcome) {
    run.outcome = outcome;
    run.lost = haulOf(v.lost);
  }
  return run;
}

/** Turns anything at all into a valid DigSave, keeping every field that is still usable. */
export function sanitizeDig(raw: unknown): DigSave {
  if (!isRecord(raw)) return defaultDig();
  const gear = isRecord(raw.gear) ? raw.gear : {};
  const save = defaultDig();
  for (const g of D.GEAR) save.gear[g.id] = int(gear[g.id], 0, g.maxLevel);
  save.lanterns = int(raw.lanterns, 0, D.MAX_LANTERNS);
  save.charge = int(raw.charge, 0, D.LANTERN_CRACKS - 1);
  save.ore = int(raw.ore, 0, MAX_COUNT);
  save.bestFloor = int(raw.bestFloor, 0, D.MAX_FLOOR);
  save.runs = int(raw.runs, 0, MAX_COUNT);
  save.relicsSeen = relicList(raw.relicsSeen);
  const paid: unknown[] = Array.isArray(raw.milestones) ? raw.milestones : [];
  save.milestones = D.MILESTONES.map((m) => m.floor).filter((f) => paid.includes(f));
  save.run = sanitizeRun(raw.run);
  save.opened = raw.opened === true;
  save.crackSamples = int(raw.crackSamples, 0, MAX_COUNT);
  if (typeof raw.crackAvg === 'number' && Number.isFinite(raw.crackAvg) && raw.crackAvg > 0) {
    save.crackAvg = Math.min(D.CRACK_SAMPLE_CAP, raw.crackAvg);
  }
  save.collectionPaid = raw.collectionPaid === true;
  save.bossKills = int(raw.bossKills, 0, MAX_COUNT);
  // before version 8 one win was enough: whoever had the stop keeps it
  save.fiveWins = raw.fiveWins === undefined ? (save.bestFloor >= 5 ? D.CART_WINS : 0) : int(raw.fiveWins, 0, MAX_COUNT);
  if (isRecord(raw.returned)) save.returned = haulOf(raw.returned);
  return save;
}

// ---------------------------------------------------------------- chance

/** A number in [0,1) fixed by the run's seed and two counters. */
function roll(seed: number, a: number, b: number): number {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}

/** Up to three relics not carried yet, rarer ones a little likelier the deeper the floor. */
export function offerFor(seed: number, floor: number, carried: readonly RelicId[], luck = 0): RelicId[] {
  const pool = D.RELICS.filter((r) => !carried.includes(r.id));
  const deeper = 1 + floor / 15 + (D.isBossFloor(floor) ? 1 : 0) + luck;
  const out: RelicId[] = [];
  for (let k = 0; k < D.OFFER_SIZE && pool.length > 0; k++) {
    const weights = pool.map((r) => D.RARITY_WEIGHT[r.rarity] * (r.rarity === 'COMMON' ? 1 : deeper));
    let at = roll(seed, floor, 7000 + k) * weights.reduce((n, w) => n + w, 0);
    let i = 0;
    while (i < pool.length - 1 && at >= weights[i]!) at -= weights[i++]!;
    out.push(pool.splice(i, 1)[0]!.id);
  }
  return out;
}

// ---------------------------------------------------------------- laying out a floor

export function makeFloor(seed: number, floor: number): { cells: DigCell[]; boss: DigBoss | null } {
  let n = 0;
  const r = (): number => roll(seed, floor, n++);
  const boss = D.isBossFloor(floor);
  const cells: DigCell[] = Array.from({ length: D.CELLS }, (_, i) => {
    const row = D.rowOf(i);
    let k: Hardness = 0;
    if (row > 0) {
      const x = r();
      // the floor gets tougher towards the bottom
      const deep = floor > 1 ? (row - 3) * 0.04 : 0;
      const rock = D.rockShare(floor) + Math.max(0, deep);
      k = x < rock ? 2 : x < rock + D.stoneShare(floor) + deep ? 1 : 0;
    }
    return { k, hp: k + 1, q: Math.round(r() * 100) / 100 };
  });

  const free = new Set(cells.map((_, i) => i));
  if (boss) for (const i of D.BOSS_CELLS) free.delete(i);
  const take = (ok: (i: number) => boolean = () => true): number => {
    let pool = [...free].filter(ok);
    if (!pool.length) pool = [...free];
    if (!pool.length) return -1;
    const i = pool[Math.floor(r() * pool.length)]!;
    free.delete(i);
    return i;
  };
  const put = (f: Find, ok?: (i: number) => boolean): number => {
    const i = take(ok);
    if (i >= 0) cells[i]!.f = f;
    return i;
  };
  /** A vein: crystals of one colour, touching. */
  const vein = (id: number, size: number): void => {
    const tint = Math.floor(r() * 6);
    const got: number[] = [];
    for (let k = 0; k < size; k++) {
      const near = got.length ? new Set(got.flatMap(D.sides).filter((j) => free.has(j))) : null;
      if (near && !near.size) break;
      const i = put('crystal', near ? (j) => near.has(j) : (j) => D.rowOf(j) > 0 || boss);
      if (i < 0) break;
      cells[i]!.v = id;
      cells[i]!.t = tint;
      got.push(i);
    }
  };

  if (boss) {
    for (const i of D.BOSS_CELLS) cells[i] = { k: 2, hp: 1 };
    const beside = (i: number): boolean => D.rowOf(i) > 0 && D.BOSS_CELLS.some((b) => D.sides(b).includes(i));
    put('tnt', beside);
    put('tnt', beside);
    put('swings', (i) => D.rowOf(i) < 2);
    put('swings', (i) => D.rowOf(i) >= 1);
    vein(1, 3);
    for (let k = 0; k < 3; k++) put('coins');
    for (let k = 0; k < 2; k++) put('ore');
    if (r() < 0.3) put('gem');
    return {
      cells,
      boss: { hp: D.bossHp(floor), max: D.bossHp(floor), weak: D.BOSS_CELLS[Math.floor(r() * 3)]!, cracked: [], beat: 0 },
    };
  }

  const top = floor >= 3 ? 3 : 2;
  const stairs = put('stairs', (i) => D.rowOf(i) >= top);
  const s = cells[stairs]!;
  s.k = Math.min(1, s.k) as Hardness;
  s.hp = s.k + 1;
  vein(1, 3);
  vein(2, floor >= 6 ? 3 : 2);
  if (floor % 2 === 0) put('chest', (i) => D.rowOf(i) >= 2);
  const tnt = 1 + (r() < 0.35 ? 1 : 0);
  for (let k = 0; k < tnt; k++) put('tnt', (i) => D.rowOf(i) >= 1 && D.rowOf(i) <= 4);
  if (r() < 0.85) put('swings', (i) => D.rowOf(i) >= 1);
  const gas = floor < 2 ? 0 : floor < 8 ? 1 : 2;
  for (let k = 0; k < gas; k++) put('gas', (i) => D.rowOf(i) >= 1);
  if (r() < (floor >= 10 ? 0.35 : 0.22)) put('gem', (i) => D.rowOf(i) >= 2);
  for (let k = 0; k < 3; k++) put('ore');
  for (let k = 0; k < 4; k++) put('coins', k === 0 ? (i) => D.rowOf(i) === 0 : undefined);
  return { cells, boss: null };
}

// ---------------------------------------------------------------- the model

export function createDig(host: DigHost): DigModel {
  const listeners: Array<(e: DigEvent) => void> = [];
  const queue: DigEvent[] = [];

  const emit = (e: DigEvent): void => void queue.push(e);
  /** Persist, then tell listeners, who may call straight back in. */
  function done(): true {
    host.save();
    for (const e of queue.splice(0)) {
      for (const fn of listeners.slice()) {
        try {
          fn(e);
        } catch (err) {
          console.error(err);
        }
      }
    }
    return true;
  }

  const unlocked = (): boolean => host.totalCracks() >= D.DIG_UNLOCK_CRACKS;
  const live = (): DigRun | null => {
    const run = host.data().run;
    return run && run.phase !== 'over' && !run.legacy ? run : null;
  };
  const gear = (id: GearId): number => host.data().gear[id];
  const has = (run: DigRun, id: RelicId): boolean => run.relics.includes(id);
  const synergy = (run: DigRun, id: D.ComboDef['id']): boolean =>
    D.comboActive(D.COMBOS.find((c) => c.id === id)!, run.relics);
  const perkOf = (run: DigRun): D.DigPerk => D.DIG_PERKS[(run.hammer ?? 'standard') as EquippedHammer] ?? D.DIG_PERKS.standard;

  const stairsAt = (run: DigRun): number => run.cells.findIndex((c) => c.f === 'stairs');
  const found = (run: DigRun): boolean => run.cells.some((c) => c.f === 'stairs' && c.hp <= 0);
  const openAt = (run: DigRun, i: number): boolean => run.cells[i]!.hp <= 0;
  const bossAlive = (run: DigRun): boolean => !!run.boss && run.boss.hp > 0;
  const inBoss = (run: DigRun, i: number): boolean => bossAlive(run) && D.BOSS_CELLS.includes(i);
  const touched = (run: DigRun, i: number): boolean => D.rowOf(i) === 0 || D.sides(i).some((j) => openAt(run, j));
  const reach = (run: DigRun, i: number): boolean => {
    if (openAt(run, i)) return false;
    // the boss is one creature: a way to any part of it is a way to all of it
    return inBoss(run, i) ? D.BOSS_CELLS.some((j) => touched(run, j)) : touched(run, i);
  };

  function sight(run: DigRun, find: keyof typeof D.SIGHT): number {
    if (find === 'gem' && has(run, 'gemnose')) return 1.01;
    return D.SIGHT[find] + D.LAMP_STEP * gear('lamp') + (has(run, 'tallow') ? D.TALLOW_SIGHT : 0);
  }

  function shows(run: DigRun, c: DigCell): Find | null {
    const f = c.f;
    if (c.hp <= 0) return f ?? null;
    switch (f) {
      case 'crystal':
      case 'swings':
      case 'tnt':
      case 'chest':
        return f;
      case 'coins':
      case 'ore':
      case 'gem':
      case 'gas':
        return (c.q ?? 1) < sight(run, f) ? f : null;
      default:
        return null;
    }
  }

  const draughtReach = (run: DigRun): number => (has(run, 'lens') || gear('lamp') >= D.LAMP_DRAUGHT ? 2 : 1);

  function coinMult(run: DigRun): number {
    return 1 + (has(run, 'purse') ? 0.25 : 0) + (has(run, 'daredevil') ? 0.6 : 0) +
      (has(run, 'lodestone') ? 0.08 * run.relics.length : 0) + (perkOf(run).coins ?? 0) +
      D.ASSAY_STEP * gear('assay') + (host.data().collectionPaid ? D.COLLECTION.coins : 0);
  }
  const oreMult = (run: DigRun): number => 1 + (has(run, 'sieve') ? 0.5 : 0) + (has(run, 'daredevil') ? 0.6 : 0);
  const chainMult = (run: DigRun): number =>
    1 + D.CHAIN_STEP * Math.max(0, Math.min(D.CHAIN_CAP, run.chain - 1)) * (has(run, 'echo') ? 2 : 1) *
      (1 + (perkOf(run).chain ?? 0));
  const coinsFor = (cracks: number): number =>
    Math.max(0, Math.round(D.DIG_PAY * cracks * (host.data().crackAvg ?? D.CRACK_AVG_START) * host.crackWorth()));
  /** One crack's pay, taken into the average that prices the floors. */
  function sample(worths: number): void {
    if (!Number.isFinite(worths) || worths <= 0) return;
    const s = host.data();
    const n = (s.crackSamples = (s.crackSamples ?? 0) + 1);
    const avg = s.crackAvg ?? D.CRACK_AVG_START;
    s.crackAvg = avg + (Math.min(D.CRACK_SAMPLE_CAP, worths) - avg) / Math.min(D.CRACK_AVG_WINDOW, n + 10);
  }
  const powerChance = (run: DigRun): number =>
    D.POWER_BASE + D.PICKS_STEP * gear('picks') + (has(run, 'whetstone') ? D.WHETSTONE_POWER : 0) +
    (perkOf(run).power ?? 0);

  const add = (run: DigRun, coins: number, gems: number, ore: number): void => {
    run.haul = { coins: run.haul.coins + coins, gems: run.haul.gems + gems, ore: run.haul.ore + ore };
  };

  function payMilestones(floor: number): void {
    const s = host.data();
    for (const m of D.MILESTONES) {
      if (floor < m.floor || s.milestones.includes(m.floor)) continue;
      s.milestones = [...s.milestones, m.floor].sort((a, b) => a - b);
      s.ore += m.ore;
      if (m.hammer) host.grantHammer(m.hammer);
      host.pay(0, m.gems);
      emit({ type: 'milestone', floor: m.floor, label: m.label });
    }
  }

  /** The stairs are found: the floor counts. */
  function clearFloor(run: DigRun): void {
    const s = host.data();
    s.bestFloor = Math.max(s.bestFloor, run.floor);
    host.grantXp(D.floorXp(run.floor));
    emit({ type: 'floor-clear', floor: run.floor, boss: !!run.boss });
    payMilestones(run.floor);
  }

  function draft(run: DigRun, cell: number, key: number): boolean {
    const offer = offerFor(run.seed, key, run.relics, perkOf(run).luck);
    if (!offer.length) return false;
    run.offer = offer;
    run.phase = 'relic';
    emit({ type: 'chest', cell });
    return true;
  }

  /** The next relic draft a cart start still owes. */
  function owedDraft(run: DigRun): boolean {
    if (!run.drafts) return false;
    run.drafts--;
    return draft(run, D.BOSS_HEART, 900 + run.drafts);
  }

  /** A block gives way, by the hammer or by dynamite. */
  function shatter(run: DigRun, i: number, blast: boolean): void {
    const c = run.cells[i]!;
    c.hp = 0;
    const f = c.f ?? null;
    const base = D.floorCracks(run.floor) * coinMult(run);
    let coins = 0;
    let gems = 0;
    let ore = 0;
    let swings = 0;
    if (f && f !== 'stairs') delete c.f;
    if (f === 'gas') {
      // dynamite blows the fumes away harmlessly
      if (!blast) {
        run.chain = 0;
        const lost = perkOf(run).guard ? 0 : Math.min(run.swings, D.GAS_SWINGS);
        run.swings -= lost;
        emit({ type: 'gas', cell: i, lost });
      }
    } else if (f && f !== 'stairs') {
      run.chain++;
      const mult = chainMult(run);
      if (f === 'coins') coins = coinsFor(base * D.COIN_SHARE * mult);
      else if (f === 'crystal') coins = coinsFor(base * D.CRYSTAL_SHARE * mult);
      else if (f === 'ore') ore = Math.max(1, Math.round(D.blockOre(run.floor) * oreMult(run)));
      else if (f === 'gem') gems = D.blockGems(run.floor) + (has(run, 'gemnose') ? 1 : 0);
      else if (f === 'swings') swings = D.FLASK_SWINGS;
    } else if (!f && !blast) run.chain = 0;
    if (has(run, 'vein')) coins += coinsFor(base * D.VEIN_SHARE);
    if (has(run, 'resin') && c.k === 2 && !blast) swings += 1;
    add(run, coins, gems, ore);
    run.swings += swings;
    emit({ type: 'break', cell: i, find: f, coins, gems, ore, swings, chain: run.chain, blast, kind: c.k, tint: c.t ?? 0 });

    if (f === 'crystal' && c.v !== undefined) {
      const veinCells = run.cells.filter((x) => x.v === c.v);
      if (veinCells.length > 1 && veinCells.every((x) => x.hp <= 0)) {
        const bonus = coinsFor(base * D.CRYSTAL_SHARE * D.VEIN_BONUS * veinCells.length);
        add(run, bonus, 0, 0);
        emit({ type: 'vein', cell: i, coins: bonus, size: veinCells.length });
      }
    }
    if (f === 'stairs') {
      emit({ type: 'stairs', cell: i });
      clearFloor(run);
    } else {
      const at = stairsAt(run);
      if (at >= 0 && !found(run) && D.distance(i, at) <= draughtReach(run)) emit({ type: 'draught', cell: i });
    }
    if (f === 'chest' && !draft(run, i, run.floor)) add(run, coinsFor(base * D.COIN_SHARE * 3), 0, 0);
    if (f === 'tnt') explode(run, i);
  }

  function explode(run: DigRun, i: number): void {
    const area = D.blastArea(i, has(run, 'powder'));
    emit({ type: 'blast', cell: i, cells: area });
    if (synergy(run, 'demolition')) run.swings += D.DEMOLITION_SWINGS;
    const hitsBoss = area.find((j) => inBoss(run, j));
    if (hitsBoss !== undefined) damageBoss(run, hitsBoss, Math.round(D.BOSS_BLAST * (1 + (perkOf(run).sear ?? 0))), true);
    for (const j of area) {
      if (run.cells[j]!.hp > 0 && !inBoss(run, j)) shatter(run, j, true);
    }
  }

  function damageBoss(run: DigRun, cell: number, damage: number, strong: boolean): void {
    const b = run.boss;
    if (!b || b.hp <= 0) return;
    b.hp = Math.max(0, b.hp - damage);
    emit({ type: 'boss-hit', cell, damage, strong, hp: b.hp, max: b.max });
    if (b.hp > 0) return;

    const s = host.data();
    for (const i of D.BOSS_CELLS) run.cells[i] = { k: 2, hp: 0 };
    run.cells[D.BOSS_HEART]!.f = 'stairs';
    const gained: DigHaul = {
      coins: coinsFor(D.floorCracks(run.floor) * coinMult(run) * D.BOSS_SHARE),
      gems: D.floorGems(run.floor) * (synergy(run, 'pockets') ? 2 : 1),
      ore: Math.round(D.floorOre(run.floor) * oreMult(run)),
    };
    add(run, gained.coins, gained.gems, gained.ore);
    run.swings += D.BOSS_SWINGS;
    s.bossKills = (s.bossKills ?? 0) + 1;
    if (run.floor === D.BOSS_EVERY) s.fiveWins = (s.fiveWins ?? 0) + 1;
    emit({ type: 'boss-down', floor: run.floor, cell, gained, swings: D.BOSS_SWINGS });
    emit({ type: 'stairs', cell: D.BOSS_HEART });
    clearFloor(run);
    draft(run, D.BOSS_HEART, run.floor + 500);
  }

  function hitBoss(run: DigRun, i: number, power: boolean): void {
    const b = run.boss!;
    const id = D.bossFor(run.floor)!.id;
    let damage = D.BOSS_HIT * (power ? 2 : 1);
    let strong = false;
    if (id === 'drifter') strong = i === b.weak;
    else if (id === 'shell') {
      strong = b.cracked.includes(i);
      if (!strong) b.cracked = [...b.cracked, i];
    } else if (id === 'eye') {
      strong = b.beat % 2 === 0;
      if (!strong) damage = Math.max(1, damage / 2);
    }
    if (strong) damage *= D.BOSS_STRONG;
    damage = Math.round(damage * (1 + (perkOf(run).sear ?? 0)));
    emit({ type: 'swing', cell: i, damage, power, broke: false });
    if (id === 'drifter') {
      // the glow slides on to another part of it
      const others = D.BOSS_CELLS.filter((c) => c !== D.BOSS_HEART && c !== b.weak);
      b.weak = others[Math.floor(roll(run.seed, run.used, 4242) * others.length)]!;
    }
    damageBoss(run, i, damage, strong);
  }

  const wayToBoss = (run: DigRun): boolean => bossAlive(run) && D.BOSS_CELLS.some((i) => touched(run, i));
  const attackEvery = (run: DigRun): number => (D.bossFor(run.floor)?.id === 'tremor' ? D.QUAKE_EVERY : D.ATTACK_EVERY);
  const attackIn = (run: DigRun): number =>
    attackEvery(run) - ((run.boss!.beat - (run.boss!.since ?? 0)) % attackEvery(run));

  /**
   * The boss's side of a swing: it winds up, marks the part that stops it, and strikes unless that part was
   * hit. Only The Tremor counts before there is a way to it.
   */
  function bossTurn(run: DigRun, struck: number, near: boolean): void {
    const b = run.boss!;
    b.beat++;
    if (!bossAlive(run)) return;
    const id = D.bossFor(run.floor)!.id;
    if (b.mark !== undefined && struck === b.mark) {
      delete b.mark;
      b.since = b.beat;
      add(run, 0, D.COUNTER_GEMS, 0);
      emit({ type: 'boss-counter', cell: struck, gems: D.COUNTER_GEMS });
      return;
    }
    if (!near && id !== 'tremor') {
      b.since = b.beat;
      delete b.mark;
      return;
    }
    const left = attackIn(run);
    if (left === attackEvery(run)) {
      delete b.mark;
      strike(run, id);
    } else if (left <= D.ATTACK_SHOW && b.mark === undefined && wayToBoss(run)) {
      // the shell guards a plate that was opened; the others mark any part but the glowing one
      const parts = id === 'shell' && b.cracked.length ? b.cracked
        : D.BOSS_CELLS.filter((c) => c !== D.BOSS_HEART && !(id === 'drifter' && c === b.weak));
      b.mark = parts[Math.floor(roll(run.seed, run.used, 5150) * parts.length)]!;
    }
  }

  /** An attack nobody stopped. */
  function strike(run: DigRun, id: DigBossId): void {
    const b = run.boss!;
    const lost = id === 'eye' ? Math.min(D.GLARE_SWINGS, Math.max(0, run.swings - 1)) : 0;
    run.swings -= lost;
    emit({ type: 'boss-attack', cell: D.BOSS_HEART, id, lost });
    if (id === 'shell') b.cracked = [];
    else if (id !== 'eye') quake(run, 909);
    if (id === 'drifter') quake(run, 910);
  }

  /** Rubble falls back into the pit. */
  function quake(run: DigRun, salt: number): void {
    const holes = run.cells.map((c, i) => i).filter((i) => openAt(run, i) && D.rowOf(i) > 0 && !D.BOSS_CELLS.includes(i));
    if (!holes.length) return;
    const i = holes[Math.floor(roll(run.seed, run.used, salt) * holes.length)]!;
    run.cells[i] = { k: 1, hp: 2, q: 0.5 };
    emit({ type: 'boss-quake', cell: i });
  }

  const keptShare = (run: DigRun | null): number => Math.min(1, D.BASE_KEPT + D.SATCHEL_STEP * gear('satchel') +
    (run && synergy(run, 'safety') ? D.SAFETY_KEPT : 0));

  /** Pay out a share of the haul and end the run. */
  function finish(run: DigRun, share: number, outcome: 'banked' | 'collapsed'): void {
    const s = host.data();
    const all = run.haul;
    const kept: DigHaul = {
      coins: Math.floor(all.coins * share), gems: Math.floor(all.gems * share), ore: Math.floor(all.ore * share),
    };
    const lost: DigHaul = { coins: all.coins - kept.coins, gems: all.gems - kept.gems, ore: all.ore - kept.ore };
    run.haul = kept;
    run.lost = lost;
    run.outcome = outcome;
    run.phase = 'over';
    run.offer = [];
    s.ore += kept.ore;
    host.pay(kept.coins, kept.gems);
    if (outcome === 'banked') emit({ type: 'banked', floor: run.floor, haul: kept });
    else emit({ type: 'collapse', floor: run.floor, lost, kept });
  }

  /** Out of swings with no stairs: the shaft caves in. */
  function settle(run: DigRun): void {
    if (run.phase !== 'floor' || run.swings > 0 || found(run)) return;
    if (has(run, 'wind') && !run.spent?.includes('wind')) {
      run.spent = [...(run.spent ?? []), 'wind'];
      run.swings += D.WIND_SWINGS;
      emit({ type: 'wind', swings: D.WIND_SWINGS });
    } else finish(run, keptShare(run), 'collapsed');
  }

  /** The cart stops below the bosses beaten; the first one asks for three wins, or for having been far deeper. */
  const cartsOf = (s: DigSave): number[] => D.CART_FLOORS.filter((f) =>
    s.bestFloor >= f - 1 && (f > D.CART_FLOORS[0]! || (s.fiveWins ?? 0) >= D.CART_WINS || s.bestFloor >= D.CART_FLOORS[1]! - 1));

  function newFloor(run: DigRun, floor: number): void {
    const made = makeFloor(run.seed, floor);
    run.floor = floor;
    run.cells = made.cells;
    run.boss = made.boss;
    run.chain = 0;
    run.offer = [];
    run.phase = 'floor';
    run.fresh = true;
  }

  function payCollection(): void {
    const s = host.data();
    if (s.collectionPaid || s.relicsSeen.length < D.RELICS.length) return;
    s.collectionPaid = true;
    s.ore += D.COLLECTION.ore;
    host.pay(0, D.COLLECTION.gems);
    emit({ type: 'collection', label: D.COLLECTION.label });
  }

  const descendSwings = (run: DigRun): number =>
    D.DESCEND_SWINGS + (has(run, 'pendulum') ? D.PENDULUM_SWINGS : 0) + (synergy(run, 'clockwork') ? D.CLOCKWORK_SWINGS : 0);

  const startSwings = (hammer: EquippedHammer): number =>
    D.START_SWINGS + D.ROPE_SWINGS * gear('rope') + (D.DIG_PERKS[hammer].swings ?? 0);

  function cellViews(run: DigRun): CellView[] {
    const at = stairsAt(run);
    const cold = at >= 0 && !found(run) ? draughtReach(run) : 0;
    return run.cells.map((c, i) => ({
      kind: c.k,
      hp: c.hp,
      max: c.k + 1,
      open: c.hp <= 0,
      reach: run.phase === 'floor' && run.swings > 0 && reach(run, i),
      show: shows(run, c),
      vein: c.v ?? 0,
      tint: c.t ?? 0,
      draught: cold > 0 && c.hp <= 0 && D.distance(i, at) <= cold,
      boss: inBoss(run, i),
    }));
  }

  function bossView(run: DigRun): BossView | null {
    const def = D.bossFor(run.floor);
    const b = run.boss;
    if (!def || !b || b.hp <= 0) return null;
    return {
      id: def.id,
      name: def.name,
      text: def.text,
      hp: b.hp,
      max: b.max,
      cells: [...D.BOSS_CELLS],
      reach: D.BOSS_CELLS.some((i) => touched(run, i)),
      weak: def.id === 'drifter' ? b.weak : -1,
      cracked: def.id === 'shell' ? [...b.cracked] : [],
      eyeOpen: def.id === 'eye' && b.beat % 2 === 0,
      quakeIn: def.id === 'tremor' ? attackIn(run) : 0,
      attackIn: attackIn(run),
      attackEvery: attackEvery(run),
      mark: b.mark ?? -1,
      threat: D.THREATS[def.id],
    };
  }

  return {
    view(): DigView {
      const s = host.data();
      const open = unlocked();
      const run = s.run && !s.run.legacy ? s.run : null;
      const playing = run && run.phase !== 'over' ? run : null;
      const hammer = playing ? ((playing.hammer ?? 'standard') as EquippedHammer) : host.equippedHammer();
      const at = playing && found(playing) ? stairsAt(playing) : null;
      return {
        unlocked: open,
        unlockHint: open ? '' : `Crack ${D.DIG_UNLOCK_CRACKS} rocks to open the Deep Dig (${host.totalCracks()}/${D.DIG_UNLOCK_CRACKS})`,
        phase: run ? run.phase : 'idle',
        save: s,
        needCharge: D.LANTERN_CRACKS,
        maxLanterns: D.MAX_LANTERNS,
        cells: playing ? cellViews(playing) : [],
        stairs: at,
        draughtReach: playing ? draughtReach(playing) : 1,
        relics: D.RELICS as DigView['relics'],
        gear: D.GEAR.map((g) => ({ ...g, level: s.gear[g.id], cost: D.gearCost(g.id, s.gear[g.id]) })),
        milestones: D.MILESTONES.map((m) => ({ floor: m.floor, label: m.label, paid: s.milestones.includes(m.floor) })),
        boss: playing ? bossView(playing) : null,
        carts: cartsOf(s),
        combos: D.COMBOS.map((c) => ({ ...c, active: !!run && D.comboActive(c, run.relics) })),
        keptShare: keptShare(run),
        startSwings: startSwings(host.equippedHammer()),
        perk: { hammer, name: D.DIG_PERKS[hammer].name, text: D.DIG_PERKS[hammer].text },
        collection: {
          found: s.relicsSeen.length, total: D.RELICS.length, paid: !!s.collectionPaid, label: D.COLLECTION.label,
        },
      };
    },

    start(floor = 1): boolean {
      const s = host.data();
      if (!unlocked() || live() || s.lanterns <= 0) return false;
      if (floor !== 1 && !cartsOf(s).includes(floor)) return false;
      s.lanterns--;
      s.runs++;
      const hammer = host.equippedHammer();
      s.run = {
        seed: Math.floor(host.rng() * 0x100000000) >>> 0, floor, swings: startSwings(hammer), used: 0, cells: [],
        boss: null, haul: D.emptyHaul(), relics: [], offer: [], chain: 0, phase: 'floor', spent: [], hammer,
      };
      newFloor(s.run, floor);
      // a world skipped is a chest skipped: its relic is chosen before the first swing
      s.run.drafts = Math.floor((floor - 1) / D.BOSS_EVERY);
      owedDraft(s.run);
      return done();
    },

    mine(i: number): boolean {
      const run = live();
      if (!run || run.phase !== 'floor' || run.swings <= 0) return false;
      if (!Number.isInteger(i) || i < 0 || i >= D.CELLS || !reach(run, i)) return false;
      const n = run.used++;
      run.swings--;
      const first = run.fresh !== false;
      run.fresh = false;
      const near = wayToBoss(run);
      const power = (has(run, 'fang') && n % 3 === 2) || roll(run.seed, n, 777) < powerChance(run);
      if (inBoss(run, i)) hitBoss(run, i, power);
      else {
        const c = run.cells[i]!;
        let damage = power ? 2 : 1;
        if (perkOf(run).bore && c.k === 2 && c.hp === 3) damage = Math.max(damage, 2);
        if (first && has(run, 'flint')) damage = c.hp;
        damage = Math.min(damage, c.hp);
        c.hp -= damage;
        emit({ type: 'swing', cell: i, damage, power, broke: c.hp <= 0 });
        if (c.hp <= 0) shatter(run, i, false);
      }
      if (run.boss) bossTurn(run, i, near);
      settle(run);
      return done();
    },

    pickRelic(id: RelicId): boolean {
      const run = live();
      if (!run || run.phase !== 'relic' || !run.offer.includes(id)) return false;
      run.relics = [...run.relics, id];
      run.offer = [];
      run.phase = 'floor';
      if (id === 'timber') run.swings += D.TIMBER_SWINGS;
      else if (id === 'daredevil') run.swings = Math.max(Math.min(run.swings, 1), run.swings - D.DAREDEVIL_SWINGS);
      const s = host.data();
      if (!s.relicsSeen.includes(id)) s.relicsSeen = [...s.relicsSeen, id];
      payCollection();
      if (!owedDraft(run)) settle(run);
      return done();
    },

    descend(): boolean {
      const run = live();
      if (!run || run.phase !== 'floor' || !found(run) || run.floor >= D.MAX_FLOOR) return false;
      const swings = descendSwings(run);
      run.swings += swings;
      newFloor(run, run.floor + 1);
      emit({ type: 'floor', floor: run.floor, swings });
      return done();
    },

    bank(): boolean {
      const run = live();
      if (!run || run.phase !== 'floor' || !found(run)) return false;
      finish(run, 1, 'banked');
      return done();
    },

    close(): boolean {
      const s = host.data();
      if (s.run?.phase !== 'over') return false;
      s.run = null;
      return done();
    },

    buyGear(id: GearId): boolean {
      const s = host.data();
      if (!unlocked() || live()) return false;
      const cost = D.GEAR.some((g) => g.id === id) ? D.gearCost(id, s.gear[id]) : null;
      if (cost === null || s.ore < cost) return false;
      s.ore -= cost;
      s.gear = { ...s.gear, [id]: s.gear[id] + 1 };
      return done();
    },

    on(fn) {
      listeners.push(fn);
      return () => {
        const i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    },

    fever(worths: number): void {
      for (let i = 0; i < D.FEVER_CRACKS; i++) sample(worths / D.FEVER_CRACKS);
    },

    crack(worths?: number): void {
      const s = host.data();
      // Counted from the first rock, so the average is already the player's own when the dig opens.
      if (worths !== undefined) sample(worths);
      if (!unlocked()) return;
      if (!s.opened) {
        s.opened = true;
        s.lanterns = Math.min(D.MAX_LANTERNS, s.lanterns + D.FIRST_LANTERNS);
      } else if (s.lanterns < D.MAX_LANTERNS && ++s.charge >= D.LANTERN_CRACKS) {
        s.charge = 0;
        s.lanterns++;
      }
    },

    sync(): void {
      const s = host.data();
      if (unlocked() && !s.opened) {
        s.opened = true;
        s.lanterns = Math.min(D.MAX_LANTERNS, s.lanterns + D.FIRST_LANTERNS);
      }
      // A dig from before the mine grid (or one that cannot be read) is ended safely: the whole haul is paid.
      if (s.run?.legacy) {
        const haul = s.run.haul;
        s.run = null;
        if (haul.coins || haul.gems || haul.ore) {
          s.ore += haul.ore;
          host.pay(haul.coins, haul.gems);
          s.returned = haul;
        }
        host.save();
      }
      for (const m of D.MILESTONES) if (m.hammer && s.milestones.includes(m.floor)) host.grantHammer(m.hammer);
    },

    forceBank(): void {
      const run = live();
      if (!run) return;
      finish(run, 1, 'banked');
      done();
    },

    seenReturn(): void {
      const s = host.data();
      if (!s.returned) return;
      delete s.returned;
      host.save();
    },
  };
}
