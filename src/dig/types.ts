/**
 * Deep Dig: a push-your-luck expedition. Spend a lantern, crack rock floor by floor, pick a
 * relic now and then, and either bank the haul or go deeper and risk it.
 */
export type DigPhase =
  | 'idle' // no run: the camp, where gear is bought and a run is started
  | 'floor' // a rock is in front of the player and the needle is moving
  | 'relic' // choose one of three relics
  | 'choice' // floor cleared: bank or descend
  | 'over'; // run ended (banked or collapsed): summary

export type RelicId = string;
export type GearId = 'picks' | 'lamp' | 'satchel' | 'rope' | 'assay';

export interface RelicDef {
  id: RelicId;
  name: string;
  text: string; // one plain sentence
  rarity: 'COMMON' | 'RARE' | 'EPIC';
}

export interface GearDef {
  id: GearId;
  name: string;
  text: string;
  maxLevel: number;
  repeatable?: boolean; // no real maximum: show the level as a number, not as pips
}

/** Saved with the game (SaveState.dig). */
export interface DigSave {
  lanterns: number;
  charge: number; // ordinary cracks toward the next lantern
  ore: number; // the dig's own currency, spent on gear
  gear: Record<GearId, number>;
  bestFloor: number;
  runs: number;
  relicsSeen: RelicId[]; // the collection
  milestones: number[]; // floor milestones already paid
  run: DigRun | null; // a run survives a reload
  opened?: boolean; // the first two lanterns have been handed out
  crackAvg?: number; // recent average crack payout, in plain Good cracks; prices the floor coins
  crackSamples?: number;
  collectionPaid?: boolean; // the reward for finding every relic
}

export interface DigHaul {
  coins: number;
  gems: number;
  ore: number;
}

export interface DigRun {
  seed: number;
  floor: number; // 1-based
  stability: number; // wrong strikes left before the cave-in
  maxStability: number;
  rockHp: number;
  rockMaxHp: number;
  boss: boolean; // every 5th floor
  haul: DigHaul; // unbanked
  relics: RelicId[];
  offer: RelicId[]; // while phase is 'relic'
  combo: number;
  phase: Exclude<DigPhase, 'idle'>;
  strikes?: number; // strikes this run; fixes where the next target sits
  floorStrikes?: number; // strikes on this rock
  floorMisses?: number; // misses on this rock
  spent?: RelicId[]; // one-use relics already used
  outcome?: 'banked' | 'collapsed'; // set when phase is 'over'; haul is then what was paid
  lost?: DigHaul; // what a cave-in took
  hammer?: string; // the hammer equipped when the run began; its perk holds for the run
  guarded?: boolean; // the Streak-Guard's free miss is used up
}

export interface DigView {
  unlocked: boolean;
  unlockHint: string;
  phase: DigPhase;
  save: DigSave;
  needCharge: number;
  maxLanterns: number;
  needle: number; // 0..1, only moving on 'floor'
  zones: { good: [number, number]; perfect: [number, number] };
  relics: RelicDef[]; // every relic there is; run.relics and run.offer are ids into this
  gear: (GearDef & { level: number; cost: number | null })[];
  milestones: { floor: number; label: string; paid: boolean }[];
  boss?: { id: string; name: string; text: string } | null; // the boss rock being faced
  combos?: { id: string; name: string; text: string; relics: [RelicId, RelicId]; active: boolean }[];
  keptShare?: number; // 0..1 of the haul a cave-in leaves
  resumeIn?: number; // seconds left of the hold after resume(): needle still, strikes ignored
  perk?: { hammer: string; name: string; text: string } | null; // the hammer's dig perk (run's, else equipped)
  collection?: { found: number; total: number; paid: boolean; label: string };
}

export type DigEvent =
  | { type: 'strike'; grade: 'MISS' | 'GOOD' | 'PERFECT'; damage: number; combo: number }
  | { type: 'floor-clear'; floor: number; gained: DigHaul; boss: boolean }
  | { type: 'collapse'; floor: number; lost: DigHaul; kept: DigHaul }
  | { type: 'banked'; floor: number; haul: DigHaul }
  | { type: 'milestone'; floor: number; label: string }
  | { type: 'collection'; label: string }; // every relic found

export interface DigController {
  view(): DigView;
  /** Advance the needle; the dig screen calls this each frame while it is open. */
  tick(dt: number): void;
  /**
   * Call on reopening the screen or after any pause during a floor: the needle moves somewhere outside
   * the target and holds for a moment (view().resumeIn). The model also does this itself after a gap in ticks.
   */
  resume(): void;
  start(): boolean;
  strike(): boolean;
  pickRelic(id: RelicId): boolean;
  descend(): boolean;
  bank(): boolean;
  /** Leave the summary and return to the camp. */
  close(): boolean;
  buyGear(id: GearId): boolean;
  on(fn: (e: DigEvent) => void): () => void;
}
