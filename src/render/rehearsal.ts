/**
 * The break, played through in secret while the rock still waits. Everything a break draws comes
 * from small pictures painted once and kept; the first break of a colour used to paint a dozen of
 * them inside the very frame of the impact. Here the real drawing code runs ahead of time on a
 * context that draws nothing, so whatever it will ask for is made now, a little each frame, in the
 * order the break shows it.
 */
import type { Stage } from '../shared/layout';
import { SPAWN_TIME } from '../game/balance';
import { warmMeter } from '../game/timingBar';
import { getCrystal, getTier } from '../data/catalog';
import { RARITY_COLOR } from '../shared/theme';
import type { BreakStyle, GameEvent, GeodeDrawOptions, HammerVisual, HitGrade, Layout, Rarity, RenderView } from '../shared/types';
import { drawSkinImpact, drawStageHammer, wornSkin } from '../vault/skinArt';
import { CHIP_DUST, CHIP_SHADES } from './bgChips';
import { drawCat } from './bgCritters';
import { drawBuddy } from './buddyArt';
import { oldLead } from './buddyStage';
import { drawMoodBack, drawMoodEdges } from './fxAtmosphere';
import { warmBanner } from './fxBanner';
import { drawBreakBack, drawBreakFront, drawExit } from './fxBreak';
import { celebrate, onBreak, onImpact, type Scene } from './fxCelebrations';
import {
  drawHero, paintFind, shellLeft, soft, drawRevealDim, drawRevealFront, drawRevealPlate, drawRevealRays, revealColor, splitHold,
  stepAt, drawFindShade, type Reveal,
} from './fxReveal';
import { warmGrades } from './fxGrade';
import { warmPay } from './fxPay';
import { warmWords } from './fxShowcase';
import { shade } from './fxMath';
import { STONE_KINDS, stoneRow } from './fxImpact';
import { flareSprite, glowSprite, shaftSprite } from './fxSprites';
import { drawGeodeBack, drawGeodeCore, drawGeodeFront, setStrain } from './geodeRenderer';
import { shellName } from './geodeSprites';
import { clamp, hasPainted, rationed, type Ctx } from './geodeUtil';
import { rehearsedSteps } from './rehearse';
import { sprite } from './sprites';
import type { Headline } from './fxHeadline';
import { Vfx } from './vfx';

export { rehearse } from './rehearse';

/** One big picture a frame, or this many pixels of small ones. */
const RATION = 24_000;
/** Time a frame may spend replaying parts whose pictures are all there already. */
const FREE_MS = 1.2;

const nothing = (): void => {};
/** What may drop next. */
const NEXT = ['COMMON', 'RARE', 'EPIC', 'GOLDEN', 'MYTHIC'] as const;

/** Lights of what stirs round a waiting rock, a hot streak and a fever: see rockLife() and ambience() in renderer.ts. */
const IDLE_GLOWS = [
  '#FF6A1F', '#FFF0A0', '#FF8AD0', '#6FD6FF', '#FFA21F', '#FF8A1F', '#FFB02E', '#FFD24A', '#FF7A2F', '#FF8A1A', '#FFE070', '#FFB54A',
] as const;

/** A context with real state and measurements that puts no pixel anywhere. */
export function silentContext(): Ctx | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const mute = ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'clip'] as const;
  for (const name of mute) (ctx as unknown as Record<string, unknown>)[name] = nothing;
  return ctx;
}

export class Rehearsal {
  private readonly ctx = silentContext();
  private readonly vfx = new Vfx();
  private key = '';
  private steps: Array<() => void> = [];
  private at = 0;
  private spoken = false;
  private rock = NaN;
  private planned = true;
  /** The same for the rocks that may drop next: they wait until the title has gone, and with it its pictures. */
  private later: Array<() => void> = [];
  private laterKey = '';
  private early = false;
  /** The skin whose habits have been played through. */
  private known: string | null = null;

  /** `headline` is the live one: its canvas and its letters are warmed while it has nothing to say. */
  constructor(private readonly headline: Headline) {}

  /** Everything the waiting rock's break needs is painted. */
  get done(): boolean {
    return this.planned && this.at >= this.steps.length && (this.early || this.later.length === 0);
  }

  /**
   * Call once a frame while a rock waits. `live` describes it as it is being drawn. `early`: it has not
   * dropped yet, because the title still covers the bench.
   */
  tick(view: RenderView, live: GeodeDrawOptions, stage: Stage, layout: Layout, visual: HammerVisual, calm: boolean, early = false): void {
    const g = view.geode;
    this.early = early;
    if (this.ctx && g.id !== this.rock) {
      this.rock = g.id;
      this.planned = false;
    }
    // begin once the rock has landed: a quick player breaks it well under a second later
    if (!this.ctx || live.splitAge !== null || (!early && live.spawnAge < SPAWN_TIME * 0.5)) return;
    if (live.hitAge !== null && live.hitAge < 0.4) return;
    const key = [
      g.id, g.shine, g.crystalId, g.twinCrystalId, g.rarity, g.hidden, g.isGolden, g.trait, g.stars, live.r, layout.dpr, layout.width, layout.height,
      visual, wornSkin(), view.streak >= 3, view.buddyForm, view.buddyCount,
      // art that arrives later is cut up later: play it through once more
      sprite(shellName(g.tier, g.rarity, g.isGolden)) !== null, sprite(shellName(g.tier, g.hidden ?? g.rarity, g.isGolden)) !== null, sprite(`crystal/${g.crystalId}`) !== null,
      // (his own parts are only copied: nothing to paint ahead)
      ...(oldLead() ? ['blink', 'strike'].map((pose) => sprite(`buddy/${view.buddyForm}-${pose}`) !== null) : []),
      sprite('workshop/cat-paw') !== null, sprite('workshop/cat-happy') !== null,
    ].join();
    if (key !== this.key) {
      this.key = key;
      this.planned = true;
      this.at = 0;
      this.steps = this.plan(view, live, stage, layout, visual, calm);
    }
    if (!early) {
      const next = [g.id, stage.geode.r, layout.dpr, ...NEXT.map((look) => sprite(shellName(g.tier, look === 'GOLDEN' ? 'COMMON' : look, look === 'GOLDEN')) !== null)].join();
      if (next !== this.laterKey) {
        this.laterKey = next;
        this.later = this.nextRocks(live, stage);
      }
    }
    const start = performance.now();
    while (this.at < this.steps.length || (!early && this.later.length > 0)) {
      let painted = false;
      const own = this.at < this.steps.length;
      const step = own ? this.steps[this.at]! : this.later[0]!;
      const through = rationed(RATION, () => {
        this.reset(layout.dpr);
        try {
          step();
        } finally {
          painted = hasPainted();
        }
      });
      if (through && own) this.at++;
      else if (through) this.later.shift();
      if (painted || performance.now() - start > FREE_MS) return;
    }
    this.steps.length = this.at = 0;
  }

  /** A step may be cut short with states still saved: setting the size clears them all. */
  private reset(dpr: number): void {
    this.ctx!.canvas.width = 1;
    this.ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.vfx.clear();
  }

  private clearThroat(layout: Layout): void {
    if (this.spoken || this.headline.busy) return;
    this.spoken = true;
    for (const [text, tone] of [['PERFECT!', 'perfect'], ['GOOD', 'good']] as const) {
      this.headline.show({ text, tone, size: 40, prio: 0, sub: 'x1.25', splash: '#12A366' });
      this.headline.draw(this.ctx!, 100, 100, layout.width, 60, layout.width, layout.dpr);
      this.headline.clear();
    }
  }

  private plan(
    view: RenderView, live: GeodeDrawOptions, stage: Stage, layout: Layout, visual: HammerVisual, calm: boolean,
  ): Array<() => void> {
    const ctx = this.ctx!;
    const vfx = this.vfx;
    const g = view.geode;
    const crystal = getCrystal(g.crystalId);
    const { x, y } = stage.hammer.impact;
    const r = stage.geode.r;
    const rarity = g.hidden ?? g.rarity;
    const reveal = (miss: boolean, style: BreakStyle, shine: boolean): Reveal => ({
      rarity, golden: g.isGolden, miss, hold: splitHold(rarity, g.isGolden, false, false, !!g.hidden, shine, g.isMega), seed: g.seed, crystal,
      twin: g.twinCrystalId ? getCrystal(g.twinCrystalId) : null, style, from: g.hidden ? g.rarity : null, quality: 3, grams: 888,
      best: false, rock: live, mega: g.isMega, isNew: true, newTwin: !!g.twinCrystalId, collected: 8, mirror: false, tilt: 0, radiant: shine, newRadiant: shine, life: 9, settle: 0,
    });
    const scene: Scene = {
      vfx, stage, layout, reduced: calm, lean: false, inFever: false, tier: g.tier, rarity, trait: g.trait, boost: false,
      last: { auto: false, fever: false, golden: g.isGolden, wait: 0, twin: null }, note: '', needleX: x, opening: false,
      hammerHead: () => ({ x, y }), spinHammer: nothing, cheer: nothing, pokeBuddy: nothing, shake: nothing, hitStop: nothing, punch: nothing,
    };
    const hitsNeeded = Math.max(1, g.hitsNeeded);
    const blow = (grade: HitGrade, hit = hitsNeeded, streak = 1): void => {
      const e: Extract<GameEvent, { type: 'impact' }> = {
        type: 'impact', grade, hit, hitsNeeded, streak, isAuto: false, isMega: g.isMega,
      };
      onImpact(scene, e);
      vfx.rehearse(ctx);
    };
    const burst = (grade: HitGrade): void => {
      onBreak(scene, {
        type: 'split',
        result: {
          grade, tier: g.tier, crystalId: g.crystalId, rarity, coins: 0, gems: 0, isMega: g.isMega, isAuto: false,
          isNewCrystal: true, streak: 1, fever: false, trait: g.trait, twinCrystalId: g.twinCrystalId,
          traitGems: g.trait === 'studded' ? 2 : 0, isNewTwin: false, radiant: false, isNewRadiant: false,
          look: g.look, size: 1, quality: 0, isBest: false, jumpedFrom: null, patternBonus: g.patternBonus, showTime: 1,
        },
      });
      vfx.rehearse(ctx);
    };
    /** What a break can bring with it: it is told in the same second, by the same code. */
    const news: GameEvent[] = [
      { type: 'goal-done', slot: 0 },
      { type: 'level-up', level: view.artisanLevel + 1 },
      { type: 'chest-ready', ready: 1 },
      { type: 'new-crystal', crystalId: g.crystalId },
      { type: 'crystal-star', crystalId: g.crystalId, stars: 2 },
      { type: 'streak-saved' },
      { type: 'fever-start', duration: 1 },
      { type: 'hammer-mastery', id: view.equippedHammer, level: 1 },
      { type: 'mastery-star', stars: 1 },
      { type: 'shelf-complete', tier: g.tier },
      { type: 'buddy-chip', chips: 1, max: 1, bonus: 0 },
    ];
    const tell = (e: GameEvent): void => {
      celebrate(scene, e);
      vfx.rehearse(ctx);
    };
    const hammer = (electric: number): void => drawStageHammer(ctx, visual, {
      x, y, angle: 0, length: stage.hammer.length, squash: 0.9, stretch: 1, flash: 1, electric,
    }, 1);
    /** The whole picture `u` seconds after the shell gives (before it, while it strains, when negative). */
    const moment = (u: number, grade: HitGrade, style: BreakStyle = 'halves', shine = !!g.shine): void => {
      const rv = reveal(grade === 'MISS', style, shine);
      const t = Math.max(0, rv.hold + u);
      const o: GeodeDrawOptions = {
        ...live, splitAge: u < 0 ? null : u, grade, spawnAge: 5, hitAge: Math.max(0, t),
        rarity: t < stepAt(rv) ? g.rarity : rarity, look: { ...g.look, breakStyle: style },
      };
      rv.rock = o;
      setStrain(soft(rv) ? null : { t, hold: rv.hold, cracks: 14, color: revealColor(rv), glow: 1 });
      drawRevealDim(ctx, stage, layout, rv, t);
      drawBreakBack(ctx, stage, rv, t, calm);
      drawGeodeBack(ctx, o);
      drawRevealRays(ctx, stage, rv, t, calm);
      if (shellLeft(rv, t) > 0.01) {
        drawGeodeCore(ctx, o);
        drawGeodeFront(ctx, o);
      }
      if (u < 0) paintFind('skin', ctx, stage, rv, t, layout.width, calm);
      drawRevealFront(ctx, stage, rv, t, live.time, calm);
      drawBreakFront(ctx, stage, rv, t, g.tier, false, calm, layout.width);
      drawFindShade(ctx, stage, rv, t);
      drawHero(ctx, stage, rv, t, live.time, calm);
      drawRevealPlate(ctx, stage, rv, t, calm);
      // a kind found before has no stamp, and so a plate of its own
      drawRevealPlate(ctx, stage, { ...rv, isNew: false, newRadiant: false }, t, calm);
      // and one that is the heaviest so far has the smaller stamp
      drawRevealPlate(ctx, stage, { ...rv, isNew: false, best: true }, t, calm);
      setStrain(null);
    };
    /** They cheer at a good blow and strike in their own time: poses that may not have been seen yet. */
    const buddies = (): void => {
      if (!oldLead()) return;
      for (let slot = 0; slot < Math.min(view.buddyCount, stage.buddies.length); slot++) {
        const b = { ...stage.buddies[slot]!, form: view.buddyForm, slot, time: 1, charge: 0, pokeAge: null };
        drawBuddy(ctx, { ...b, strikeAge: null, cheerAge: 0.1 });
        drawBuddy(ctx, { ...b, strikeAge: 0.05, cheerAge: null });
      }
    };
    const jackpot = (): void => blow('JACKPOT');
    const { shell } = getTier(g.tier);
    /** One strip of tumbling stones a step: each is a frame's whole ration. */
    const strips = [...CHIP_SHADES.map((k) => shade(shell, k))].flatMap((color) =>
      Array.from({ length: STONE_KINDS }, (_, kind) => (): void => void stoneRow(color, kind)));
    const steps: Array<() => void> = [
      () => hammer(0),
      warmMeter,
      () => this.clearThroat(layout),
      () => warmGrades(layout.dpr),
      () => blow('GOOD'),
      () => blow('PERFECT'),
      // a buddy may chip at any moment
      ...(view.buddyCount > 0 ? strips : []),
      ...(g.hidden ? [() => moment(-0.75 * splitHold(rarity, g.isGolden, false, false, true, !!g.shine), 'PERFECT')] : []),
      () => moment(-0.03, 'PERFECT'),
      () => moment(0.06, 'PERFECT'),
      // the flash as it is struck
      () => moment(-9, 'PERFECT'),
      // one that may come out Radiant may also come out plain
      ...(g.shine ? [-0.03, 0.06, 0.3, 0.6].map((u) => () => moment(u, 'PERFECT', 'halves', false)) : []),
      buddies,
      () => burst('PERFECT'),
      () => moment(0.3, 'PERFECT'),
      () => moment(0.6, 'PERFECT'),
      // a great find tells its story for longer: its last points, the spark of a pair, the written word
      ...(rarity === 'MYTHIC' || g.shine || g.isGolden || g.twinCrystalId ? [0.75, 0.9].map((u) => () => moment(u, 'PERFECT')) : []),
      // any find stands in the end, and light runs over it
      () => moment(1.3, 'PERFECT'),
      () => warmPay(r, layout.dpr),
      () => warmWords(layout.dpr),
      ...(['lid', 'shatter', 'peel', 'spin'] as const).map((style) => () => moment(0.3, 'PERFECT', style)),
      () => {
        for (const age of [0.02, 0.3, 0.7]) drawSkinImpact(ctx, x, y, age, r);
      },
      jackpot,
      () => moment(0.3, 'JACKPOT'),
      () => blow('MISS'),
      () => moment(0.3, 'MISS'),
      () => drawExit(ctx, stage, { o: { ...live, splitAge: 1.2, grade: 'PERFECT' }, crystal, t: 0.1, life: 0.3 }, calm),
      // the coins fly home, the next rock lands, a buddy's chip raises dust, the comet hammer leaves a trail
      () => {
        for (const color of ['#FFC93C', '#4FF0D0', '#E9D3AE', '#FFF3B0', '#FFD452', CHIP_DUST, '#FFD24A', '#FFF2A8']) glowSprite(color);
      },
      () => {
        for (const color of IDLE_GLOWS) glowSprite(color);
      },
      () => void flareSprite('#AFC4FF'),
      () => {
        for (const color of ['#FFC82E', RARITY_COLOR.EPIC, RARITY_COLOR.MYTHIC]) shaftSprite(color);
      },
      () => blow('PERFECT', hitsNeeded, 5),
      () => blow('PERFECT', hitsNeeded, 8),
      () => warmBanner(layout.dpr),
      // the cat keeps its own hours, and its first visit may fall inside a break
      () => {
        const k = clamp((stage.y + stage.h - stage.bar.y - stage.bar.h) / 66, 0.7, clamp(r / 97.5, 0.82, 1.3)); // its size in background.ts
        for (const time of [0, 1]) drawCat(ctx, x, y, k, 1, time, null, view.era);
      },
      () => {
        for (const [heat, flare, fever] of [[1, 0, 0], [1, 1, 0], [0, 0, 1]] as const) {
          drawMoodBack(ctx, stage, layout, heat, fever, 1, calm);
          drawMoodEdges(ctx, stage, layout, heat, flare, fever, 1, calm);
        }
      },
    ];
    steps.splice(steps.indexOf(jackpot), 0, ...news.map((e) => () => tell(e)));
    if (hitsNeeded > 1) steps.splice(3, 0, () => blow('PERFECT', 1));
    if (view.buddyCount === 0) steps.push(...strips);
    // a worn skin has habits, each on its own clock: once it is put on, all it does in ten seconds is played through
    const skin = wornSkin();
    if (skin && skin !== this.known) {
      for (let k = 0; k < 20; k++) {
        steps.push(() => {
          drawStageHammer(ctx, visual, { x, y, angle: 0, length: stage.hammer.length, squash: 1, stretch: 1, flash: 0, electric: 0 }, live.time + k * 0.5);
          if (k === 19) this.known = skin;
        });
      }
      // and its swing: what flies off the head comes only while it whips over
      steps.push(() => {
        for (let k = 0; k < 9; k++) {
          drawStageHammer(ctx, visual, { x, y, angle: 1.5 - k * 0.32, length: stage.hammer.length, squash: 1, stretch: 1, flash: 0, electric: 0 }, live.time + 20 + k / 60);
        }
      });
    }
    // what other modules have left with rehearse()
    const own = { ctx, view, stage, layout, r, calm };
    for (const step of rehearsedSteps()) steps.push(() => step(own));
    if (view.streak >= 3) steps.push(() => hammer(1), () => hammer(0));
    return steps;
  }

  /** Whichever rock drops next: its stone, its light and its aura. */
  private nextRocks(live: GeodeDrawOptions, stage: Stage): Array<() => void> {
    const ctx = this.ctx!;
    const steps: Array<() => void> = [];
    for (const look of NEXT) {
      const golden = look === 'GOLDEN';
      const rarity: Rarity = golden ? 'COMMON' : look;
      const next: GeodeDrawOptions = {
        ...live, x: stage.geode.x, y: stage.geode.y, r: stage.geode.r, rarity, golden, teaser: rarity === 'COMMON' ? null : rarity,
        trait: null, spawnAge: 2, hitsDone: 0, hitsNeeded: 1, hitAge: null,
      };
      // a light runs round the rim for a second out of every four: look often enough to meet it
      for (let later = 0; later < 4.4; later += 1.1) {
        steps.push(() => {
          drawGeodeBack(ctx, { ...next, time: live.time + later });
          drawGeodeFront(ctx, { ...next, time: live.time + later });
        });
      }
    }
    return steps;
  }
}
