/**
 * The v4 rules (docs/DESIGN_V4.md): skills, level 60 and Mastery Stars, rank maximums for Power,
 * special rocks, hammer mastery, crystal stars and carrying older saves over.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CRYSTALS, getCrystal, getTier, TIERS } from '../src/data/catalog';
import { goalFor, levelRewards } from '../src/data/rewards';
import { SKILLS } from '../src/data/skills';
import { TRAITS } from '../src/data/traits';
import * as B from '../src/game/balance';
import { defaultSave, sanitizeSave } from '../src/save/storage';
import type { GeodeDebug, Rarity, RockTrait, SkillId, SkillsInfo } from '../src/shared/types';
import { COMMON, EPIC, T0, crack, isReady, setup, strike, type Harness } from './harness';

afterEach(() => vi.unstubAllGlobals());

const skill = (info: SkillsInfo, id: SkillId) => info.skills.find((s) => s.id === id)!;

/** A harness with the QA hook published. */
function rigged(save: Parameters<typeof setup>[0] = {}, rng: number = COMMON): Harness & { debug: GeodeDebug } {
  const win: { __GEODE_DEBUG__?: GeodeDebug } = {};
  vi.stubGlobal('window', win);
  const h = setup(save, rng);
  return Object.assign(h, { debug: win.__GEODE_DEBUG__! });
}

/** Every crystal of a place already found once, so no first-find gems or events. */
const found = (tier: number, times = 2): Record<string, number> =>
  Object.fromEntries(getTier(tier).crystalIds.map((id) => [id, times]));

/** Forces a trait on the waiting rock and cracks it. */
function crackTrait(h: Harness & { debug: GeodeDebug }, trait: RockTrait, grade: Parameters<typeof crack>[1] = 'PERFECT') {
  h.until(() => isReady(h.engine.view()), 5);
  h.debug.forceTrait(trait);
  return crack(h, grade).result;
}

describe('skills', () => {
  it('gives one point a level from level 2, up to the 41 that can be spent', () => {
    expect(B.SKILL_POINTS_MAX).toBe(41);
    expect(SKILLS).toHaveLength(9);
    for (const [artisanLevel, points] of [[1, 0], [2, 1], [10, 9], [42, 41], [60, 41]] as const) {
      expect(setup({ artisanLevel }).engine.skills().points, `level ${artisanLevel}`).toBe(points);
    }
  });

  it('opens the rows at levels 1, 10 and 20', () => {
    const info = setup({ artisanLevel: 9 }).engine.skills();
    expect(info.skills.filter((s) => s.canLearn).map((s) => s.id).sort()).toEqual(['keen', 'scholar', 'steady']);
    expect(skill(info, 'heavy')).toMatchObject({ canLearn: false, minLevel: 10, lockedReason: 'Reach artisan level 10' });
    expect(skill(setup({ artisanLevel: 20 }).engine.skills(), 'combo')).toMatchObject({ canLearn: true, lockedReason: null });
  });

  it('learns ranks up to the maximum, keeps them, and refuses past it', () => {
    const h = setup({ artisanLevel: 30 });
    for (let r = 1; r <= 5; r++) expect(h.engine.learnSkill('steady')).toBe(true);
    expect(h.engine.learnSkill('steady')).toBe(false);
    expect(h.of('skill-learned').at(-1)).toEqual({ type: 'skill-learned', id: 'steady', rank: 5 });
    expect(h.of('denied')).toHaveLength(1);
    expect(skill(h.engine.skills(), 'steady')).toMatchObject({ rank: 5, max: 5, next: null, canLearn: false });
    expect(h.engine.skills()).toMatchObject({ points: 24, spent: 5 });
    h.reload();
    expect(h.engine.state().skills).toEqual({ steady: 5 });
  });

  it('refuses a locked skill and a spend without points', () => {
    const h = setup({ artisanLevel: 2 });
    expect(h.engine.learnSkill('heavy')).toBe(false);
    expect(h.engine.learnSkill('keen')).toBe(true);
    expect(h.engine.learnSkill('keen')).toBe(false);
    expect(h.engine.state().skills).toEqual({ keen: 1 });
  });

  it('hands every point back for gems', () => {
    const h = setup({ artisanLevel: 12, gems: B.RESPEC_GEMS + 7, skills: { steady: 3, heavy: 2 } });
    expect(h.engine.skills().respecCost).toBe(B.RESPEC_GEMS);
    expect(h.engine.respecSkills()).toBe(true);
    expect(h.engine.state()).toMatchObject({ gems: 7, skills: {} });
    expect(h.engine.skills()).toMatchObject({ points: 11, spent: 0 });
    expect(h.of('skills-reset')).toHaveLength(1);
    expect(h.engine.respecSkills()).toBe(false); // nothing spent
    h.engine.learnSkill('steady');
    expect(h.engine.respecSkills()).toBe(false); // not enough gems
    expect(h.engine.state().skills).toEqual({ steady: 1 });
  });

  it('says what each rank does in plain words', () => {
    for (const s of SKILLS) {
      for (let r = 0; r <= s.max; r++) expect(s.effect(r)).not.toMatch(/undefined|NaN|\.\d{3}/);
      expect(new Set(Array.from({ length: s.max + 1 }, (_, r) => s.effect(r))).size).toBe(s.max + 1);
    }
    expect(skill(setup({ artisanLevel: 20 }).engine.skills(), 'hunter').next).toBe(`A chest every ${B.CHEST_EVERY - B.HUNTER_STEP} cracks`);
  });

  it('Steady Hand widens the Perfect zone', () => {
    const plain = setup({ artisanLevel: 30 }).engine.view().zones.perfectHalf;
    const steady = setup({ artisanLevel: 30, skills: { steady: 5 } }).engine.view().zones.perfectHalf;
    expect(steady).toBeCloseTo(plain * 1.2);
  });

  it('Heavy Blow pays Perfect and Jackpot more, Good the same', () => {
    const pay = (rank: number, grade: 'GOOD' | 'PERFECT'): number =>
      crack(setup({ artisanLevel: 30, discovered: found(1), skills: { heavy: rank } }), grade).result.coins;
    expect(pay(5, 'GOOD')).toBe(pay(0, 'GOOD'));
    expect(pay(5, 'PERFECT') / pay(0, 'PERFECT')).toBeCloseTo(1.2, 1);
  });

  it('Combo Master adds to what a streak pays, from 10, 12 and 14 in a row', () => {
    const more = (n: number, r: number): number => Math.round((B.streakMult(n, r) - B.streakMult(n)) * 100) / 100;
    expect([7, 9, 10, 12, 14, 40, 60].map((n) => more(n, 3))).toEqual([0, 0, 0.25, 0.5, 0.75, 0.75, 0.75]);
    expect(more(40, 1)).toBe(0.25);
  });

  it('Keen Eye finds golden geodes more often', () => {
    expect(B.goldenChance(5)).toBeCloseTo(B.GOLDEN_CHANCE * 1.5);
    // a roll just above the plain chance is golden only with the skill
    const roll = B.GOLDEN_CHANCE * 1.2;
    const gold = (keen: number): boolean =>
      setup({ artisanLevel: 30, rockCount: 20, skills: { keen } }, roll).engine.view().geode.isGolden;
    expect(gold(0)).toBe(false);
    expect(gold(5)).toBe(true);
  });

  it('Appraiser pays repeat crystals a bonus, not first finds', () => {
    const pay = (rank: number, discovered: Record<string, number>): number =>
      crack(setup({ artisanLevel: 30, discovered, skills: { appraiser: rank } }), 'PERFECT').result.coins;
    expect(pay(5, {})).toBe(pay(0, {}));
    expect(pay(5, found(1)) / pay(0, found(1))).toBeCloseTo(1.15, 1);
  });

  it('Treasure Hunter fills chests sooner', () => {
    const h = setup({ artisanLevel: 30, skills: { hunter: 5 }, chestCharge: B.chestNeed(5) - 1 });
    expect(B.chestNeed(5)).toBe(45);
    expect(h.engine.chest()).toMatchObject({ ready: 0, charge: 44, need: 45 });
    crack(h);
    expect(h.engine.chest()).toMatchObject({ ready: 1, charge: 0, need: 45 });
  });

  it('never shows an over-full chest meter after learning Treasure Hunter', () => {
    const h = setup({ artisanLevel: 30, chestCharge: B.CHEST_EVERY - 1 });
    h.engine.learnSkill('hunter');
    const c = h.engine.chest();
    expect(c.charge).toBe(c.need - 1);
    crack(h);
    expect(h.engine.chest().ready).toBe(1);
  });

  it('Scholar adds XP, keeping the fractions', () => {
    const h = setup({ artisanLevel: 30, skills: { scholar: 1 } });
    for (let i = 0; i < 5; i++) crack(h, 'GOOD');
    expect(h.engine.state().artisanXp).toBe(Math.floor(5 * B.GRADE_XP.GOOD * (1 + B.SCHOLAR_STEP)));
  });

  it('Fever Heart makes Gold Fever last longer', () => {
    const h = setup({ artisanLevel: 30, skills: { fever: 5 }, feverCharge: B.FEVER_EVERY - 1 });
    crack(h);
    h.until(() => h.engine.view().feverActive, 5);
    expect(h.of('fever-start')[0]!.duration).toBeCloseTo(B.FEVER_DURATION + 3);
    expect(h.engine.view().feverDuration).toBeCloseTo(B.FEVER_DURATION + 3);
    h.step(B.FEVER_DURATION + 1);
    expect(h.engine.view().feverActive).toBe(true);
  });

  it('Buddy Trainer makes buddies chip faster', () => {
    const h = setup({ artisanLevel: 30, chiselLevel: 5, skills: { trainer: 3 } });
    expect(h.engine.view().chiselInterval).toBeCloseTo(B.chiselInterval(5) * 0.7);
  });

  it('keeps skills, stars and hammer mastery through a prestige', () => {
    const h = setup({
      artisanLevel: 30, unlockedTier: 6, lifetimeCoins: 1e12, skills: { heavy: 2 }, hammerCracks: { standard: 60 },
      masteryStars: 3, hammerLevel: 70, powerCredit: 20,
    });
    expect(h.engine.prestige()).toBe(true);
    expect(h.engine.state()).toMatchObject({
      skills: { heavy: 2 }, hammerCracks: { standard: 60 }, masteryStars: 3, hammerLevel: 1, powerCredit: 0,
    });
  });
});

describe('level 60 and Mastery Stars', () => {
  it('stops at level 60 and turns further XP into stars worth 1% each', () => {
    const h = rigged({ artisanLevel: 59 });
    h.debug.grantXp(B.xpForLevel(59) + 2 * B.xpForLevel(60) + 7);
    expect(h.engine.state()).toMatchObject({ artisanLevel: 60, masteryStars: 2, artisanXp: 7 });
    expect(h.of('level-up')).toHaveLength(1);
    expect(h.of('mastery-star')).toEqual([{ type: 'mastery-star', stars: 2 }]);
    expect(h.engine.coinMultiplier()).toBeCloseTo(1.02);
    expect(h.engine.levelRoad()).toMatchObject({ level: 60, maxLevel: 60, masteryStars: 2, xp: 7, xpNeeded: B.xpForLevel(60) });
    h.debug.grantXp(1e12);
    expect(h.engine.state().artisanLevel).toBe(60);
    expect(h.engine.state().masteryStars).toBeGreaterThan(1e7);
  });

  it('has rewards to claim up to 60 and none after', () => {
    const h = setup({ artisanLevel: 60 });
    expect(h.engine.levelRoad().claimable).toHaveLength(59);
    for (const level of h.engine.levelRoad().claimable) expect(h.engine.claimLevel(level)!.length).toBeGreaterThan(0);
    expect(h.engine.claimLevel(61)).toBeNull();
    for (let level = 41; level <= 60; level++) expect(levelRewards(level).length).toBeGreaterThan(0);
  });
});

describe('rank maximums', () => {
  it('raises the Power maximum every rank and lifts it at level 40', () => {
    expect([1, 5, 10, 15, 20, 25, 30, 35].map(B.powerCap)).toEqual([15, 28, 45, 60, 85, 120, 150, 200]);
    expect(B.powerCap(4)).toBe(15);
    expect(B.powerCap(40)).toBe(Infinity);
  });

  it('sells no Power past the maximum until the level rises', () => {
    const h = rigged({ coins: 1e15, hammerLevel: 14 });
    expect(h.engine.upgradeLimit('hammer')).toEqual({ cap: 15, rankCap: true, nextCapLevel: 5 });
    expect(h.engine.buyHammer()).toBe(true);
    expect(h.engine.buyHammer()).toBe(false);
    expect(h.engine.state().hammerLevel).toBe(15);
    h.debug.grantXp(1600); // levels 1 to 5
    expect(h.engine.state().artisanLevel).toBeGreaterThanOrEqual(5);
    expect(h.engine.upgradeLimit('hammer').cap).toBe(28);
    expect(h.engine.buyHammer()).toBe(true);
  });

  it('keeps the final maximums of Fortune and Buddy, and none for Power from level 40', () => {
    const h = setup({ artisanLevel: 40 });
    expect(h.engine.upgradeLimit('hammer')).toEqual({ cap: Infinity, rankCap: false, nextCapLevel: null });
    expect(h.engine.upgradeLimit('luck')).toEqual({ cap: B.LUCK_MAX, rankCap: false, nextCapLevel: null });
    expect(h.engine.upgradeLimit('chisel')).toEqual({ cap: B.CHISEL_MAX, rankCap: false, nextCapLevel: null });
  });

  it('keeps Power above the maximum and names the level that raises it', () => {
    const h = setup({ artisanLevel: 6, hammerLevel: 48, coins: 1e15 });
    expect(h.engine.upgradeLimit('hammer')).toEqual({ cap: 48, rankCap: true, nextCapLevel: 15 });
    expect(h.engine.buyHammer()).toBe(false);
  });

  it('pays gifted Power levels past the maximum as the coins they would cost', () => {
    const h = setup({ artisanLevel: 5, hammerLevel: 27 });
    const paid = h.engine.claimLevel(5)!; // +2 Power, room for one
    expect(paid).toEqual([{ kind: 'power', amount: 1 }, { kind: 'coins', amount: B.hammerCost(28) }]);
    expect(h.engine.state()).toMatchObject({ hammerLevel: 28, coins: B.hammerCost(28) });
  });

  it('hands out no "buy an upgrade" goal while everything is at its maximum', () => {
    let index = 0;
    while (goalFor(index, 1).type !== 'upgrade') index++;
    const h = setup({
      hammerLevel: 15, luckLevel: B.LUCK_MAX, chiselLevel: B.CHISEL_MAX,
      goals: [], nextGoalIndex: index,
    });
    expect(h.engine.goals().map((g) => g.def.type)).not.toContain('upgrade');
  });
});

describe('special rocks', () => {
  it('turns up about one rock in nine, only from its place on', () => {
    expect(B.TRAIT_CHANCE).toBeCloseTo(1 / 9);
    expect([1, 2, 3, 4, 5].map((t) => B.traitsAt(t).length)).toEqual([1, 1, 2, 3, 4]);
    for (const t of Object.values(TRAITS)) {
      expect(t.place).toBe(B.TRAIT_PLACE[t.id]);
      expect(t.tipId.length).toBeLessThanOrEqual(40);
      expect(t.tip).toBeTruthy();
    }
    expect(setup({ tips: [] }, 0.05).engine.view().geode.trait).toBeNull(); // none at Riverbank before the first is met
    expect(setup({}, 0.05).engine.view().geode.trait).toBe('studded');
    expect(setup({ unlockedTier: 8, selectedTier: 8 }, 0.05).engine.view().geode.trait).toBe('studded');
  });

  it('matches the odds over many rocks, and is never Mega, golden or in the tutorial', () => {
    let seed = 1;
    const h = setup({ unlockedTier: 8, selectedTier: 8 });
    Object.defineProperty(h, 'rng', { get: () => (seed = (seed * 16807) % 2147483647) / 2147483647 });
    let special = 0;
    let rocks = 0;
    let spawns = h.of('spawn').length;
    while (rocks < 400) {
      crack(h, 'GOOD');
      h.until(() => h.of('spawn').length > spawns, 30);
      const { geode } = h.of('spawn')[spawns]!;
      spawns = h.of('spawn').length;
      rocks++;
      if (!geode.trait) continue;
      special++;
      expect(geode.isMega || geode.isGolden).toBe(false);
      expect(geode.twinCrystalId !== null).toBe(geode.trait === 'twin');
      expect(geode.twinCrystalId).not.toBe(geode.crystalId);
      expect(geode.hitsNeeded).toBe(geode.trait === 'armored' ? 2 : 1);
    }
    expect(special / rocks).toBeGreaterThan(0.05);
    expect(special / rocks).toBeLessThan(0.16);
    const lesson = setup({ unlockedTier: 8, selectedTier: 8, tutorial: 0 }, 0.05);
    expect(lesson.engine.view().geode.trait).toBeNull();
  });

  it('hands every new player a gem-studded rock around crack 16, never a Mega one', () => {
    const h = setup({ tips: [] });
    const seen: Array<{ crack: number; trait: RockTrait | null; mega: boolean }> = [];
    for (let i = 1; i <= 30; i++) {
      h.until(() => isReady(h.engine.view()), 5);
      const g = h.engine.view().geode;
      seen.push({ crack: i, trait: g.trait, mega: g.isMega });
      crack(h, 'GOOD');
    }
    const special = seen.filter((s) => s.trait);
    expect(special).toEqual([{ crack: 16, trait: 'studded', mega: false }]);
    expect(h.engine.state().tips).toContain(B.STUDDED_INTRO_DONE);
    expect(h.of('split').find((e) => e.result.trait)!.result.traitGems).toBeGreaterThan(0);
  });

  it('waits past a Mega rock, the lesson and a reload until the gem rock has been cracked', () => {
    const mega = setup({ tips: [], totalCracks: 15, rockCount: B.MEGA_EVERY - 1 });
    expect(mega.engine.view().geode).toMatchObject({ isMega: true, trait: null });
    crack(mega, 'GOOD');
    mega.until(() => isReady(mega.engine.view()), 5);
    expect(mega.engine.view().geode).toMatchObject({ trait: 'studded', isMega: false, isGolden: false });
    mega.engine.flush();
    mega.reload();
    expect(mega.engine.view().geode.trait).toBe('studded');
    expect(setup({ tips: [], totalCracks: 20, tutorial: 3 }).engine.view().geode.trait).toBeNull();
    expect(setup({ tips: [], totalCracks: 14 }).engine.view().geode.trait).toBeNull();
    // golden would be rolled here, but the gem rock takes the turn
    expect(setup({ tips: [], totalCracks: 15, rockCount: 16 }, 0.001).engine.view().geode).toMatchObject({ trait: 'studded', isGolden: false });
  });

  it('volatile: the needle sweeps faster while it waits', () => {
    const travel = (trait: RockTrait | null): number => {
      const h = rigged();
      h.until(() => isReady(h.engine.view()), 5);
      if (trait) h.debug.forceTrait(trait);
      const from = h.engine.view().needle;
      h.step(0.2, 0.05);
      return Math.abs(h.engine.view().needle - from);
    };
    expect(travel('volatile') / travel(null)).toBeCloseTo(B.VOLATILE_SPEED, 1);
    expect(TRAITS.volatile.rule).toContain('Faster pointer');
    expect(TRAITS.volatile.tip).toContain('faster');
  });

  it('can be forced by the QA hook', () => {
    const h = rigged();
    for (const trait of ['studded', 'volatile', 'armored', 'twin'] as const) {
      h.debug.forceTrait(trait);
      expect(h.engine.view().geode).toMatchObject({ trait, isMega: false, isGolden: false, hitsNeeded: trait === 'armored' ? 2 : 1 });
    }
    h.debug.forceMega();
    expect(h.engine.view().geode).toMatchObject({ trait: null, twinCrystalId: null, isMega: true });
  });

  it('gem-studded: Good or better drops 1 to 3 gems, a Miss none', () => {
    const h = rigged({ discovered: found(1) });
    for (const grade of ['GOOD', 'PERFECT'] as const) {
      const before = h.engine.state().gems;
      const result = crackTrait(h, 'studded', grade);
      expect(result.traitGems).toBeGreaterThanOrEqual(1);
      expect(result.traitGems).toBeLessThanOrEqual(3);
      expect(result.gems).toBe(result.traitGems);
      expect(h.engine.state().gems).toBe(before + result.traitGems);
    }
    expect(crackTrait(h, 'studded', 'MISS').traitGems).toBe(0);
  });

  it.each([['PERFECT', 3], ['GOOD', 1], ['MISS', 0.5]] as const)('volatile: a %s pays x%f', (grade, mult) => {
    // enough Power that rounding to whole coins does not blur the ratio
    const save = { discovered: found(1), hammerLevel: 15 };
    const plain = crack(rigged(save), grade).result.coins;
    const volatile = crackTrait(rigged(save), 'volatile', grade).coins;
    expect(volatile / plain).toBeCloseTo(mult, 1);
  });

  it('armored: the first hit breaks the armour, the second opens it for 2.5x', () => {
    const plain = crack(rigged({ discovered: found(1) }), 'GOOD').result.coins;
    const h = rigged({ discovered: found(1) });
    h.debug.forceTrait('armored');
    const first = strike(h, 'GOOD');
    expect(first).toMatchObject({ hit: 1, hitsNeeded: 2, isMega: false });
    expect(h.of('split')).toHaveLength(0);
    strike(h, 'GOOD');
    h.until(() => h.of('split').length === 1, 2);
    expect(h.of('split')[0]!.result).toMatchObject({ trait: 'armored', coins: plain * 2.5 });
    expect(h.engine.state().totalCracks).toBe(1);
    expect(h.engine.state().artisanXp).toBe(2 * B.GRADE_XP.GOOD);
  });

  it('twin: two crystals are found and both paid', () => {
    const h = rigged();
    const result = crackTrait(h, 'twin', 'GOOD');
    const [a, b] = [getCrystal(result.crystalId), getCrystal(result.twinCrystalId!)];
    expect(a.id).not.toBe(b.id);
    expect([result.isNewCrystal, result.isNewTwin]).toEqual([true, true]);
    expect(h.of('new-crystal').map((e) => e.crystalId)).toEqual([a.id, b.id]);
    expect(h.engine.state().discovered).toEqual({ [a.id]: 1, [b.id]: 1 });
    const one = crack(rigged(), 'GOOD').result.coins;
    const sum = (B.RARITY_MULT[a.rarity] + B.RARITY_MULT[b.rarity]) / B.RARITY_MULT.COMMON;
    expect(result.coins / one).toBeCloseTo(sum * result.patternBonus, 1); // two greens are harder, and pay more
  });

  it.each(['COMMON', 'RARE', 'EPIC', 'MYTHIC'] as const)('twin: a %s shell still holds two different crystals', (rarity: Rarity) => {
    for (const rng of [0.001, 0.02, 0.3, 0.6, 0.999]) {
      const h = rigged({ unlockedTier: 5, selectedTier: 5 });
      h.rng = rng;
      h.debug.forceRarity(rarity);
      h.debug.forceTrait('twin');
      const g = h.engine.view().geode;
      expect(g.twinCrystalId).not.toBe(g.crystalId);
      expect(getCrystal(g.twinCrystalId!).tier).toBe(5);
    }
  });

  it('keeps its trait when the place changes, unless the place does not know it', () => {
    const h = rigged({ unlockedTier: 6, selectedTier: 6 });
    h.debug.forceTrait('twin');
    h.engine.selectTier(5);
    const g = h.engine.view().geode;
    expect(g).toMatchObject({ trait: 'twin', tier: 5 });
    expect(getCrystal(g.twinCrystalId!).tier).toBe(5);
    h.engine.selectTier(4);
    expect(h.engine.view().geode).toMatchObject({ trait: null, twinCrystalId: null, hitsNeeded: 1 });
    h.debug.forceTrait('armored');
    h.engine.selectTier(2);
    expect(h.engine.view().geode).toMatchObject({ trait: null, hitsNeeded: 1 });
  });
});

describe('hammer mastery', () => {
  it('counts cracks with the hammer in hand and pays 2% a level', () => {
    const h = setup({ ownedHammers: ['guard'], equippedHammer: 'guard', hammerCracks: { guard: 49 } });
    expect(h.engine.hammerMastery('guard')).toEqual({ level: 0, max: 5, cracks: 49, need: 50, bonus: 0 });
    crack(h, 'GOOD');
    expect(h.of('hammer-mastery')).toEqual([{ type: 'hammer-mastery', id: 'guard', level: 1 }]);
    expect(h.engine.hammerMastery('guard')).toEqual({ level: 1, max: 5, cracks: 50, need: 150, bonus: 0.02 });
    expect(h.engine.hammerMastery('standard')).toMatchObject({ level: 0, cracks: 0 });
    const starred = 1 + B.CRYSTAL_STAR_BONUS;
    expect(h.engine.coinMultiplier()).toBeCloseTo(1.02 * starred);
    h.engine.equipHammer('standard');
    expect(h.engine.coinMultiplier()).toBeCloseTo(starred);
  });

  it('ends at level 5', () => {
    const h = setup({ hammerCracks: { standard: 9999 } });
    expect(h.engine.hammerMastery('standard')).toEqual({ level: 5, max: 5, cracks: 9999, need: null, bonus: 0.1 });
    expect(h.engine.coinMultiplier()).toBeCloseTo(1.1);
  });
});

describe('crystal stars', () => {
  it('awards bronze, silver and gold at 1, 5 and 25 finds, each +0.1% coins', () => {
    expect([0, 1, 4, 5, 24, 25, 99].map(B.crystalStarsFor)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    const h = setup({ discovered: { 'chalk-quartz': 4, 'pebble-agate': 24 } });
    expect(h.engine.crystalStars('chalk-quartz')).toBe(1);
    expect(h.engine.crystalStars('milky-opal')).toBe(0);
    expect(h.engine.coinMultiplier()).toBeCloseTo(1.003);
    const id = crack(h, 'GOOD').result.crystalId;
    const stars = id === 'chalk-quartz' ? 2 : 3;
    expect(h.of('crystal-star')).toEqual([{ type: 'crystal-star', crystalId: id, stars }]);
    expect(h.engine.coinMultiplier()).toBeCloseTo(1.004);
  });

  it('adds 0.3% a crystal with the whole collection in gold', () => {
    const h = setup({ discovered: Object.fromEntries(CRYSTALS.map((c) => [c.id, 25])) });
    expect(h.engine.coinMultiplier()).toBeCloseTo(1 + CRYSTALS.length * 0.003);
  });
});

describe('saves from before v4', () => {
  /** What a v3 game stored: today's save without any of the v4 fields. */
  const v3 = (patch: Record<string, unknown> = {}): Record<string, unknown> => {
    const { skills, hammerCracks, masteryStars, powerCredit, ...old } = defaultSave(T0);
    return { ...old, totalCracks: 9000, tutorial: 99, ...patch };
  };

  it('keeps everything, with empty v4 fields', () => {
    const old = v3({ coins: 5e9, gems: 77, hammerLevel: 9, luckLevel: 20, chiselLevel: 12, artisanLevel: 22, artisanXp: 900, unlockedTier: 6 });
    const s = sanitizeSave(old, T0);
    // Buddy level 12 had shown three of the old forms: all of them are friends now
    expect(Object.keys(s.buddies.owned)).toEqual(['pip', 'sprocket', 'golem']);
    expect(s).toEqual({ ...old, buddies: s.buddies, skills: {}, hammerCracks: {}, masteryStars: 0, powerCredit: 0 });
  });

  it('keeps every Power level at about the price the next one had before', () => {
    for (const level of [20, 40, 60, 90, 147, 222, 400]) {
      const s = sanitizeSave(v3({ hammerLevel: level }), T0);
      expect(s.hammerLevel).toBe(level);
      // v3 asked 300 x 1.23 a level to 60, then x1.075
      const was = 300 * 1.23 ** (Math.min(level, 60) - 1) * 1.075 ** Math.max(0, level - 60);
      const now = B.hammerCost(level - s.powerCredit);
      expect(now, `level ${level}`).toBeLessThanOrEqual(was * 1.1);
      if (s.powerCredit > 0) expect(now, `level ${level}`).toBeGreaterThan(was * 0.4);
      // and reading it again changes nothing
      expect(sanitizeSave(s, T0)).toEqual(s);
    }
  });

  it('counts the maximum from the carried levels, so a veteran can still buy', () => {
    const credit = B.legacyPowerCredit(110);
    const h = setup({ artisanLevel: 33, hammerLevel: 110, powerCredit: credit, coins: 1e15 });
    expect(h.engine.upgradeLimit('hammer')).toEqual({ cap: Math.max(110, 150 + credit), rankCap: true, nextCapLevel: 35 });
    expect(h.engine.costs().hammer).toBe(B.hammerCost(110 - credit));
  });

  it('turns levels past 60 into Mastery Stars and pays the gifts not yet claimed', () => {
    const claimed = Array.from({ length: 63 }, (_, i) => i + 2); // 2..64
    const s = sanitizeSave(v3({ artisanLevel: 70, artisanXp: 11_000, gems: 5, chestsReady: 1, claimedLevels: claimed }), T0);
    expect(s.artisanLevel).toBe(60);
    expect(s.masteryStars).toBe(10);
    expect(s.artisanXp).toBeLessThan(B.xpForLevel(60));
    expect(s.claimedLevels.at(-1)).toBe(60);
    // 65 and 70 gave 30 gems and 2 chests, 66 to 69 gave 20 gems
    expect(s.gems).toBe(5 + 2 * 30 + 4 * 20);
    expect(s.chestsReady).toBe(1 + 4);
    expect(sanitizeSave(s, T0)).toEqual(s);
  });

  it('leaves levels 41 to 60 that were not claimed waiting on the new road', () => {
    const s = sanitizeSave(v3({ artisanLevel: 48, claimedLevels: [2, 3, 41] }), T0);
    expect(s).toMatchObject({ artisanLevel: 48, masteryStars: 0, claimedLevels: [2, 3, 41] });
  });
});

describe('sanitising the v4 fields', () => {
  it('drops unknown, locked and junk skill ranks', () => {
    expect(sanitizeSave({ artisanLevel: 15, skills: { steady: 9, heavy: 2, combo: 2, bogus: 3, keen: -1, scholar: 'x' } }, T0).skills)
      .toEqual({ steady: 5, heavy: 2 });
    expect(sanitizeSave({ skills: 7 }, T0).skills).toEqual({});
  });

  it('hands back skills that cost more points than the level gave', () => {
    expect(sanitizeSave({ artisanLevel: 4, skills: { steady: 3 } }, T0).skills).toEqual({ steady: 3 });
    expect(sanitizeSave({ artisanLevel: 3, skills: { steady: 3 } }, T0).skills).toEqual({});
  });

  it('keeps only real hammers and whole, positive counts', () => {
    expect(sanitizeSave({ hammerCracks: { standard: 12.7, cosmic: -3, fever: 'no', anvil: 9, prism: 4 } }, T0).hammerCracks)
      .toEqual({ standard: 12, prism: 4 });
    expect(sanitizeSave({ masteryStars: -2, powerCredit: 99, hammerLevel: 5, skills: {} }, T0))
      .toMatchObject({ masteryStars: 0, powerCredit: 4 });
  });

  it('starts over clean', () => {
    const h = setup({ artisanLevel: 30, skills: { steady: 2 }, hammerCracks: { standard: 80 }, masteryStars: 4 }, EPIC);
    h.engine.resetSave();
    expect(h.engine.state()).toMatchObject({ skills: {}, hammerCracks: {}, masteryStars: 0, powerCredit: 0 });
  });
});

describe('place prices', () => {
  it('still rise from place to place', () => {
    const costs = TIERS.map((t) => t.unlockCost);
    expect([...costs].sort((a, b) => a - b)).toEqual(costs);
  });
});
