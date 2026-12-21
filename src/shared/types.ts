/**
 * FROZEN SHARED CONTRACT. Every module builds against these types.
 * Owned by the lead orchestrator; specialist agents must not edit.
 */

export type GamePhase = 'IDLE' | 'SWINGING' | 'SPLITTING' | 'RECUT' | 'FEVER' | 'OFFLINE_CLAIM';
export type HitGrade = 'MISS' | 'GOOD' | 'PERFECT' | 'JACKPOT';
export type Rarity = 'COMMON' | 'RARE' | 'EPIC' | 'MYTHIC';

export type Silhouette =
  | 'pebble' | 'cobble' | 'sandstone' | 'slate' | 'frost' | 'obsidian' | 'royal' | 'meteor';

export interface GeodeTierDef {
  tier: number; // 1..8
  name: string;
  unlockCost: number;
  baseValue: number;
  shell: string; // hex
  accent: string; // hex
  silhouette: Silhouette;
  crystalIds: string[]; // 6 ids in slot order: C, C, R, R, E, M
}

export type CrystalShape =
  | 'point' | 'cluster' | 'nugget' | 'prism' | 'shard' | 'star'
  | 'crown' | 'heart' | 'needle' | 'orb' | 'drop' | 'leaf';

export interface CrystalDef {
  id: string;
  name: string;
  tier: number; // 1..8
  slot: number; // 0..5
  rarity: Rarity;
  color: string; // main body hex
  color2: string; // highlight / secondary hex
  shape: CrystalShape;
}

export type HammerId = 'magnet' | 'guard' | 'fever' | 'prism' | 'lucky' | 'cosmic';
export type EquippedHammer = HammerId | 'standard';
/** Which hammer to draw: a level look (standard) or a special hammer. */
export type HammerVisual = 'wood' | 'iron' | 'brass' | 'gold' | 'plasma' | HammerId;

export interface HammerDef {
  id: HammerId;
  name: string;
  gemCost: number;
  perk: string;
  accent: string;
}

export interface WorkshopEraDef {
  index: number; // 0..5
  name: string;
  minLevel: number;
  maxLevel: number; // Infinity for the last
  blurb: string;
}

export interface SaveState {
  version: 2;
  coins: number;
  gems: number;
  lifetimeCoins: number;
  hammerLevel: number; // >= 1
  luckLevel: number; // >= 1
  chiselLevel: number; // >= 0 (0 = locked)
  unlockedTier: number; // 1..8
  selectedTier: number; // 1..unlockedTier
  artisanLevel: number; // >= 1
  artisanXp: number; // xp inside the current level
  tierCracks: number[]; // length 8, cumulative cracks per tier
  discovered: Record<string, number>; // crystalId -> times found
  shelfClaimed: number[]; // tier numbers whose shelf bonus was claimed
  ownedHammers: HammerId[];
  equippedHammer: EquippedHammer;
  totalShards: number; // prestige Star Shards owned
  totalCracks: number;
  rockCount: number; // rocks spawned, drives the Mega-Geode cadence
  feverCharge: number; // cracks toward next Gold Fever
  muted: boolean;
  music: boolean;
  lastSeen: number; // epoch ms
}

export interface ActiveGeode {
  id: number; // unique per spawn
  tier: number;
  stars: number; // 1..5 mastery of that tier at spawn
  seed: number; // uint32, stable procedural shape
  crystalId: string;
  rarity: Rarity;
  isTeaser: boolean;
  isMega: boolean;
  hitsNeeded: number; // 1, or 3 for Mega
  hitsDone: number;
  spawnedAt: number; // engine time (s)
}

export interface CrackResult {
  grade: HitGrade;
  tier: number;
  crystalId: string;
  rarity: Rarity;
  coins: number; // value of this crack (pending if a re-cut offer follows)
  gems: number; // gems awarded by this crack (already credited)
  isMega: boolean;
  isAuto: boolean;
  isNewCrystal: boolean;
  streak: number;
  fever: boolean;
}

export type SecretId = 'lamp' | 'window' | 'cat' | 'chisel';
export type UpgradeKind = 'hammer' | 'luck' | 'chisel';

/** Everything the engine announces. Renderer, audio and HUD subscribe to these. */
export type GameEvent =
  | { type: 'spawn'; geode: ActiveGeode }
  | { type: 'swing'; grade: HitGrade; duration: number; isAuto: boolean; needle: number }
  | { type: 'impact'; grade: HitGrade; hit: number; hitsNeeded: number; streak: number; isAuto: boolean; isMega: boolean }
  | { type: 'split'; result: CrackResult }
  /** Coins/gems were credited. The renderer flies icons to the HUD. */
  | { type: 'payout'; coins: number; gems: number; source: 'crack' | 'sell' | 'recut' | 'offline' | 'shelf' | 'secret' | 'level' }
  | { type: 'recut-offer'; value: number; crystalId: string }
  | { type: 'recut-start' }
  | { type: 'recut-result'; success: boolean; coins: number }
  | { type: 'fever-start'; duration: number }
  | { type: 'fever-end' }
  | { type: 'streak-saved' }
  | { type: 'streak-lost'; from: number }
  | { type: 'upgrade'; kind: UpgradeKind; level: number }
  | { type: 'hammer-evolve'; visual: HammerVisual }
  | { type: 'unlock-tier'; tier: number }
  | { type: 'select-tier'; tier: number }
  | { type: 'buy-hammer'; id: HammerId }
  | { type: 'equip-hammer'; id: EquippedHammer }
  | { type: 'star-up'; tier: number; stars: number }
  | { type: 'level-up'; level: number }
  | { type: 'era-up'; era: number }
  | { type: 'new-crystal'; crystalId: string }
  | { type: 'shelf-complete'; tier: number }
  | { type: 'shelf-claim'; tier: number }
  | { type: 'prestige'; shards: number }
  | { type: 'offline-ready'; coins: number }
  | { type: 'secret'; id: SecretId }
  | { type: 'denied' }
  | { type: 'options'; muted: boolean; music: boolean }
  | { type: 'reset' };

/** Alias kept for the spec's naming. */
export type RenderEvent = GameEvent;

export interface Zones {
  /** Half-widths around the bar centre 0.5, in normalized bar units. */
  jackpotHalf: number;
  perfectHalf: number;
  goodHalf: number;
}

export interface RecutDial {
  angle: number; // radians, current needle angle (0 = 3 o'clock, clockwise)
  windowStart: number; // radians
  windowSize: number; // radians
}

export interface RenderView {
  time: number; // engine seconds since start
  phase: GamePhase;
  phaseTime: number; // seconds in current phase
  geode: ActiveGeode;
  needle: number; // 0..1
  zones: Zones;
  lockedNeedle: number | null; // needle position locked by the last tap, while it is shown
  lastGrade: HitGrade | null;
  /** Seconds since the latest impact on this geode, or null. */
  hitAge: number | null;
  streak: number;
  feverActive: boolean;
  feverTimeLeft: number;
  feverDuration: number;
  swing: { t: number; grade: HitGrade; isAuto: boolean } | null; // t 0..1 up to impact
  split: { t: number; result: CrackResult } | null; // t = seconds since the final impact
  recut: RecutDial | null;
  recutOffer: { value: number; timeLeft: number; duration: number } | null;
  hammerLevel: number;
  luckLevel: number;
  chiselLevel: number;
  chiselInterval: number; // seconds between auto strikes (0 when locked)
  chiselProgress: number; // 0..1 toward the next auto strike
  equippedHammer: EquippedHammer;
  artisanLevel: number;
  era: number; // 0..5
  selectedTier: number;
}

export interface PrestigeInfo {
  eligible: boolean; // T6+ unlocked and shards > 0
  unlocked: boolean; // T6+ unlocked
  shards: number; // shards that would be earned now
  totalShards: number;
  multiplier: number; // current permanent multiplier
  nextMultiplier: number; // after prestiging now
  nextShardAt: number; // lifetime coins needed for one more shard than projected
}

export interface UpgradeCosts {
  hammer: number;
  luck: number;
  chisel: number;
  nextTier: number | null; // null when all tiers are unlocked
}

export interface SaveStorage {
  load(): SaveState;
  save(state: SaveState): void;
  clear(): void;
}

export interface EngineDeps {
  storage: SaveStorage;
  rng?: () => number; // [0,1)
  now?: () => number; // epoch ms
}

export interface Engine {
  update(dt: number): void;
  view(): RenderView;
  state(): Readonly<SaveState>;
  on(fn: (e: GameEvent) => void): () => void;
  /** One strike: swing when ready, resolve the dial in RECUT, sell-and-continue while an offer is up. */
  tap(): void;
  buyHammer(): boolean;
  buyLuck(): boolean;
  buyChisel(): boolean;
  unlockNextTier(): boolean;
  selectTier(tier: number): boolean;
  purchaseSpecialHammer(id: HammerId): boolean;
  equipHammer(id: EquippedHammer): boolean;
  sellOffer(): void;
  startRecut(): void;
  claimShelf(tier: number): boolean;
  pendingOffline(): number;
  claimOffline(): number;
  prestigeInfo(): PrestigeInfo;
  prestige(): boolean;
  /** Returns gems awarded (0 if on cooldown or no reward). Always emits 'secret'. */
  claimSecret(id: SecretId): number;
  costs(): UpgradeCosts;
  coinMultiplier(): number; // global multiplier: shelf x prestige x hammer perk
  setPaused(paused: boolean): void;
  setOption(key: 'muted' | 'music', value: boolean): void;
  onHidden(): void; // page hidden: stamp lastSeen and save
  onVisible(): void; // page visible again: compute offline earnings
  resetSave(): void;
  flush(): void; // save now
}

export interface Point {
  x: number;
  y: number;
}

/** Input to the geode drawing functions (geodeRenderer.ts). Positions are CSS px. */
export interface GeodeDrawOptions {
  x: number; // geode centre
  y: number;
  r: number; // radius
  tier: number; // 1..8
  stars: number; // 1..5
  seed: number;
  crystal: CrystalDef;
  time: number; // seconds, for ambient animation
  spawnAge: number; // seconds since this geode appeared (drop-in squash)
  teaser: Rarity | null; // non-null: tremble and glow hairline cracks in that rarity's colour
  hitsDone: number; // Mega-Geode progress
  hitsNeeded: number; // 1 or 3
  hitAge: number | null; // seconds since the latest impact
  splitAge: number | null; // null while intact; seconds since the final impact once split
  grade: HitGrade | null; // grade of the latest impact
  fever: boolean;
}

export interface BackgroundView {
  era: number; // 0..5
  time: number;
  feverActive: boolean;
}

/** CSS-pixel layout of the shell. The canvas fills the whole shell. */
export interface Layout {
  width: number;
  height: number;
  dpr: number; // already capped at 2
  safeTop: number; // height covered by the HUD top bar
  safeBottom: number; // height covered by the bottom dock
  coinTarget: Point; // centre of the coin pill icon
  gemTarget: Point; // centre of the gem pill icon
}

export interface Renderer {
  setLayout(layout: Layout): void;
  /** Advance visual effects. Returns the dt the engine should simulate (0 during hit-stop). */
  update(dt: number, view: RenderView): number;
  render(view: RenderView): void;
  handle(e: GameEvent, view: RenderView): void;
  /** Hit-test hidden interactive spots. Returns the secret poked (and animates it), else null. */
  pointer(x: number, y: number, view: RenderView): SecretId | null;
  onPickup(fn: (kind: 'coin' | 'gem') => void): void;
  particleCount(): number;
}

export type UiSound = 'tap' | 'open' | 'close' | 'denied' | 'claim' | 'buy' | 'celebrate' | 'tick';

export interface SoundSystem {
  /** Attach the capture-phase pointerdown/keydown listeners that create and resume the AudioContext. */
  install(target: Window): void;
  handle(e: GameEvent): void;
  setOptions(muted: boolean, music: boolean): void;
  ui(kind: UiSound): void;
  pickup(kind: 'coin' | 'gem'): void;
  status(): { state: AudioContextState | 'none'; voices: number };
}

export interface Hud {
  /** Current insets and icon targets, in shell CSS pixels. */
  insets(): { safeTop: number; safeBottom: number; coinTarget: Point; gemTarget: Point };
  update(dt: number, view: RenderView): void;
  handle(e: GameEvent): void;
  /** A flying coin/gem arrived: bounce the matching pill. */
  bump(kind: 'coin' | 'gem'): void;
}

export interface GeodeDebug {
  readonly phase: GamePhase;
  readonly coins: number;
  readonly gems: number;
  readonly streak: number;
  readonly artisanLevel: number;
  readonly tier: number;
  readonly feverActive: boolean;
  readonly lastGrade: HitGrade | null;
  readonly particles: number;
  readonly totalCracks: number;
  readonly needle: number;
  readonly audioState: string;
  forceFever(): void;
  forceRecut(): void;
  grantCoins(n: number): void;
  grantGems(n: number): void;
  forceMega(): void;
}

declare global {
  interface Window {
    __GEODE_DEBUG__?: GeodeDebug;
  }
}
