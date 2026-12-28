/**
 * Deep Dig: tap-to-mine. Spend a lantern, break blocks on a 5 x 6 floor with a limited number of
 * swings, find the stairs, then bank the haul or go deeper and risk it.
 */
export type DigPhase =
  | 'idle' // no run: the camp, where gear is bought and a run is started
  | 'floor' // a floor is being mined (bank and descend open up once the stairs are found)
  | 'relic' // a chest was opened: choose one of three relics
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

/** What can lie under a block. */
export type Find = 'coins' | 'ore' | 'crystal' | 'gem' | 'swings' | 'tnt' | 'chest' | 'gas' | 'stairs';

/** Soil (1 hit), stone (2 hits), hard rock (3 hits). */
export type Hardness = 0 | 1 | 2;

export interface DigCell {
  k: Hardness;
  hp: number; // 0 = broken open
  f?: Find; // what it holds; removed once collected (stairs stay)
  q?: number; // 0..1: whether it shows through the block (compared with the run's sight)
  v?: number; // crystal vein, 1 and up
  t?: number; // crystal colour, 0..5
}

export interface DigBoss {
  hp: number;
  max: number;
  weak: number; // The Drifter: the glowing cell
  cracked: number[]; // The Iron Shell: plates already cracked
  beat: number; // swings taken on this floor (The Tremor and The Star Eye)
  since?: number; // the beat its count to the next attack runs from (0 when left out)
  mark?: number; // while it winds up: the part to hit to stop the blow
}

export type DigBossId = 'drifter' | 'shell' | 'tremor' | 'eye';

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
  bossKills?: number; // bosses beaten, ever (the Treasure Vault pays keys from it)
  fiveWins?: number; // wins over the boss of floor 5: three open the cart stop below it
  returned?: DigHaul | null; // a run from the old Deep Dig that was banked on loading, to tell once
}

export interface DigHaul {
  coins: number;
  gems: number;
  ore: number;
}

export interface DigRun {
  seed: number;
  floor: number; // 1-based
  swings: number; // left
  used: number; // swings taken this run; fixes which of them are Power Swings
  cells: DigCell[]; // 30, row by row from the top
  boss: DigBoss | null; // every 5th floor
  haul: DigHaul; // unbanked
  relics: RelicId[];
  offer: RelicId[]; // while phase is 'relic'
  chain: number; // finds broken in a row
  phase: Exclude<DigPhase, 'idle'>;
  outcome?: 'banked' | 'collapsed'; // set when phase is 'over'; haul is then what was paid
  lost?: DigHaul; // what a cave-in took
  hammer?: string; // the hammer equipped when the run began; its perk holds for the run
  spent?: RelicId[]; // one-use relics already used
  fresh?: boolean; // nothing has been struck on this floor yet
  legacy?: boolean; // a run of the old needle dig: only its haul is left to pay
  bossKeys?: number; // vault keys the last boss beaten in this run paid
  drafts?: number; // relic drafts still owed for the worlds a cart start skipped
}

export interface CellView {
  kind: Hardness;
  hp: number;
  max: number;
  open: boolean;
  reach: boolean; // can be struck now
  /** What can be seen of it: everything once open, only what shows through while closed. */
  show: Find | null;
  vein: number;
  tint: number;
  draught: boolean; // cold air: the stairs are close
  boss: boolean; // part of the boss creature
}

export interface BossView {
  id: DigBossId;
  name: string;
  text: string;
  hp: number;
  max: number;
  cells: number[];
  reach: boolean;
  weak: number; // -1 when the boss has no glowing spot
  cracked: number[];
  eyeOpen: boolean; // the next swing lands on an open eye
  quakeIn: number; // swings until rubble falls again (0: never)
  attackIn: number; // swings until it strikes, once there is a way to it
  attackEvery: number; // the longest that count gets
  mark: number; // hit this part to stop the blow; -1 while it is not winding up
  threat: string; // what the blow does, in a few words
}

export interface DigView {
  unlocked: boolean;
  unlockHint: string;
  phase: DigPhase;
  save: DigSave;
  needCharge: number;
  maxLanterns: number;
  cells: CellView[]; // empty unless a floor is in play
  stairs: number | null; // the stairs' cell, once found
  draughtReach: number; // how many blocks from the stairs their cold air is felt
  relics: RelicDef[]; // every relic there is; run.relics and run.offer are ids into this
  gear: (GearDef & { level: number; cost: number | null })[];
  milestones: { floor: number; label: string; paid: boolean }[];
  boss: BossView | null;
  carts: number[]; // floors a dig may start from besides the first (a boss beaten above each)
  combos: { id: string; name: string; text: string; relics: [RelicId, RelicId]; active: boolean }[];
  keptShare: number; // 0..1 of the haul a cave-in leaves
  startSwings: number; // what a new run would begin with
  perk: { hammer: string; name: string; text: string }; // the hammer's dig perk (run's, else equipped)
  collection: { found: number; total: number; paid: boolean; label: string };
}

export type DigEvent =
  | { type: 'swing'; cell: number; damage: number; power: boolean; broke: boolean }
  | {
    type: 'break'; cell: number; find: Find | null; coins: number; gems: number; ore: number; swings: number;
    chain: number; blast: boolean; kind: Hardness; tint: number;
  }
  | { type: 'blast'; cell: number; cells: number[] }
  | { type: 'vein'; cell: number; coins: number; size: number }
  | { type: 'gas'; cell: number; lost: number }
  | { type: 'stairs'; cell: number }
  | { type: 'draught'; cell: number }
  | { type: 'chest'; cell: number }
  | { type: 'boss-hit'; cell: number; damage: number; strong: boolean; hp: number; max: number }
  | { type: 'boss-quake'; cell: number }
  | { type: 'boss-counter'; cell: number; gems: number } // the marked part was hit in time
  | { type: 'boss-attack'; cell: number; id: DigBossId; lost: number } // the blow lands; `lost` swings
  | { type: 'boss-down'; floor: number; cell: number; gained: DigHaul; swings: number }
  | { type: 'floor-clear'; floor: number; boss: boolean }
  | { type: 'floor'; floor: number; swings: number }
  | { type: 'wind'; swings: number }
  | { type: 'collapse'; floor: number; lost: DigHaul; kept: DigHaul }
  | { type: 'banked'; floor: number; haul: DigHaul }
  | { type: 'milestone'; floor: number; label: string }
  | { type: 'collection'; label: string }; // every relic found

export interface DigController {
  view(): DigView;
  /** Spend a lantern and begin on this floor (1, or one of the view's carts). */
  start(floor?: number): boolean;
  /** Swing at a block. False if it cannot be struck (not reachable, already open, no swings). */
  mine(cell: number): boolean;
  pickRelic(id: RelicId): boolean;
  descend(): boolean;
  bank(): boolean;
  /** Leave the summary and return to the camp. */
  close(): boolean;
  buyGear(id: GearId): boolean;
  /** The note about an old-style run being banked has been read. */
  seenReturn(): void;
  on(fn: (e: DigEvent) => void): () => void;
}
