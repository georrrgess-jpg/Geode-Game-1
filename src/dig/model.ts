/**
 * The Deep Dig as pure logic: no DOM, no timers, all chance from the host's rng. A run draws from its own
 * seed, so reloading never changes where the next target sits or which relics are offered.
 */
import type { EquippedHammer, HammerId } from '../shared/types';
import * as D from './data';
import type {
  DigController, DigEvent, DigHaul, DigRun, DigSave, DigView, GearId, RelicId,
} from './types';

/** What the Deep Dig needs from the game around it. */
export interface DigHost {
  /** The live save; read afresh every time, since a save reset replaces it. */
  data(): DigSave;
  totalCracks(): number;
  /** Coins a plain Good common crack pays right now; the dig scales it by the player's recent average. */
  crackWorth(): number;
  equippedHammer(): EquippedHammer;
  /** Milliseconds; only used to notice that ticking stopped for a while. */
  now(): number;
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
  /** After loading: open the dig for a player already past the unlock, and hand over owed hammers. */
  sync(): void;
  /** End a live run keeping the whole haul (the workshop is being started over). */
  forceBank(): void;
}

export const defaultDig = (): DigSave => ({
  lanterns: 0, charge: 0, ore: 0, gear: { picks: 0, lamp: 0, satchel: 0, rope: 0, assay: 0 }, bestFloor: 0, runs: 0,
  relicsSeen: [], milestones: [], run: null, opened: false, crackSamples: 0, collectionPaid: false,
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

const PHASES: ReadonlyArray<DigRun['phase']> = ['floor', 'relic', 'choice', 'over'];

/** A stored run, or null when it cannot be continued. */
function sanitizeRun(v: unknown): DigRun | null {
  if (!isRecord(v)) return null;
  const phase = PHASES.find((p) => p === v.phase);
  if (!phase || typeof v.floor !== 'number' || !Number.isFinite(v.floor)) return null;
  const floor = int(v.floor, 1, D.MAX_FLOOR);
  const maxStability = int(v.maxStability, 1, 20, D.BASE_STABILITY);
  const stability = int(v.stability, 0, maxStability, maxStability);
  if (phase === 'floor' && stability <= 0) return null;
  const rockMaxHp = int(v.rockMaxHp, 1, 1e9, D.hpFor(floor));
  const rockHp = int(v.rockHp, 0, rockMaxHp, rockMaxHp);
  const offer = relicList(v.offer).slice(0, D.OFFER_SIZE);
  const run: DigRun = {
    seed: int(v.seed, 0, 0xffffffff),
    floor,
    stability,
    maxStability,
    rockHp: phase === 'floor' && rockHp <= 0 ? rockMaxHp : rockHp,
    rockMaxHp,
    boss: D.isBossFloor(floor),
    haul: haulOf(v.haul),
    relics: relicList(v.relics),
    offer: phase === 'relic' ? offer : [],
    combo: int(v.combo, 0, 9999),
    phase: phase === 'relic' && offer.length === 0 ? 'choice' : phase,
    strikes: int(v.strikes, 0, 1e9),
    floorMisses: int(v.floorMisses, 0, 1e9),
    floorStrikes: int(v.floorStrikes, 0, 1e9),
    spent: relicList(v.spent),
    hammer: typeof v.hammer === 'string' && Object.hasOwn(D.DIG_PERKS, v.hammer) ? v.hammer : 'standard',
    guarded: v.guarded === true,
  };
  if (v.outcome === 'banked' || v.outcome === 'collapsed') {
    run.outcome = v.outcome;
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

// ---------------------------------------------------------------- the model

export function createDig(host: DigHost): DigModel {
  const listeners: Array<(e: DigEvent) => void> = [];
  const queue: DigEvent[] = [];
  let phase = 0; // needle, in cycles
  let clock = 0; // drives the boss tricks
  let recover = D.STRIKE_RECOVER;

  let hold = 0; // seconds of stillness left after a resume
  let stale = true; // a run found on the save has not been looked at yet
  let lastTick: number | null = null;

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
    return run && run.phase !== 'over' ? run : null;
  };
  const has = (run: DigRun, id: RelicId): boolean => run.relics.includes(id);
  const synergy = (run: DigRun, id: D.ComboDef['id']): boolean =>
    D.comboActive(D.COMBOS.find((c) => c.id === id)!, run.relics);

  function needle(): number {
    const p = phase - Math.floor(phase);
    return p < 0.5 ? p * 2 : 2 - p * 2;
  }

  const perkOf = (run: DigRun): D.DigPerk => D.DIG_PERKS[(run.hammer ?? 'standard') as EquippedHammer] ?? D.DIG_PERKS.standard;

  /** Move the needle somewhere well away from the target and hold it, so a pause buys nothing. */
  function resume(): void {
    const run = host.data().run;
    stale = false;
    lastTick = null;
    if (run?.phase !== 'floor') return;
    hold = D.RESUME_HOLD;
    const [lo, hi] = zones(run).good;
    const left = (lo + hi) / 2 >= 0.5;
    const room = Math.max(0, (left ? lo : 1 - hi) - D.RESUME_GAP);
    const at = left ? host.rng() * room : 1 - host.rng() * room;
    phase = host.rng() < 0.5 ? at / 2 : 1 - at / 2;
  }
  /** True when the run must be resumed before anything else happens to it. */
  const interrupted = (): boolean => stale || (lastTick !== null && host.now() - lastTick > D.TICK_GAP_MS);

  function zones(run: DigRun | null): DigView['zones'] {
    if (!run) return { good: [0.33, 0.67], perfect: [0.44, 0.56] };
    const boss = D.bossFor(run.floor)?.id;
    const perk = perkOf(run);
    const wide = (1 + D.LAMP_STEP * host.data().gear.lamp) * (has(run, 'tallow') ? 1.15 : 1) * (1 + (perk.zones ?? 0));
    const good = Math.min(0.3, D.goodHalfFor(run.floor) * wide);
    const perfect = Math.min(
      good * 0.8,
      good * D.perfectShare * (has(run, 'lens') ? 1.4 : 1) * (boss === 'shell' ? D.SHELL_PERFECT_WIDTH : 1) *
        (1 + (perk.perfectZone ?? 0)),
    );
    const edge = good + 0.02;
    let centre = edge + roll(run.seed, run.floor, run.strikes ?? 0) * (1 - 2 * edge);
    if (boss === 'shifter') {
      centre = Math.min(1 - edge, Math.max(edge, centre + D.DRIFT_REACH * Math.sin(clock * D.DRIFT_RATE)));
    }
    return { good: [centre - good, centre + good], perfect: [centre - perfect, centre + perfect] };
  }

  function newFloor(run: DigRun, floor: number): void {
    run.floor = floor;
    run.boss = D.isBossFloor(floor);
    run.rockMaxHp = run.rockHp = D.hpFor(floor);
    run.combo = 0;
    run.floorMisses = 0;
    run.floorStrikes = 0;
    run.offer = [];
    run.phase = 'floor';
    recover = D.STRIKE_RECOVER;
    clock = 0;
    hold = 0;
    stale = false;
    lastTick = null;
  }

  function coinMult(run: DigRun): number {
    return 1 + (has(run, 'purse') ? 0.25 : 0) + (has(run, 'daredevil') ? 0.6 : 0) +
      (has(run, 'lodestone') ? 0.08 * run.relics.length : 0) + (perkOf(run).coins ?? 0) +
      D.ASSAY_STEP * host.data().gear.assay + (host.data().collectionPaid ? D.COLLECTION.coins : 0);
  }

  const coinsFor = (cracks: number): number => Math.max(0, Math.round(D.DIG_PAY * cracks * (host.data().crackAvg ?? D.CRACK_AVG_START) * host.crackWorth()));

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

  function clearFloor(run: DigRun, finisher: 'GOOD' | 'PERFECT'): void {
    const s = host.data();
    const floor = run.floor;
    const ore = D.floorOre(floor) * (1 + (has(run, 'sieve') ? 0.5 : 0) + (has(run, 'daredevil') ? 0.6 : 0));
    const gained: DigHaul = {
      coins: coinsFor(D.floorCracks(floor) * coinMult(run)),
      gems: D.floorGems(floor) * (synergy(run, 'pockets') ? 2 : 1) +
        (has(run, 'gemnose') && finisher === 'PERFECT' ? 1 : 0),
      ore: Math.round(ore),
    };
    run.haul = {
      coins: run.haul.coins + gained.coins, gems: run.haul.gems + gained.gems, ore: run.haul.ore + gained.ore,
    };
    let repair = run.boss ? D.BOSS_REPAIR : 0;
    if (has(run, 'resin') && !run.floorMisses) repair++;
    run.stability = Math.min(run.maxStability, run.stability + repair);
    s.bestFloor = Math.max(s.bestFloor, floor);
    host.grantXp(D.floorXp(floor));
    emit({ type: 'floor-clear', floor, gained, boss: run.boss });
    payMilestones(floor);
    run.offer = floor % D.RELIC_EVERY === 0 ? offerFor(run.seed, floor, run.relics, perkOf(run).luck) : [];
    run.phase = run.offer.length ? 'relic' : 'choice';
  }

  function payCollection(): void {
    const s = host.data();
    if (s.collectionPaid || s.relicsSeen.length < D.RELICS.length) return;
    s.collectionPaid = true;
    s.ore += D.COLLECTION.ore;
    host.pay(0, D.COLLECTION.gems);
    emit({ type: 'collection', label: D.COLLECTION.label });
  }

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

  const keptShare = (run: DigRun): number =>
    Math.min(1, D.BASE_KEPT + D.SATCHEL_STEP * host.data().gear.satchel + (synergy(run, 'safety') ? D.SAFETY_KEPT : 0));

  function strike(): boolean {
    const run = host.data().run;
    if (!run || run.phase !== 'floor') return false;
    if (interrupted()) resume();
    if (recover > 0 || hold > 0) return false;
    const perk = perkOf(run);
    const z = zones(run);
    const at = needle();
    const inside = (r: [number, number]): boolean => at >= r[0] && at <= r[1];
    const grade = inside(z.perfect) ? 'PERFECT' : inside(z.good) ? 'GOOD' : 'MISS';
    const first = !run.floorStrikes;
    run.strikes = (run.strikes ?? 0) + 1;
    run.floorStrikes = (run.floorStrikes ?? 0) + 1;
    recover = D.STRIKE_RECOVER;

    if (grade === 'MISS') {
      run.combo = 0;
      run.floorMisses = (run.floorMisses ?? 0) + 1;
      if (perk.guard && !run.guarded) run.guarded = true;
      else run.stability--;
      emit({ type: 'strike', grade, damage: 0, combo: 0 });
      if (run.stability <= 0) {
        if (has(run, 'wind') && !run.spent?.includes('wind')) {
          run.spent = [...(run.spent ?? []), 'wind'];
          run.stability = 1;
        } else finish(run, keptShare(run), 'collapsed');
      }
      return done();
    }

    run.combo = grade === 'PERFECT' ? run.combo + 1 : 0;
    let damage: number = grade === 'PERFECT' ? D.PERFECT_DAMAGE : D.GOOD_DAMAGE;
    if (grade === 'PERFECT') {
      damage += D.COMBO_DAMAGE * (has(run, 'echo') ? 2 : 1) * (1 + (perk.combo ?? 0)) * Math.min(D.COMBO_CAP, run.combo - 1);
      damage *= 1 + (perk.perfect ?? 0);
    }
    damage *= (1 + D.PICKS_STEP * host.data().gear.picks) * (1 + (perk.damage ?? 0));
    if (first) damage *= 1 + (perk.opener ?? 0);
    if (has(run, 'whetstone')) damage *= 1.25;
    if (first && has(run, 'flint')) damage *= 2;
    if (grade === 'PERFECT') {
      if (has(run, 'powder') && run.combo % (synergy(run, 'demolition') ? 2 : 3) === 0) damage *= 3;
      if (has(run, 'fang')) damage += run.rockMaxHp * 0.12;
      if (has(run, 'vein')) run.haul = { ...run.haul, coins: run.haul.coins + coinsFor(D.VEIN_CRACKS) };
      if (synergy(run, 'clockwork') && run.combo % 5 === 0) {
        run.stability = Math.min(run.maxStability, run.stability + 1);
      }
    } else if (D.bossFor(run.floor)?.id === 'shell') damage *= D.SHELL_GOOD_MULT;
    damage = Math.max(1, Math.round(damage));
    run.rockHp = Math.max(0, run.rockHp - damage);
    emit({ type: 'strike', grade, damage, combo: run.combo });
    if (run.rockHp <= 0) clearFloor(run, grade);
    return done();
  }

  return {
    view(): DigView {
      const s = host.data();
      const open = unlocked();
      const run = s.run;
      const boss = run && run.phase !== 'over' ? D.bossFor(run.floor) : null;
      const hammer = run && run.phase !== 'over' ? ((run.hammer ?? 'standard') as EquippedHammer) : host.equippedHammer();
      return {
        unlocked: open,
        unlockHint: open ? '' : `Crack ${D.DIG_UNLOCK_CRACKS} rocks to open the Deep Dig (${host.totalCracks()}/${D.DIG_UNLOCK_CRACKS})`,
        phase: run ? run.phase : 'idle',
        save: s,
        needCharge: D.LANTERN_CRACKS,
        maxLanterns: D.MAX_LANTERNS,
        needle: needle(),
        zones: zones(run),
        relics: D.RELICS as DigView['relics'],
        gear: D.GEAR.map((g) => ({ ...g, level: s.gear[g.id], cost: D.gearCost(g.id, s.gear[g.id]) })),
        milestones: D.MILESTONES.map((m) => ({ floor: m.floor, label: m.label, paid: s.milestones.includes(m.floor) })),
        boss: boss ? { ...boss } : null,
        combos: D.COMBOS.map((c) => ({ ...c, active: !!run && D.comboActive(c, run.relics) })),
        keptShare: run ? keptShare(run) : D.BASE_KEPT + D.SATCHEL_STEP * s.gear.satchel,
        resumeIn: hold,
        perk: { hammer, name: D.DIG_PERKS[hammer].name, text: D.DIG_PERKS[hammer].text },
        collection: {
          found: s.relicsSeen.length, total: D.RELICS.length, paid: !!s.collectionPaid, label: D.COLLECTION.label,
        },
      };
    },

    tick(dt: number): void {
      const run = host.data().run;
      if (!(dt > 0) || run?.phase !== 'floor') return;
      if (interrupted()) resume();
      lastTick = host.now();
      let d = Math.min(dt, 0.05);
      if (hold > 0) {
        const still = Math.min(hold, d);
        hold -= still;
        d -= still;
        if (d <= 0) return;
      }
      clock += d;
      recover = Math.max(0, recover - d);
      let speed = D.speedFor(run.floor) * (has(run, 'pendulum') ? 0.85 : 1);
      if (D.bossFor(run.floor)?.id === 'tremor') speed *= 1 + D.TREMOR_SWING * Math.sin(clock * D.TREMOR_RATE);
      phase = (phase + d * speed) % 1;
    },

    start(): boolean {
      const s = host.data();
      if (!unlocked() || live() || s.lanterns <= 0) return false;
      s.lanterns--;
      s.runs++;
      const hammer = host.equippedHammer();
      const stability = D.BASE_STABILITY + s.gear.rope + (D.DIG_PERKS[hammer].stability ?? 0);
      s.run = {
        seed: Math.floor(host.rng() * 0x100000000) >>> 0, floor: 1, stability, maxStability: stability,
        rockHp: 1, rockMaxHp: 1, boss: false, haul: D.emptyHaul(), relics: [], offer: [], combo: 0, phase: 'floor',
        strikes: 0, spent: [], hammer, guarded: false,
      };
      newFloor(s.run, 1);
      phase = host.rng();
      return done();
    },

    strike,
    resume,

    pickRelic(id: RelicId): boolean {
      const run = host.data().run;
      if (!run || run.phase !== 'relic' || !run.offer.includes(id)) return false;
      run.relics = [...run.relics, id];
      run.offer = [];
      run.phase = 'choice';
      if (id === 'timber') {
        run.maxStability++;
        run.stability++;
      } else if (id === 'daredevil') {
        run.maxStability = Math.max(1, run.maxStability - 1);
        run.stability = Math.min(run.stability, run.maxStability);
      }
      const s = host.data();
      if (!s.relicsSeen.includes(id)) s.relicsSeen = [...s.relicsSeen, id];
      payCollection();
      return done();
    },

    descend(): boolean {
      const run = host.data().run;
      if (!run || run.phase !== 'choice' || run.floor >= D.MAX_FLOOR) return false;
      newFloor(run, run.floor + 1);
      return done();
    },

    bank(): boolean {
      const run = host.data().run;
      if (!run || run.phase !== 'choice') return false;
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

    crack(worths?: number): void {
      const s = host.data();
      // Counted from the first rock, so the average is already the player's own when the dig opens.
      if (worths !== undefined && Number.isFinite(worths) && worths > 0) {
        const n = (s.crackSamples = (s.crackSamples ?? 0) + 1);
        const avg = s.crackAvg ?? D.CRACK_AVG_START;
        s.crackAvg = avg + (Math.min(D.CRACK_SAMPLE_CAP, worths) - avg) / Math.min(D.CRACK_AVG_WINDOW, n + 10);
      }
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
      for (const m of D.MILESTONES) if (m.hammer && s.milestones.includes(m.floor)) host.grantHammer(m.hammer);
    },

    forceBank(): void {
      const run = live();
      if (!run) return;
      finish(run, 1, 'banked');
      done();
    },
  };
}
