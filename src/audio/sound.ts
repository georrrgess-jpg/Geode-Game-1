/**
 * Web Audio for GEODE CRACK.
 *
 *   music notes -> instrument strips (+ hall) -> tone -> music volume -> duck --\
 *                                                                               > limiter -> mute -> out
 *   effects     -> blow/reward/small/voice (+ room) -> sfx volume -> hold -> compressor ---/
 *
 * The effects are layered in cues.ts, some from the small recorded stems in assets/sfx/, and mixed
 * ahead of time into packs (sfx/bake.mjs, packs.ts); the three great openings and the
 * mine are recorded takes (sfx/vault.py, music/takes.py). All of it is fetched from audio/ beside the page
 * and decoded one file at a time while nobody strikes (files.ts), so play never waits for sound.
 * Only what cannot be fetched is mixed here instead.
 *
 * Long sessions come first: frequent sounds are quiet, varied and rationed; rare moments are
 * loud, full and push the music and the small sounds out of the way. The rules of the mix:
 * a reward takes 9 dB off the small sounds, a blow 2 dB off the music for a moment, a Legendary or
 * its equal 14 dB off everything; one blow gets five voices and no more; of two cues with a floor
 * that start together the later plays without it; what repeats steps back.
 */
import { LAYER_INSTRUMENTS } from './score';
import { getCrystal } from '../data/catalog';
import { getSkill } from '../data/skills';
import { TAKES } from '../assets/sfx/takes';
import { RECUT_TIMEOUT } from '../game/balance';
import { MOLE_CROSSING } from '../game/critter';
import { JUMP_HOLD } from '../game/find';
import { BUDDIES } from '../buddy/roster';
import type { GameEvent, Rarity, RockTrait, SkillBranch, SoundSystem, UiSound } from '../shared/types';
import { wornSkin } from '../vault/skinArt';
import { skinModule } from '../vault/skins';
import type { Voice as SkinVoice } from '../vault/skins/_kit';
import type { SkinRarity } from '../vault/types';
import { createAir } from './air';
import { CUES, renderCue, setStem, STEM_NAMES, type BusName, type CueDef, type CueName } from './cues';
import { createBag, createTakeLibrary, decodeAudio, decodeWhen, fetchAudio } from './files';
import { isTick, stopVibration, vibrate } from './haptics';
import { INSTRUMENTS, INSTRUMENT_NAMES, renderInstrument, zoneFor, type InstrumentName } from './instruments';
import { Arranger, type Note, type Scene, growHall } from './music';
import { clipOf, fetchThroats, isDeep, loadPack, onItsWay, type Clip } from './packs';
import { heeds, LONGEST_HOLD, speaking, speaks } from './speaks';
import { standIn } from './standins';
import { RENDER_RATE } from './synth';
import { CALLERS, GRUNTS, HURTS, TOOL_OF, TOOL_TAKES, TOOLS, VERBS } from './voices';

export const MAX_VOICES = 16;
export const MAX_MUSIC_VOICES = 44;
const PICKUP_VOICES = 4;
const MASTER_GAIN = 0.92;
const MUSIC_GAIN = 0.9;
const SFX_GAIN = 0.8;
const TICK_MS = 80;
const LOOKAHEAD = 0.45;

// The stems carry their own room; the shared one only glues the layers together.
const BUS_SEND: Record<BusName, number> = { blow: 0.1, reward: 0.18, small: 0.05, voice: 0.12 };
const BUS_NAMES = Object.keys(BUS_SEND) as BusName[];

const UI_CUE: Record<UiSound, CueName> = {
  tap: 'uiTap', open: 'uiOpen', close: 'uiClose', denied: 'denied',
  claim: 'claim', buy: 'buy', celebrate: 'celebrate', tick: 'uiTick',
  press: 'uiPress', chestShake: 'chestShake', chestOpen: 'chestOpen', reward: 'reward',
  step: 'step', introRise: 'introRise', introImpact: 'introImpact', logo: 'logo',
  introDusk: 'introDusk', introFlash: 'introFlash', introSweep: 'introSweep',
  forge: 'buyHammer',
  vaultKey: 'vaultKey', vaultDoor: 'vaultDoor', reelTick: 'reelTick', reelStop: 'reelStop',
  skinCommon: 'skinCommon', skinRare: 'skinRare', skinEpic: 'skinEpic',
  skinLegendary: 'skinLegendary', skinCelestial: 'skinCelestial',
  mineHit: 'mineHit', mineBreak: 'mineBreak', mineFind: 'mineFind', mineStairs: 'mineStairs', mineBoss: 'mineBoss',
  titanIntro: 'titanIntro', titanSpot: 'titanSpot', titanPerfect: 'titanPerfect', titanGood: 'titanGood',
  titanGlance: 'titanGlance', titanTrap: 'titanTrap', titanPhase: 'titanPhase', titanBreak: 'titanBreak',
  titanHeld: 'titanHeld', titanPrize: 'titanPrize', titanWake: 'titanGrunt',
  radiantHush: 'radiantHush', radiantChime: 'radiantChime', moleRoll: 'moleRoll', moleCatch: 'moleCatch',
  buddyPick: 'buddyPick', highFive: 'highFive', passClaim: 'passClaim', arrival: 'arrival', bossEnter: 'bossEnter',
  bossPhase: 'bossPhase', bossDown: 'bossDown', perkFull: 'perkFull', perkSpend: 'perkSpend', ruleHit: 'ruleHit',
  rulePiece: 'rulePiece', starLand: 'starLand', cardFlip: 'cardFlip', sealStep: 'sealStep',
  skinPrimordial: 'skinPrimordial', vaultRoll: 'vaultRoll', vaultHush: 'radiantHush', skinEquip: 'skinEquip', dustPour: 'dustPour',
  eggLand: 'eggLand', eggCrack: 'eggCrack', buddyHatch: 'buddyHatch', buddyCall: 'buddyCall', buddyEquip: 'buddyEquip',
  duelWindup: 'duelWindup', duelParry: 'duelParry', duelPerfect: 'duelPerfect', duelDodge: 'duelDodge', duelHold: 'duelHold',
  duelStrike: 'duelStrike', duelHurt: 'duelHurt', duelArmour: 'duelArmour', duelFinish: 'duelFinish', duelLaugh: 'titanHeld',
  hammerForged: 'buyHammer', learn: 'skillLearn', learnMaster: 'learnMaster', roadStep: 'roadStep', roadStamp: 'roadStamp',
  tabTick: 'tabTick', countUp: 'countUp', padlock: 'padlock', parcel: 'parcel', pageTurn: 'pageTurn', placeSeal: 'placeSeal',
  recutOffer: 'recutOffer',
};
/** Every name the page may ask for. */
export const UI_NAMES = Object.keys(UI_CUE) as UiSound[];
/** Sounds that go up their written scale while they keep coming: the pause that starts them over (seconds). */
const CLIMB: Partial<Record<UiSound, number>> = { rulePiece: 1.2, sealStep: 2, starLand: 1.8, padlock: 2, eggCrack: 6 };
/** What a skin is made of, in the order of `matter` in cues.ts, and the rarities whose skins are heard at every blow. */
const VOICES: readonly SkinVoice[] = ['wood', 'glass', 'metal', 'stone', 'beast', 'star'];
const EVERY_BLOW: ReadonlySet<SkinRarity> = new Set<SkinRarity>(['LEGENDARY', 'CELESTIAL', 'PRIMORDIAL']);
const BRANCH_STEP: Record<SkillBranch, number> = { strike: 0, fortune: 1, workshop: 2 };
/** The roll of the Vault: calls of `vaultRoll` closer together than this climb the rarities (seconds). */
const ROLL_REST = 1.6;
/** Each of these says that a roll is over, however it ended: the next call of `vaultRoll` is a new key. */
const ROLL_OVER: ReadonlySet<UiSound> = new Set<UiSound>([
  'skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial', 'vaultHush', 'reelStop', 'close',
]);
/** Cues of an opening that keep the music down for as long as they mean to last. */
const HOLDS_MUSIC: ReadonlySet<CueName> = new Set<CueName>([
  'vaultRoll', 'skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial',
]);
/** Crates that open this soon after another are one ripple (seconds). */
const RIPPLE = 0.35;
/** A coin or gem fountain sounds at most this many notes, however many icons fly. */
const PICKUP_NOTES = { coin: 12, gem: 3 } as const;
const PICKUP_GAP = { coin: 0.075, gem: 0.13 } as const;
/** The climb starts over after a pause this long. */
const PICKUP_REST = 1;
/** Level of the small sounds while a rare moment is playing. */
const UNDER_FANFARE = 0.45;
const UI_BUZZ: Partial<Record<UiSound, number | number[]>> = {
  press: 9, buy: 14, claim: 12, reward: 14, denied: [12, 50, 12],
  chestShake: [14, 45, 14, 45, 20], chestOpen: [20, 30, 25, 30, 55], introImpact: [45, 35, 70],
  vaultKey: 14, vaultDoor: [20, 60, 25, 60, 45], reelStop: 22, skinRare: 18, skinEpic: [20, 40, 35],
  skinLegendary: [30, 40, 30, 40, 70], skinCelestial: [40, 40, 40, 40, 70, 60, 130],
  skinPrimordial: [60, 140, 35, 565, 60, 140, 35], // its two heartbeats, as they are heard
  skinEquip: 14, roadStep: 8, roadStamp: 16, padlock: 14, placeSeal: [20, 50, 60],
  mineHit: 10, mineBreak: 16, mineFind: 14, mineStairs: [20, 50, 30], mineBoss: [50, 60, 80],
  titanIntro: [40, 60, 90], titanPerfect: 26, titanGood: 16, titanGlance: 8, titanTrap: [14, 40, 14],
  titanPhase: [40, 40, 90], titanBreak: [60, 40, 60, 40, 140], titanHeld: 30, titanPrize: 12,
  radiantChime: [15, 60, 15, 60, 40], moleCatch: [12, 40, 24],
  highFive: [10, 45, 18], passClaim: 14, bossEnter: [40, 60, 90], bossPhase: [40, 40, 90],
  bossDown: [60, 40, 60, 40, 140], perkFull: [8, 40, 24], perkSpend: 26, ruleHit: 12, starLand: 18, sealStep: 12,
  eggLand: 16, eggCrack: 12, buddyHatch: [20, 40, 40], duelParry: 14, duelPerfect: 26, duelStrike: 20, duelHurt: [30, 40, 20], duelArmour: 16,
  duelFinish: [0, 200, 90, 40, 140],
};
const CRYSTAL_CUE: Record<Rarity, CueName> = {
  COMMON: 'crystalCommon', RARE: 'crystalRare', EPIC: 'crystalEpic', MYTHIC: 'crystalMythic',
};
const SPAWN_CUE: Record<Rarity, CueName | null> = {
  COMMON: null, RARE: 'spawnRare', EPIC: 'spawnEpic', MYTHIC: 'spawnMythic',
};
/** The crystal's bloom over the stone, by rarity. */
const SPLIT_CUE: Record<Rarity, CueName> = {
  COMMON: 'splitCommon', RARE: 'splitRare', EPIC: 'splitEpic', MYTHIC: 'splitMythic',
};
const LADDER: CueName[] = ['ladder0', 'ladder1', 'ladder2', 'ladder3', 'ladder4', 'ladder5'];
const TRAIT_SPAWN: Record<RockTrait, CueName> = {
  studded: 'spawnStudded', volatile: 'spawnVolatile', armored: 'spawnArmored', twin: 'spawnTwin',
};
// Pitch steps are fourths and fifths (or the pentatonic), so tuned layers stay in C / F major.
/** Successive reward reveals climb. */
const REWARD_STEPS = [0, 5, 7, 12];
/** Upgrades bought in quick succession climb too. */
const UPGRADE_STEPS = [0, 5, 7];
/** Six coins up the pentatonic; past the top any of the upper three. */
const COIN_STEPS = 6;
const GEM_STEPS = [-5, 0, 2];
/** The blows on a Mega: a third higher each time, up a C major chord. */
const MEGA_STEPS = [0, 4, 7];
/** From the blow to the shell giving way (`burst` of BEATS in render/fxReveal.ts), and the swell each bloom opens with. */
export const SPLIT_HOLD: Record<Rarity, number> = { COMMON: 0.18, RARE: 0.26, EPIC: 0.48, MYTHIC: 0.8 };
const SPLIT_LEAD: Record<Rarity, number> = { COMMON: 0, RARE: 0.04, EPIC: 0, MYTHIC: 0.18 };
export const GOLD_HOLD = 0.48;
const JUMP_STEP: Record<Rarity, number> = { COMMON: 0, RARE: 0, EPIC: 1, MYTHIC: 2 };
const PATTERN_STEP = { offset: 0, twin: 1, drift: 2, shrink: 3 } as const;
/** Bar length of the fever piece, and of the pulse that runs under it. */
const FEVER_BAR = (4 * 60) / 114;
/** The giant's clock runs slower, so the total starts this long after the fever's own time. */
const FEVER_OVERTIME = 0.8;
/** Every hit holds the picture, and with it the fever's clock, for about this long. */
const HIT_STOP = 0.035;
/** From the first blow on the giant to the total, hit stops included. */
const GIANT_STAY = 2;
/** Hits closer together than this climb (game/frenzy.ts). */
const CHAIN_GAP = 0.6;
/** Small families of cues that may only take so many voices, oldest out first. */
const POOLS: ReadonlyArray<{ cues: readonly CueName[]; max: number }> = [
  { cues: ['coin', 'gem'], max: PICKUP_VOICES },
  { cues: ['frenzyHit'], max: 3 },
  { cues: ['frenzyBreak'], max: 2 },
  { cues: ['giantHit'], max: 3 },
  { cues: ['titanSpot'], max: 3 },
  { cues: ['buddyPick'], max: 2 },
  { cues: ['rulePiece'], max: 4 },
];
/** Bronze, silver, gold. */
const STAR_STEPS = [0, 5, 7];
const db = (n: number): number => Math.pow(10, n / 20);
/** One blow, from the hammer's fall to the last coin, may sound with this many voices at once. */
const BLOW_VOICES = 5;
/** How long after its start what is played still counts as part of a blow (seconds). */
const BLOW_LASTS = 1.8;
/** Less than this of a cue is a click, not a note (seconds). */
const WORTH_HEARING = 0.06;
/** Who gives way when a blow asks for more: chips and ticks, then coins, then the tail, then the ladder. */
const FIRST_OUT: ReadonlyArray<readonly CueName[]> = [
  ['buddyChip', 'buddyPick', 'goalTick'], ['coin', 'gem'], ['splitTail'], ['skinBlow'], ['whoosh', 'whooshLight', 'whooshHeavy', 'rockLayer'],
  ['ladder0', 'ladder1', 'ladder2', 'ladder3', 'ladder4', 'ladder5'],
];
/** What each Titan has its own of: a pack for each of them, fetched when it wakes. */
const THROATS: ReadonlySet<CueName> = new Set<CueName>(['titanIntro', 'titanPhase', 'titanHeld', 'titanGrunt', 'titanHurt', 'titanBreak', 'titanYield']);
/** The Titan who is meant, from 0. */
const onStage = (): number => Math.min(7, Math.max(0, Math.round(speaking.titan || 1) - 1));
const isGrand = (cue: CueName): boolean => !!(CUES[cue] as CueDef).grand;
const outRank = (cue: CueName): number => {
  const i = FIRST_OUT.findIndex((family) => family.includes(cue));
  return i < 0 ? FIRST_OUT.length + CUES[cue].prio : i;
};
/** Sounds of the page that are blows of their own. */
const BLOWS: ReadonlySet<UiSound> = new Set<UiSound>([
  'mineHit', 'mineBreak', 'titanPerfect', 'titanGood', 'titanGlance', 'titanTrap', 'duelStrike', 'duelParry', 'duelPerfect', 'duelFinish',
  'duelHurt', 'duelArmour', 'duelDodge',
]);
/** The two beats of a wind-up are a quarter of a second apart: the call that follows this soon is the second (seconds). */
const SECOND_BEAT = 0.42;
/** Before the blow that ends a Titan (seconds). */
const HELD_BREATH = 0.2;
/** So long after that blow the Titan is still coming down (seconds). */
const FALLING = 4;
/** Heavy blows further apart than this belong to different openings (seconds). */
const OPENING = 2.5;
/** A buddy at work says something this often, and this much more quietly than when it is asked (seconds, dB). */
const CHATTER = [40, 60] as const;
const CHATTER_LEVEL = -12;
/** Two floors closer together than this only boom: the later one plays without (seconds). */
const FLOOR_GAP = 0.09;
/** From the third time within this long (seconds) a cue steps back by TIRED dB each time, down to TIRED_MOST. */
const TIRED_IN = 2;
const TIRED = -1.5;
const TIRED_MOST = -6;
/** Bought in a row (seconds between two): the first is the deed, the others only count along (dB). */
const BUYS_ON = 1.6;
const UPGRADES: ReadonlySet<CueName> = new Set<CueName>(['upHammer', 'upLuck', 'upChisel']);
const ONE_MORE = -5;
/** Legendary and better over everything else. */
const GRAND = db(-14);
/** A find of that kind blooms this long before anything else a rock earned is told (seconds). */
const BLOOM = 2;
/** The same for a Radiant, from its chime; and the longest it can take from the blow to the chime. */
const CHIME_ALONE = 2.5;
const CHIME_BY = 1.4;
/** A great cue has said what it has to say after this share of its length. */
const SAID = 0.7;
/** The silence before a Primordial (seconds). */
const DARK = 1.2;
/** Meant to repeat: they build something up. */
const TIRELESS: ReadonlySet<CueName> = new Set<CueName>(['recutTick', 'reelTick', 'feverPulse', 'reward', 'frenzyBreak']);
/** How the hammer in hand cuts the air. Any other is of middling weight. */
const WHOOSH: Partial<Record<string, CueName>> = {
  standard: 'whooshLight', magnet: 'whooshLight', prism: 'whooshLight', lucky: 'whooshLight',
  fever: 'whooshHeavy', drill: 'whooshHeavy', ember: 'whooshHeavy', cosmic: 'whooshHeavy',
};
/** Minimum gap between two starts of the same cue (seconds). */
const COOLDOWN: Partial<Record<CueName, number>> = {
  armorBreak: 0.3, crystalStar: 0.3, skillLearn: 0.12, denied: 0.45, uiTap: 0.06, uiPress: 0.07, uiTick: 0.07, thud: 0.1, buddyChip: 0.3, claim: 0.15,
  buy: 0.1, celebrate: 0.4, chestOpen: 1.2, chestShake: 0.2, goalTick: 4, dailyReady: 2,
  chestReady: 1, introRise: 2, introImpact: 0.6, logo: 0.8,
  vaultKey: 0.25, vaultDoor: 1.5, reelTick: 0.028, reelStop: 0.2, mineHit: 0.05, mineBreak: 0.05,
  mineFind: 0.12, mineStairs: 0.8, mineBoss: 1.5,
  frenzyHit: 0.04, frenzyBreak: 0.09, radiantHush: 1, radiantChime: 1.5, moleCatch: 0.5, titanBreak: 2, titanHeld: 1.5, titanIntro: 1.2, titanPhase: 1, titanYield: 2, titanGrunt: 1.2, titanHurt: 0.9,
  duelWindup: 0.12, duelHold: 0.3, duelStrike: 0.06, duelParry: 0.06, duelPerfect: 0.06, duelFinish: 1.5, buddyCall: 0.3, buddyHatch: 1, eggLand: 0.4,
  titanSpot: 0.09, travel: 0.15,
  buddyPick: 0.12, highFive: 0.25, passClaim: 0.12, arrival: 1.5, bossEnter: 1.5, bossPhase: 1, bossDown: 2,
  perkFull: 0.6, perkSpend: 0.3, ruleHit: 0.05, rulePiece: 0.05, starLand: 0.08, cardFlip: 0.05, sealStep: 0.05,
  vaultRoll: 1.2, rollStep: 0.05, skinPrimordial: 2, dustPour: 0.6, skinEquip: 0.1, skinBlow: 0.05, countUp: 0.35, tabTick: 0.05,
  learnMaster: 1, levelUp: 1, eraUp: 1, masteryStar: 1, placeSeal: 1, roadStep: 0.06, parcel: 0.4, pageTurn: 0.1,
};
/** Plain button rewards that step aside when the matching game fanfare is playing. */
const GENERIC: ReadonlySet<CueName> = new Set<CueName>(['buy', 'claim', 'celebrate']);
const SPECIFIC: ReadonlySet<CueName> = new Set<CueName>([
  'upHammer', 'upLuck', 'upChisel', 'milestone', 'hammerEvolve', 'unlockTier', 'buyHammer',
  'levelReward', 'goalClaim', 'dailyClaim', 'chestOpen', 'shelfClaim', 'prestige',
  'levelUp', 'eraUp', 'shelfComplete', 'crystalEpic', 'crystalMythic',
  'skillLearn', 'skillsReset', 'masteryUp', 'crystalStar', 'masteryStar', 'streakStep',
  'skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial', 'skinEquip', 'learnMaster', 'roadStamp',
  'placeSeal', 'highFive', 'passClaim', 'starLand', 'sealStep', 'perkSpend', 'bossDown',
]);
/** A cue that ends another's build-up: the chest stops rattling, the intro stops rising. */
const CUTS: Partial<Record<CueName, CueName[]>> = {
  chestOpen: ['chestShake'], introImpact: ['introRise'], logo: ['introRise', 'introDusk'],
  // Two ways of saying "somewhere else": the longer one has the word.
  arrival: ['travel'], perkSpend: ['perkFull'], bossDown: ['bossEnter', 'bossPhase'],
  // A reveal ends the door that led up to it (a skipped animation must not leave it grinding).
  moleCatch: ['moleRoll'],
  // The note of a Hold ends with whatever came of it.
  duelPerfect: ['duelHold'], duelParry: ['duelHold'], duelStrike: ['duelHold'], duelHurt: ['duelHold'], duelDodge: ['duelHold'], duelFinish: ['duelHold', 'titanGrunt', 'titanHurt'],
  // The stone that rolled up stops dead as its scene begins.
  skinCommon: ['vaultDoor', 'vaultRoll'], skinRare: ['vaultDoor', 'vaultRoll'], skinEpic: ['vaultDoor', 'vaultRoll'],
  skinLegendary: ['vaultDoor', 'vaultRoll'], skinCelestial: ['vaultDoor', 'vaultRoll'], skinPrimordial: ['vaultDoor', 'vaultRoll'],
  // A copy: the first second of its scene, then the two become one.
  dustPour: ['skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial'],
  // A scene that was skipped lands on its last picture, and leaving the Vault ends whatever still sings.
  reelStop: ['vaultDoor', 'vaultRoll', 'skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial'],
  uiClose: ['vaultRoll', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial'],
};
const OWN_FANFARE: CueName[] = ['dailyClaim', 'levelReward', 'goalClaim'];
/** Cues needed in the first seconds are mixed before the rest. */
const FIRST_CUES: CueName[] = [
  'introDusk', 'introFlash', 'introSweep', 'introRise', 'introImpact', 'logo',
  'uiPress', 'uiTap', 'uiOpen', 'uiClose', 'whoosh', 'thud', 'whooshLight', 'whooshHeavy', 'good', 'perfect',
  // slow to mix, and a player who never pauses can meet them within the first few rocks
  'jackpot', 'levelUp', 'crystalEpic', 'crystalMythic',
  'miss', 'splitStone', 'coin', 'buddyChip',
];

interface Voice {
  cue: CueName;
  src: AudioBufferSourceNode;
  /** Takes the floor away where another cue has one. */
  thin: BiquadFilterNode | null;
  gain: GainNode;
  pan: StereoPannerNode | null;
  prio: number;
  startAt: number;
  endAt: number;
  /** The blow it belongs to, 0 for none. */
  blow: number;
  /** It tells of something earned, and may be moved while it has not begun: how to play it again. */
  news?: { rate: number; step: number };
}

/** One stretch for which a gain steps back; `fall` and `rise` are its time constants. */
interface Step {
  from: number;
  until: number;
  level: number;
  fall: number;
  rise: number;
}

interface MusicVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  startAt: number;
  endAt: number;
}

interface Graph {
  ctx: AudioContext;
  buses: Record<BusName, GainNode>;
  /** The rare moment itself, which nothing steps in front of. */
  lead: GainNode;
  /** Each bus, stepping back for a louder one. */
  room: Record<BusName, GainNode>;
  /** The music, giving a blow its moment. */
  punch: GainNode;
  /** All effects at once: closed for the silence before a Primordial. */
  hold: GainNode;
  strips: Record<InstrumentName, GainNode>;
  musicVol: GainNode;
  duck: GainNode;
  sfxVol: GainNode;
  master: GainNode;
}

interface PlayOpts {
  delay?: number;
  at?: number;
  rate?: number;
  vol?: number;
  /** Which take of a cue with written steps. */
  step?: number;
  /** Go round for this many seconds. */
  loop?: number;
  /** More is to come: tuned takes end on the fifth or the ninth. */
  open?: boolean;
  /** Moves across: from and to, -1 left to 1 right. */
  pan?: readonly [number, number];
  /** Beside a great cue, not behind it. */
  beside?: boolean;
  /** Not part of the blow it falls into. */
  apart?: boolean;
}

/** C and F major pentatonic together: all that a tuned take may land on. */
const IN_SCALE: ReadonlySet<number> = new Set([0, 2, 4, 5, 7, 9]);

/**
 * Which take suits the chord that is playing: its root at rest, its fifth or ninth while more is to
 * come. Never the one heard last, and the one before that only if no other note of the chord is left: with every
 * take in the scale the second best still fits. `next` is the bag's own choice, which wins a tie.
 */
export function tuned(
  tones: readonly number[], chord: readonly [number, number, number] | null, open: boolean, semis: number, heard: readonly number[], next: number,
): number {
  const score = (i: number): number => {
    const pc = (((tones[i]! + semis) % 12) + 12) % 12;
    let s = i === next ? 0.1 : 0;
    if (i === heard[1]) s -= 2.5;
    if (!IN_SCALE.has(pc)) return s - 4;
    if (!chord) return s;
    const [root, third, fifth] = chord;
    if (open ? pc === fifth || pc === (root + 2) % 12 : pc === root) return s + 3;
    return s + (pc === root || pc === fifth ? 2 : pc === third ? 1 : 0);
  };
  let pick = -1;
  for (let i = 0; i < tones.length; i++) if (i !== heard[0] && (pick < 0 || score(i) > score(pick))) pick = i;
  return Math.max(0, pick);
}

/** The skin on the hammer: what it is made of, and how rare it is. */
function wornVoice(): { voice: SkinVoice; rarity: SkinRarity } | null {
  const look = skinModule(wornSkin() ?? '');
  return look ? { voice: look.voice ?? 'wood', rarity: look.def.rarity } : null;
}

/** Perceptual slider curve. */
const curve = (v: number): number => Math.pow(v, 1.6);
const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Transparent up to -2.5 dB, then rounds off: nothing can ever hard-clip. */
function limiterCurve(): Float32Array<ArrayBuffer> {
  const n = 2048;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    out[i] = Math.sign(x) * (a <= 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22));
  }
  return out;
}

type Mix = Omit<Graph, 'ctx'>;

type Stereo = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

/** Reverb tails are slow to compute, so each is made once, a slice at a time where there is time for that. */
interface Tail {
  pair: Stereo;
  channel: number;
  at: number;
  low: number;
}
const tails = new Map<string, Tail>();
/** Samples between two looks at the clock. */
const TAIL_STRIDE = 2048;

/** Work on a tail for `ms` at most. Returns it once it is whole, else null: call again. */
function growTail(rate: number, seconds: number, damping: number, preDelay: number, ms = Infinity): Stereo | null {
  const key = `${rate}|${seconds}|${damping}|${preDelay}`;
  const length = Math.floor(rate * seconds);
  const skip = Math.floor(rate * preDelay);
  let tail = tails.get(key);
  if (!tail) tails.set(key, (tail = { pair: [new Float32Array(length), new Float32Array(length)], channel: 0, at: skip, low: 0 }));
  const began = performance.now();
  while (tail.channel < 2) {
    const d = tail.pair[tail.channel]!;
    const stop = Math.min(length, tail.at + TAIL_STRIDE);
    let { low } = tail;
    for (let i = tail.at; i < stop; i++) {
      const t = (i - skip) / (length - skip);
      // The tail darkens as it dies, like a real room.
      low += damping * (1 - 0.6 * t) * (Math.random() * 2 - 1 - low);
      d[i] = low * (1 - t) * (1 - t) * (1 - t) * Math.min(1, (i - skip) / 300);
    }
    tail.low = low;
    tail.at = stop;
    if (stop >= length) {
      tail.channel++;
      tail.at = skip;
      tail.low = 0;
    }
    if (performance.now() - began >= ms) break;
  }
  return tail.channel < 2 ? null : tail.pair;
}

function impulse(ctx: BaseAudioContext, seconds: number, damping: number, preDelay: number): AudioBuffer {
  const pair = growTail(ctx.sampleRate, seconds, damping, preDelay)!;
  const ir = ctx.createBuffer(2, pair[0].length, ctx.sampleRate);
  pair.forEach((d, c) => ir.getChannelData(c).set(d));
  return ir;
}

/** The room round the effects and the hall round the synthesised band: seconds, damping, pre-delay. */
const ROOM_TAIL = [1.0, 0.45, 0.004] as const;
const HALL_TAIL = [2.4, 0.35, 0.018] as const;
/** What phones run at. Any other rate is computed after the first tap, in a quiet moment. */
const LIKELY_RATE = 48000;

type Job = () => void;

/**
 * The mixing desk. Exported so the loudness check can render cues through the real chain.
 * Everything is heard at once, dry; the two reverbs are slow to set up and go through `later`.
 */
export function buildMix(
  ctx: BaseAudioContext, level: { master: number; sfx: number; music: number }, later: (job: Job) => void = (job) => job(),
): Mix {
  const gainNode = (value: number): GainNode => {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  };

  const master = gainNode(level.master);
  master.connect(ctx.destination);
  const sum = gainNode(1);
  try {
    const limiter = ctx.createWaveShaper();
    limiter.curve = limiterCurve();
    sum.connect(limiter);
    limiter.connect(master);
  } catch {
    sum.connect(master);
  }

  const comp = ctx.createDynamicsCompressor();
  // Gentle: the loudness ladder between small and rare sounds has to survive it.
  comp.threshold.value = -10;
  comp.knee.value = 8;
  comp.ratio.value = 2.5;
  comp.attack.value = 0.003;
  comp.release.value = 0.2;
  comp.connect(sum);

  const hold = gainNode(1);
  hold.connect(comp);
  const sfxVol = gainNode(level.sfx);
  sfxVol.connect(hold);

  const punch = gainNode(1);
  punch.connect(sum);
  const duck = gainNode(1);
  duck.connect(punch);
  const musicVol = gainNode(level.music);
  musicVol.connect(duck);
  // Rounds off the top end of the synthesised band so hours of listening stay comfortable.
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 8000;
  soft.Q.value = 0.5;
  soft.connect(musicVol);

  const reverb = (seconds: number, damping: number, preDelay: number, wet: number, out: AudioNode): AudioNode | null => {
    try {
      const node = ctx.createConvolver();
      node.buffer = impulse(ctx, seconds, damping, preDelay);
      const g = gainNode(wet);
      node.connect(g);
      g.connect(out);
      return node;
    } catch {
      return null;
    }
  };
  const sendTo = (from: AudioNode, to: AudioNode | null, amount: number): void => {
    if (!to) return;
    const s = gainNode(amount);
    from.connect(s);
    s.connect(to);
  };
  const buses = {} as Record<BusName, GainNode>;
  const room = {} as Record<BusName, GainNode>;
  for (const name of BUS_NAMES) {
    buses[name] = gainNode(1);
    room[name] = gainNode(1);
    buses[name].connect(room[name]);
    room[name].connect(sfxVol);
  }
  const lead = gainNode(1);
  lead.connect(sfxVol);
  const outs: Array<{ out: AudioNode; send: number }> = [];
  const strips = {} as Record<InstrumentName, GainNode>;
  for (const name of INSTRUMENT_NAMES) {
    const inst = INSTRUMENTS[name];
    const g = gainNode(inst.level);
    let out: AudioNode = g;
    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.value = inst.pan;
      g.connect(pan);
      out = pan;
    }
    out.connect(soft);
    outs.push({ out, send: inst.send });
    strips[name] = g;
  }
  later(() => {
    const walls = reverb(...ROOM_TAIL, 0.8, sfxVol);
    for (const name of BUS_NAMES) sendTo(room[name], walls, BUS_SEND[name]);
    sendTo(lead, walls, BUS_SEND.reward);
  });
  later(() => {
    const hall = reverb(...HALL_TAIL, 0.9, soft);
    for (const { out, send } of outs) sendTo(out, hall, send);
  });
  return { master, musicVol, duck, sfxVol, strips, buses, lead, room, punch, hold };
}

// ---------- Stems ----------

/** Decoded samples at RENDER_RATE, whatever rate the decoding context runs at. */
function atRenderRate(buf: AudioBuffer): Float32Array {
  const src = buf.getChannelData(0);
  if (buf.sampleRate === RENDER_RATE) return src.slice();
  const step = buf.sampleRate / RENDER_RATE;
  const out = new Float32Array(Math.floor((src.length - 1) / step));
  for (let i = 0; i < out.length; i++) {
    const p = i * step;
    const k = p | 0;
    out[i] = src[k]! + (src[k + 1]! - src[k]!) * (p - k);
  }
  return out;
}

const stemsDone = new Set<string>();
let stemsReady = false;
let stemsLoading: Promise<void> | null = null;
const stemWaiters: Array<() => void> = [];

/**
 * Fetch and decode every stem once, should a pack be missing. One that cannot be had is synthesised
 * instead, so this always ends with a full set. Safe to call again with another context.
 */
export function loadStems(ctx: BaseAudioContext): Promise<void> {
  stemsLoading ??= Promise.all(STEM_NAMES.map(async (name) => {
    if (stemsDone.has(name)) return;
    try {
      setStem(name, atRenderRate(await decodeAudio(ctx, await fetchAudio(`stems/${name}.mp3`), true)));
    } catch {
      setStem(name, standIn(name));
    }
    stemsDone.add(name);
  })).then(() => {
    stemsReady = true;
    stemWaiters.splice(0).forEach((fn) => fn());
  });
  return stemsLoading;
}

/** A context to decode with before the first tap, or null where the browser has none or refuses it. */
function offline(): OfflineAudioContext | null {
  try {
    return typeof OfflineAudioContext === 'function' ? new OfflineAudioContext(1, 1, RENDER_RATE) : null;
  } catch {
    return null;
  }
}

/** A tap wants the whole machine for itself: nothing is mixed ahead until this long after one (ms). */
const QUIET_AFTER_TAP = 1500;
/** The reverbs come in later still: setting one up cannot be cut into slices. */
const QUIET_FOR_REVERB = 3000;
/** The most of a frame a slice of sound work may take (ms). */
const SLICE = 6;
/** A rock that has been struck but never followed by the next one no longer counts as open after this long (ms). */
const OPEN_AT_MOST = 12_000;
/** And how long the music waits for such a rock (ms). */
const BAND_WAITS = 2500;
/** Things asked for between the first tap and the desk being there: more than these can only be noise. */
const HELD_MOST = 12;
/** Between two pieces of work, so a frame always fits in between. */
const JOB_GAP = 36;
/** Rarely heard and slow to mix: made when first asked for. */
const ON_DEMAND: ReadonlySet<CueName> = new Set<CueName>(['catPurr', 'introDusk', 'lampClink']);

let setUpJobs = 0;
let lastJobAt = -1e9;

/** Sound is being set up or mixed around now, so a slow frame says nothing about the pictures. */
export function soundBusy(): boolean {
  return setUpJobs > 0 || Date.now() - lastJobAt < 250;
}

export function createSound(): SoundSystem {
  /** Made and started inside the first tap; the desk behind it follows a moment later. */
  let context: AudioContext | null = null;
  let graph: Graph | null = null;
  /** What was asked for in between, in order. */
  const held: Job[] = [];
  let installed = false;
  let muted = false;
  let music = true;
  let musicLevel = 0.8;
  let sfxLevel = 1;
  let haptics = true;
  let gestured = false;
  let lastTap = -1e9;
  /** The recorded music has its room; before that it would fall back to the synthesised band. */
  let bandReady = false;
  let lastBuzz = 0;
  let hidden = false;
  let fever = false;
  let resumeAskedAt = -1e9;
  let timer: ReturnType<typeof setInterval> | null = null;
  let recutUntil = 0;
  let recutNext = 0;
  let recutGap = 0.42;
  let nextJingle = 0;
  /** What each gain of the desk is stepping back for. */
  const steps = new Map<AudioParam, Step[]>();
  /** The last two takes of each tuned cue, newest first. */
  const heard = new Map<CueName, number[]>();
  let musicHold = 0;
  let benchTrait: RockTrait | null = null;
  let upgradeRun = 0;
  let upgradeAt = -10;
  /** The one cue asked for while the stems were still decoding. */
  let waiting: { cue: CueName; opts: PlayOpts; asked: number } | null = null;
  /** The rock is being struck or is opening; the frame belongs to the pictures. */
  let striking = 0;
  let blow = 0;
  let blowAt = -10;
  /** When a cue with a floor last started. */
  let floorAt = -10;
  /** How often each cue has come in a row. */
  const tired = new Map<CueName, { at: number; run: number }>();
  let swish: CueName = 'whooshLight';
  const layerTake = createBag(3);
  const gruntTake = createBag(GRUNTS);
  const hurtTake = createBag(HURTS);
  const pickTake = createBag(TOOL_TAKES);
  /** The last beat of a wind-up. */
  let beat = { at: -10, second: true };
  /** The blow that ended a Titan, and an egg that is ready. */
  let finishAt = -10;
  /** The last heavy blow in a duel, and how many more the Titan takes without a cry. */
  let struckAt = -10;
  let bears = 0;
  let eggAt = -10;
  /** Who comes along, as far as the game has said. */
  let lead: string | null = null;
  let chatterAt = 0;
  const air = createAir();
  let airReady = false;
  /** What the page asks for is no part of a blow, however soon after one it comes. */
  let fromPage = false;
  /** A pack failed: its cues are mixed here, as they are asked for or in quiet moments. */
  let mixing = false;
  let packsStarted = false;
  let outer: Scene = 'game';
  let titanFight = false;
  let titanRun = 0;
  let recutCut = 1;
  let cutsWon = 0;
  let megaRun = 0;
  let chain = 0;
  let chainAt = -10;
  let giantRun = 0;
  let giantAt = 0;
  let pulseNext = 0;
  let pulseUntil = 0;
  let countAt = 0;
  let frenzyPaidAt = -10;
  /** A great find has the room to itself until then: news waits. */
  let floorUntil = 0;
  /** Between a Radiant's blow and its chime, when nothing at all may begin. */
  let silentUntil = 0;
  let quietGoal = false;
  let lastPickup = -1;
  const lastKind = { coin: -1, gem: -1 };
  const pickupRun = { coin: 0, gem: 0 };
  /** Context time until which a rare moment owns the mix. */
  let fanfareUntil = 0;
  let deniedAt = -10;
  let rewardRun = 0;
  let rewardAt = -10;
  let specificAt = -10;
  let goldenOnBench = false;
  /** Where the bench stands (1 to 9): an arrival rings that place's chord. */
  let place = 1;
  const climbs = new Map<UiSound, { run: number; at: number }>();
  /** The skill learned last: its rank and branch speak through `learn` and `learnMaster`. */
  let learned = { step: 0, branch: 0 };
  let chipRate = 1;
  const voices: Voice[] = [];
  let band: MusicVoice[] = [];
  const lastStart = new Map<CueName, number>();
  const cache = new Map<string, AudioBuffer>();
  /** Rendered samples waiting for a context to turn them into buffers. */
  const rendered = new Map<string, Float32Array>();
  const arranger = new Arranger();
  const library = createTakeLibrary();
  /** Round robin over the synthesised takes of a cue. */
  const bags = new Map<CueName, () => number>();
  const variantOf = (cue: CueName, count: number): number => {
    let next = bags.get(cue);
    if (!next) bags.set(cue, next = createBag(count));
    return next();
  };

  // ---------- Context ----------

  function openContext(): AudioContext | null {
    const w = typeof window === 'undefined' ? undefined : (window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    });
    const Ctor = w?.AudioContext ?? w?.webkitAudioContext;
    return Ctor ? new Ctor() : null;
  }

  /** The dry desk, so that the first sound is out at once; everything slower waits its turn. */
  function build(ctx: AudioContext): Graph {
    const jobs: Job[] = [];
    const reverbs: Job[] = [];
    const mix = buildMix(ctx, {
      master: muted ? 0 : MASTER_GAIN,
      sfx: curve(sfxLevel) * SFX_GAIN,
      music: curve(musicLevel) * MUSIC_GAIN,
    }, (job) => reverbs.push(job));
    jobs.push(
      () => loadPacks(ctx),
      // The recorded soundtrack plays straight into the music volume (it is mastered already).
      () => {
        try {
          arranger.attach(ctx, mix.musicVol);
        } finally {
          bandReady = true; // without the recordings the synthesised band still plays
        }
      },
    );
    setUpJobs = jobs.length;
    const born = Date.now();
    const next = (): void => {
      // the first tap may have been a blow: the band sets up its room once that rock has been seen to
      if (rockOpen() && Date.now() - born < BAND_WAITS) {
        setTimeout(next, JOB_GAP * 3);
        return;
      }
      try {
        jobs.shift()!();
      } catch {
        // That part stays dry.
      }
      lastJobAt = Date.now();
      setUpJobs = jobs.length;
      if (jobs.length) setTimeout(next, JOB_GAP);
    };
    setTimeout(next, JOB_GAP);
    const slices = [ROOM_TAIL, HALL_TAIL].map(([seconds, damping, delay]) => (): boolean =>
      growTail(ctx.sampleRate, seconds, damping, delay, SLICE) !== null);
    // a tail, then the reverb that wants it, then the next pair
    inQuiet([...reverbs.flatMap((connect, i) => [slices[i]!, connect]), () => arranger.raiseHall(SLICE)], QUIET_FOR_REVERB);
    return { ctx, ...mix };
  }

  /** The desk is made on the task after the tap, and what the tap set off is heard from it. */
  function setUp(ctx: AudioContext): void {
    try {
      graph = build(ctx);
      for (const job of held.splice(0)) job();
      syncTimer();
    } catch {
      // Audio is optional; the game must never break because of it.
    }
  }

  /** Between the first tap and the desk: keep what is asked for until it can be heard. */
  function hold(job: Job): boolean {
    if (graph || !context) return false;
    if (held.length < HELD_MOST) held.push(job);
    return true;
  }

  const rockOpen = (): boolean => striking > 0 && Date.now() - striking < OPEN_AT_MOST;

  /** Called from a user gesture: create the context and ask it to run. */
  function unlock(e?: Event): void {
    if (e && isTick(e)) return;
    gestured = true;
    lastTap = Date.now();
    try {
      if (hidden) return;
      if (!context) {
        const made = openContext();
        if (!made) return;
        context = made;
        setTimeout(() => setUp(made), 0);
      }
      const ctx = context;
      if (ctx.state !== 'running' && ctx.state !== 'closed') {
        resumeAskedAt = Date.now();
        void Promise.resolve(ctx.resume()).then(syncTimer, () => {});
        // Older iOS Safari only unlocks once a source has been started inside a gesture.
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        src.connect(ctx.destination);
        src.onended = () => src.disconnect();
        src.start(0);
      }
      syncTimer();
    } catch {
      // Audio is optional; the game must never break because of it.
    }
  }

  /** True when something scheduled now will actually be heard. */
  function live(): boolean {
    if (!graph || muted || hidden) return false;
    const state = graph.ctx.state;
    if (state === 'running') return true;
    return state !== 'closed' && Date.now() - resumeAskedAt < 400;
  }

  // ---------- Buffers ----------

  function buffered(key: string, render: () => Float32Array): AudioBuffer {
    let buf = cache.get(key);
    if (!buf) {
      const data = rendered.get(key) ?? render();
      rendered.delete(key);
      buf = graph!.ctx.createBuffer(1, data.length, RENDER_RATE);
      buf.getChannelData(0).set(data);
      cache.set(key, buf);
    }
    return buf;
  }

  const buffer = (name: CueName, variant: number): AudioBuffer =>
    buffered(`${name}:${variant}`, () => renderCue(name, variant));

  /** Only used by the synthesised band, should the recordings fail to decode. */
  const sample = (name: InstrumentName, zone: number): Clip => {
    const key = `@${name}:${zone}`;
    const baked = clipOf(key);
    if (baked) return baked;
    const buf = buffered(key, () => renderInstrument(name, zone));
    return { buffer: buf, start: 0, dur: buf.duration };
  };

  /** Fetch everything that is mixed already, what the first minute needs first. */
  function loadPacks(ctx: BaseAudioContext | null): void {
    if (packsStarted) return;
    if (!ctx && !offline()) return; // asked again once there is a context
    packsStarted = true;
    const film = outer === 'title';
    void (async () => {
      const get = async (name: Parameters<typeof loadPack>[0], urgent = false): Promise<void> => {
        if (await loadPack(name, ctx, urgent)) {
          lastJobAt = Date.now();
          replay();
        } else mixHere(ctx);
      };
      if (film) await get('intro', true);
      await get('first', true);
      for (const name of ['band', 'more', 'vault', 'world', 'titan'] as const) await get(name);
      if (!film) await get('intro');
      library.load('vault');
      // Last of all, and only then: the throats, as bytes, so that a Titan speaks at once; and the air of the place.
      await fetchThroats();
      airReady = true;
      breathe();
    })();
  }

  /** The throat of the Titan on stage. Its cues say so themselves should it not come. */
  function loadThroat(): void {
    if (!graph) return;
    const { ctx } = graph;
    void loadPack(`titan${onStage() + 1}` as Parameters<typeof loadPack>[0], ctx, true).then((ok) => (ok ? replay() : mixHere(ctx)));
  }

  heeds.titan = loadThroat;

  /** A cue asked for while its file was still on the way is played if that was only just now. */
  function replay(): void {
    const w = waiting;
    waiting = null;
    if (w && Date.now() - w.asked < 700) play(w.cue, w.opts);
  }

  /** The way without packs: decode the stems (or stand in for them) and mix cue by cue. */
  function mixHere(ctx: BaseAudioContext | null): void {
    if (mixing) return;
    const decoder = stemsReady ? null : ctx ?? offline();
    if (!stemsReady && !decoder) return;
    mixing = true;
    const go = (): void => {
      replay();
      setTimeout(prewarm, 30);
    };
    if (stemsReady) go();
    else {
      stemWaiters.push(go);
      void loadStems(decoder!);
    }
  }

  /**
   * One piece of work after another, only while nobody is tapping and no rock is open. One that returns
   * false is not finished and is called again.
   */
  function inQuiet(queue: Array<() => void | boolean>, after = QUIET_AFTER_TAP): void {
    const step = (): void => {
      try {
        const wait = lastTap + after - Date.now();
        if (wait > 0 || setUpJobs > 0 || rockOpen()) {
          setTimeout(step, Math.max(JOB_GAP, wait));
          return;
        }
        if (queue[0]?.() !== false) queue.shift();
        lastJobAt = Date.now();
        if (queue.length) setTimeout(step, JOB_GAP);
      } catch {
        // That part stays dry, or is mixed on demand. The rest goes on.
        queue.shift();
        if (queue.length) setTimeout(step, JOB_GAP);
      }
    };
    setTimeout(step, 30);
  }

  /** Mix what no pack brought, so that neither the first tap nor the first big moment stutters. */
  function prewarm(): void {
    const queue: Job[] = [];
    const cueJobs = (name: CueName): void => {
      const def: CueDef = CUES[name];
      // Cues with recorded takes are only synthesised if asked for before those arrive, unless
      // the page was opened from disk and they never will.
      if (name in TAKES && typeof location !== 'undefined' && location.protocol !== 'file:') return;
      if (ON_DEMAND.has(name)) return;
      const takes = def.steps ?? def.variants ?? 1;
      for (let v = 0; v < takes; v++) {
        // Of the Titans only the one on stage: the others are mixed should they ever be asked for.
        if (THROATS.has(name) && Math.floor((v * 8) / takes) !== onStage()) continue;
        const key = `${name}:${v}`;
        if (onItsWay(key)) continue;
        queue.push(() => {
          if (!cache.has(key) && !rendered.has(key)) rendered.set(key, renderCue(name, v));
        });
      }
    };
    FIRST_CUES.forEach(cueJobs);
    // the layer played over the soundtrack would otherwise be rendered in the middle of play
    for (const name of LAYER_INSTRUMENTS) {
      for (const zone of INSTRUMENTS[name].zones) {
        const key = `@${name}:${zone}`;
        if (onItsWay(key)) continue;
        queue.push(() => {
          if (!cache.has(key) && !rendered.has(key)) rendered.set(key, renderInstrument(name, zone));
        });
      }
    }
    for (const name of Object.keys(CUES) as CueName[]) if (!FIRST_CUES.includes(name)) cueJobs(name);
    inQuiet(queue);
  }

  // ---------- Effect voices ----------

  function release(v: Voice): void {
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
    v.src.onended = null;
    v.src.disconnect();
    v.thin?.disconnect();
    v.gain.disconnect();
    v.pan?.disconnect();
  }

  /** Fade a voice out in a few milliseconds; its nodes disconnect when it ends. */
  function kill(v: Voice, fade = 0.012): void {
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
    try {
      const now = graph!.ctx.currentTime;
      // Not audible yet (or not at all): no fade needed.
      if (graph!.ctx.state !== 'running' || fade <= 0 || v.startAt > now) {
        v.src.stop();
        release(v);
        return;
      }
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(0, now, fade / 3);
      v.src.stop(now + fade);
    } catch {
      release(v);
    }
  }

  function stopAll(fade = 0.02): void {
    for (const v of [...voices]) kill(v, fade);
  }

  function prune(): void {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    for (let i = voices.length - 1; i >= 0; i--) {
      if (voices[i]!.endAt < now - 0.02) release(voices[i]!);
    }
    band = band.filter((v) => v.endAt >= now - 0.02);
  }

  /** Make room for a voice of the given priority, or report that there is none. */
  function claimSlot(cue: CueName, prio: number): boolean {
    prune();
    const pool = POOLS.find((p) => p.cues.includes(cue));
    if (pool) {
      const same = voices.filter((v) => pool.cues.includes(v.cue));
      if (same.length >= pool.max) kill(same[0]!);
    }
    if (voices.length < MAX_VOICES) return true;
    let victim: Voice | null = null;
    for (const v of voices) {
      if (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.startAt < victim.startAt)) victim = v;
    }
    if (!victim || victim.prio > prio) return false;
    kill(victim);
    return true;
  }

  /** Let a voice go so that it is silent at `at`. One that would hardly have begun by then never does. */
  function trim(v: Voice, at: number, fade = 0.04): void {
    if (at >= v.endAt) return;
    const now = graph!.ctx.currentTime;
    if (at - Math.max(now, v.startAt) < WORTH_HEARING) {
      kill(v);
      return;
    }
    const from = Math.max(now, v.startAt, at - fade);
    v.gain.gain.cancelScheduledValues(from);
    v.gain.gain.setTargetAtTime(0, from, (at - from) / 4);
    v.endAt = at;
    v.src.stop(at);
  }

  /** The first moment in [from, to) at which this blow already has all its voices, and who sounds then. */
  function crowdAt(from: number, to: number): { at: number; mine: Voice[] } | null {
    const mine = voices.filter((v) => v.blow === blow && v.startAt < to && v.endAt > from);
    const times = [from, ...mine.map((v) => v.startAt).filter((x) => x > from)].sort((a, b) => a - b);
    for (const at of times) {
      const now = mine.filter((v) => v.startAt <= at && v.endAt > at);
      if (now.length >= BLOW_VOICES) return { at, mine: now };
    }
    return null;
  }

  /**
   * Until when one more voice may sound in this blow. Where it gets too crowded whoever matters least
   * goes, and that may be the new one; but only then, so that what came before is heard.
   */
  function roomInBlow(cue: CueName, from: number, to: number): number {
    for (;;) {
      const crowd = crowdAt(from, to);
      if (!crowd) return to;
      let least = crowd.mine[0]!;
      for (const v of crowd.mine) if (outRank(v.cue) < outRank(least.cue)) least = v;
      if (outRank(least.cue) >= outRank(cue)) return crowd.at;
      trim(least, crowd.at);
    }
  }

  const startBlow = (): void => {
    blow++;
    blowAt = graph?.ctx.currentTime ?? -10;
  };

  /** Level of a cue that keeps coming (dB). */
  function weariness(cue: CueName, at: number): number {
    const t = tired.get(cue);
    const run = t && at - t.at < TIRED_IN ? t.run + 1 : 0;
    tired.set(cue, { at, run });
    return Math.max(TIRED_MOST, TIRED * Math.max(0, run - 1));
  }

  function inTune(cue: CueName, tones: readonly number[], at: number, open: boolean, rate: number): number {
    const before = heard.get(cue) ?? [];
    const pick = tuned(tones, arranger.chordAt(at), open, Math.round(12 * Math.log2(rate)), before, variantOf(cue, tones.length));
    heard.set(cue, [pick, before[0] ?? -1]);
    return pick;
  }

  function play(cue: CueName, opts: PlayOpts = {}): Voice | null {
    if (!live() || sfxLevel <= 0) return null;
    const { ctx, buses } = graph!;
    const def: CueDef = CUES[cue];
    const now = ctx.currentTime;
    const at = opts.at ?? now + (opts.delay ?? 0);
    const last = lastStart.get(cue);
    if (last !== undefined && Math.abs(at - last) < (COOLDOWN[cue] ?? 0.025)) return null;
    if (GENERIC.has(cue) && now - specificAt < (cue === 'celebrate' ? 1.5 : 0.15)) return null;
    // A reveal screen's generic cheer never piles on top of the moment's own fanfare.
    if (cue === 'celebrate' && now < fanfareUntil) return null;
    const variants = def.variants ?? 1;
    const take = library.pick(cue);
    let clip: Clip | null = take && { buffer: take.buffer, start: take.offset, dur: take.buffer.duration - take.offset };
    if (!clip) {
      const v = def.steps ? Math.min(def.steps - 1, Math.max(0, opts.step ?? 0))
        : def.tones ? inTune(cue, def.tones, at, !!opts.open, opts.rate ?? 1) : variants > 1 ? variantOf(cue, variants) : 0;
      // Where recorded takes exist, only the first is packed to cover for them.
      clip = clipOf(`${cue}:${v}`) ?? (def.steps ? null : clipOf(`${cue}:0`));
      if (!clip) {
        // A throat is asked for late: where nothing else could be had there is nothing to wait for.
        const coming = !(mixing && THROATS.has(cue)) && onItsWay(`${cue}:${def.steps || !(cue in TAKES) ? v : 0}`);
        if (coming || !stemsReady) {
          waiting = { cue, opts, asked: Date.now() };
          if (!coming) mixHere(ctx);
          return null;
        }
        const buf = buffer(cue, v);
        clip = { buffer: buf, start: 0, dur: buf.duration };
      }
    }
    let rate = opts.rate ?? 1;
    let vol = opts.vol ?? 1;
    // Repeating sounds never come out twice at quite the same pitch or weight. Settled before the blow is
    // asked for room: a slower take lasts longer, and would outstay its place as a sixth voice.
    if (take || variants > 1) {
      const spread = def.jitter ?? 0.03;
      rate *= 1 - spread + Math.random() * spread * 2;
      vol *= 0.84 + Math.random() * 0.16;
    }
    const inBlow = now - blowAt < BLOW_LASTS && !fromPage && !opts.apart ? blow : 0;
    const until = inBlow ? roomInBlow(cue, at, at + clip.dur / rate) : Infinity;
    if (until - at < Math.min(WORTH_HEARING, clip.dur / 2)) return null;
    if (!claimSlot(cue, def.prio)) return null;
    if (SPECIFIC.has(cue)) {
      specificAt = now;
      for (const v of voices.filter((x) => GENERIC.has(x.cue) && now - x.startAt < 0.15)) kill(v);
    }
    const cut = CUTS[cue];
    if (cut) {
      for (const v of voices.filter((x) => cut.includes(x.cue))) {
        kill(v, 0.16);
        // It took the music and the other effects away for as long as it meant to last.
        if (isGrand(v.cue) || HOLDS_MUSIC.has(v.cue)) giveBack();
      }
    }
    lastStart.set(cue, at);
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    if (def.prio <= 3 && !def.steps && !TIRELESS.has(cue)) vol *= db(weariness(cue, at));
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    let thin: BiquadFilterNode | null = null;
    if (isDeep(cue)) {
      if (Math.abs(at - floorAt) < FLOOR_GAP) {
        thin = ctx.createBiquadFilter();
        thin.type = 'highpass';
        thin.frequency.value = 170;
        src.connect(thin);
        thin.connect(gain);
      } else floorAt = at;
    }
    if (!thin) src.connect(gain);
    let pan: StereoPannerNode | null = null;
    if (opts.pan && typeof ctx.createStereoPanner === 'function') {
      pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(opts.pan[0], at);
      pan.pan.linearRampToValueAtTime(opts.pan[1], at + clip.dur * 0.8);
      gain.connect(pan);
    }
    (pan ?? gain).connect(def.grand || opts.beside ? graph!.lead : buses[def.bus]);
    const length = opts.loop ?? clip.dur / rate;
    if (opts.loop) {
      src.loop = true;
      src.loopStart = clip.start;
      src.loopEnd = clip.start + clip.dur;
      // Comes from afar and leaves the same way.
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(vol, at + 0.8);
      gain.gain.setValueAtTime(vol, at + length - 0.8);
      gain.gain.linearRampToValueAtTime(0, at + length);
    }
    const voice: Voice = { cue, src, thin, gain, pan, prio: def.prio, startAt: at, endAt: at + length, blow: inBlow };
    if (def.grand) {
      // One great voice at a time: the picture of the moment is the new one's.
      for (const v of voices) if (isGrand(v.cue) && v.startAt < at && v.endAt > at) v.gain.gain.setTargetAtTime(GRAND, at, 0.05);
    }
    voices.push(voice);
    src.onended = () => release(voice);
    src.start(at, clip.start);
    // Its neighbour in the pack must never be heard.
    src.stop(voice.endAt); // not a moment later than the voice rules count with
    if (until < voice.endAt - 0.001) trim(voice, until);
    if (def.duck) duck(def.duck, Math.min(def.duckTo ?? 0.42, def.grand ? GRAND : 1), at - now);
    makeRoom(def, at - now, length);
    if (def.prio >= 5 && def.duck) fanfareUntil = Math.max(fanfareUntil, at + Math.min(1.6, def.dur));
    return voice;
  }

  /** News of what was earned: told one after another, and never over a great find. */
  function jingle(cue: CueName, delay: number, rate = 1, step = 0): void {
    if (!live()) return;
    const now = graph!.ctx.currentTime;
    const last = Math.max(now + 2.6, floorUntil + 1);
    let at = Math.min(Math.max(now + delay, nextJingle, floorUntil), last);
    // At the end of the queue there is room for one, not for all who are left: the weightiest is told.
    if (at >= last) {
      const there = voices.filter((v) => v.news && Math.abs(v.startAt - at) < 0.4);
      if (there.some((v) => v.prio >= CUES[cue].prio)) return;
      for (const v of there) {
        kill(v);
        lastStart.delete(v.cue);
      }
    }
    if (isGrand(cue) && delay > 0) {
      for (const v of voices) if (isGrand(v.cue)) at = Math.max(at, v.startAt + (v.endAt - v.startAt) * SAID);
    }
    const voice = play(cue, { at, rate, step });
    if (!voice) return;
    nextJingle = at + 0.5;
    voice.news = { rate, step };
  }

  /** Take back all news that has not begun: a great find is about to have the floor. */
  function takeBack(): Voice[] {
    const now = graph?.ctx.currentTime ?? 0;
    const back = voices.filter((v) => v.news && v.startAt > now).sort((a, b) => a.startAt - b.startAt);
    for (const v of back) {
      kill(v);
      lastStart.delete(v.cue);
    }
    return back;
  }

  /** The room is the find's until `until`; then what was taken back is told, in its order. */
  function giveFloor(until: number, back: Voice[]): void {
    floorUntil = nextJingle = until;
    for (const v of back) jingle(v.cue, 0.01, v.news!.rate, v.news!.step);
  }

  // ---------- Music ----------

  /**
   * Step a gain back and let it return, `fall` and `rise` being the time constants. Steps may overlap
   * and may be booked ahead: the deepest of the moment counts, and none takes back another.
   */
  function stepBack(gain: AudioParam, seconds: number, level: number, delay: number, fall: number, rise: number): void {
    const now = graph!.ctx.currentTime;
    const from = now + Math.max(0, delay);
    const list = (steps.get(gain) ?? []).filter((s) => s.until >= now);
    list.push({ from, until: from + seconds, level, fall, rise });
    steps.set(gain, list);
    gain.cancelScheduledValues(now);
    const times = [...new Set([now, ...list.flatMap((s) => [s.from, s.until])])].filter((t) => t >= now).sort((a, b) => a - b);
    let was = 1;
    for (const t of times) {
      let deep: Step | null = null;
      for (const s of list) if (s.from <= t && s.until > t && (!deep || s.level < deep.level)) deep = s;
      const ended = list.find((s) => s.until === t);
      const to = deep ? deep.level : 1;
      // Without either, whatever is under way at this moment simply goes on.
      if (deep && (t === now || to !== was)) gain.setTargetAtTime(to, t, ended && to > was ? ended.rise : deep.fall);
      else if (!deep && ended) gain.setTargetAtTime(1, t, ended.rise);
      was = to;
    }
  }

  /** Step the music back for a moment so a big sound has room. */
  function duck(seconds: number, level: number, delay = 0): void {
    if (graph) stepBack(graph.duck.gain, seconds, level, delay, 0.07, 0.55);
  }

  /** What a cue takes from the buses beside it. Down in about 10 ms, back in about 250. */
  function makeRoom(def: CueDef, delay: number, length: number): void {
    const { room, punch } = graph!;
    if (def.grand) {
      for (const name of BUS_NAMES) stepBack(room[name].gain, Math.min(2, length * 0.6), GRAND, delay, 0.004, 0.09);
    } else if (def.bus === 'reward' && def.prio >= 3) {
      stepBack(room.small.gain, Math.min(0.6, length * 0.5), db(-9), delay, 0.004, 0.09);
    } else if (def.bus === 'blow' && def.prio >= 3) {
      stepBack(punch.gain, 0.08, db(-2), delay, 0.004, 0.05);
    }
  }

  /** The dark before a Primordial: no music, no effects, no echo of either. */
  function goDark(): void {
    if (!graph) return;
    for (const v of voices.filter((x) => x.cue === 'vaultRoll')) kill(v, 0.1); // or it is there again when the dark ends
    stepBack(graph.duck.gain, DARK, 0, 0, 0.03, 0.4);
    stepBack(graph.hold.gain, DARK, 0, 0, 0.03, 0.01);
  }

  /** What stood aside for a great cue that is cut short comes back now. */
  function giveBack(): void {
    const now = graph!.ctx.currentTime;
    for (const node of [graph!.duck, ...BUS_NAMES.map((n) => graph!.room[n])]) {
      steps.delete(node.gain);
      node.gain.cancelScheduledValues(now);
      node.gain.setTargetAtTime(1, now, 0.3);
    }
  }

  const isDark = (): boolean => !!graph && (steps.get(graph.hold.gain) ?? []).some((s) => s.until > graph!.ctx.currentTime);

  function endDark(): void {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    const { gain } = graph.hold;
    steps.delete(gain);
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(1, now, 0.002);
  }

  function playNote(n: Note): void {
    const { ctx, strips } = graph!;
    if (band.length >= MAX_MUSIC_VOICES) return;
    const inst = INSTRUMENTS[n.inst];
    const zone = zoneFor(n.inst, n.midi);
    const clip = sample(n.inst, zone);
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    const rate = Math.pow(2, (n.midi - zone) / 12);
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    const g = gain.gain;
    const at = Math.max(n.at, ctx.currentTime);
    let end: number;
    if (inst.loop) {
      src.loop = true;
      src.loopStart = clip.start;
      src.loopEnd = clip.start + clip.dur;
      const attack = Math.min(inst.attack, n.dur * 0.6);
      g.setValueAtTime(0, at);
      g.linearRampToValueAtTime(n.vel, at + attack);
      g.setValueAtTime(n.vel, at + n.dur);
      g.setTargetAtTime(0, at + n.dur, inst.release / 2);
      end = at + n.dur + inst.release * 3;
    } else {
      end = at + clip.dur / rate;
      g.setValueAtTime(n.vel, at);
      if (inst.release > 0 && at + n.dur < end) {
        g.setTargetAtTime(0, at + n.dur, inst.release / 2);
        end = Math.min(end, at + n.dur + inst.release * 3);
      }
    }
    src.connect(gain);
    gain.connect(strips[n.inst]);
    const voice: MusicVoice = { src, gain, startAt: at, endAt: end };
    band.push(voice);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      const i = band.indexOf(voice);
      if (i >= 0) band.splice(i, 1);
    };
    src.start(at, clip.start);
    src.stop(end);
  }

  /** Let go of every music voice still sounding at `at`. */
  function cutMusic(at: number, fade: number): void {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    const from = Math.max(at, now);
    for (const v of [...band]) {
      try {
        if (v.startAt >= from - 0.001 || graph.ctx.state !== 'running' || fade <= 0) {
          v.src.stop();
          v.src.disconnect();
          v.gain.disconnect();
          band.splice(band.indexOf(v), 1);
          continue;
        }
        if (v.endAt <= from) continue;
        const g = v.gain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(from);
        else g.cancelScheduledValues(from);
        g.setTargetAtTime(0, from, fade / 4);
        v.endAt = Math.min(v.endAt, from + fade);
        v.src.stop(v.endAt);
      } catch {
        // A voice that already ended needs nothing.
      }
    }
  }

  function stopMusic(fade: number): void {
    cutMusic(graph?.ctx.currentTime ?? 0, fade);
    arranger.reset();
  }

  function setFever(on: boolean): void {
    fever = on;
    const from = graph ? graph.ctx.currentTime + 0.08 : 0;
    const at = arranger.setFever(on, from);
    cutMusic(at, 0.25);
  }

  // ---------- Scheduler: music and re-cut tension ----------

  const musicWanted = (): boolean => music && musicLevel > 0;

  function syncTimer(): void {
    const wanted = !!graph && !muted && !hidden && (musicWanted() || recutUntil > 0 || pulseUntil > 0);
    if (wanted && timer === null) {
      timer = setInterval(tick, TICK_MS);
      tick();
    } else if (!wanted && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function tick(): void {
    try {
      if (!graph || graph.ctx.state !== 'running' || muted || hidden) return;
      const now = graph.ctx.currentTime;
      if (recutUntil > 0) {
        if (now > recutUntil) {
          recutUntil = 0;
          syncTimer();
        } else {
          while (recutNext < now + LOOKAHEAD) {
            play('recutTick', { apart: true, at: Math.max(now, recutNext), rate: 1 + (0.42 - recutGap) * 0.9 });
            recutNext = Math.max(now, recutNext) + recutGap;
            recutGap = Math.max(0.21 - recutCut * 0.025, recutGap * 0.93);
          }
        }
      }
      if (pulseUntil > 0) {
        while (pulseNext < Math.min(now + LOOKAHEAD, pulseUntil)) {
          play('feverPulse', { at: Math.max(now, pulseNext), apart: true });
          pulseNext = Math.max(now, pulseNext) + FEVER_BAR;
        }
        if (countAt > 0 && now + LOOKAHEAD / 2 > countAt) {
          play('frenzyCount', { at: Math.max(now, countAt), apart: true });
          countAt = 0;
        }
      }
      if (musicWanted() && bandReady && now >= musicHold) {
        prune();
        for (const n of arranger.schedule(now, now + LOOKAHEAD)) playNote(n);
      }
    } catch {
      // Never let the scheduler throw.
    }
  }

  /** The room holds its breath: the blow is heard, then everything but the held air sinks away until the chime. */
  function hush(): void {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    for (const v of [...voices]) if (!v.news) trim(v, now + 0.42, 0.3);
    for (const name of ['blow', 'small', 'voice'] as const) {
      const g = graph.buses[name].gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0.1, now + 0.12, 0.06);
      g.setTargetAtTime(1, now + CHIME_BY, 0.05);
    }
  }

  /** The Radiant's one note. Whatever else its rock earned is told once it has had its moment. */
  function chime(): void {
    const now = graph!.ctx.currentTime;
    const back = takeBack();
    silentUntil = 0;
    for (const name of ['blow', 'small', 'voice'] as const) {
      const g = graph!.buses[name].gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(1, now, 0.05);
    }
    play('radiantChime', { step: place - 1 });
    giveFloor(now + CHIME_ALONE, back);
  }

  function silence(cue: CueName, fade = 0.012): void {
    for (const v of voices.filter((x) => x.cue === cue)) kill(v, fade);
  }

  function stopPulse(): void {
    pulseUntil = 0;
    countAt = 0;
    silence('feverPulse', 0.12);
    silence('frenzyCount', 0.05);
    syncTimer();
  }

  /** The air of where we are. A Titan needs all of it, and the title has its own film. */
  function breathe(): void {
    if (!graph || !airReady) return;
    const scene: Scene = titanFight ? 'titan' : outer;
    const on = sfxLevel > 0 && !muted && (scene === 'game' || scene === 'dig');
    air.go(graph.ctx, graph.duck, on ? (scene === 'dig' ? 10 : place) : 0, curve(sfxLevel));
  }

  const buddyNow = (): string => (speaking.buddy ?? lead ?? 'pip');

  /** What has a throat never says it twice alike. */
  const living = (): { rate: number; vol: number } => ({ rate: 0.95 + Math.random() * 0.1, vol: 0.8 + Math.random() * 0.2 });

  /** The names that mean someone: the scene says who (speaks.ts), and here they get their voice. */
  function someone(kind: UiSound): boolean {
    const now = graph!.ctx.currentTime;
    const who = onStage();
    switch (kind) {
      case 'titanBreak': {
        // Its body fell with the last blow, if there was one: what is left is the word, and the motif with it.
        const fell = now - finishAt < FALLING;
        if (!fell) play('titanBreak', { step: who });
        play('titanYield', { step: who, delay: fell ? 0 : 1.6, beside: true });
        // The music stays low under the prize.
        duck(5.5, 0.22, fell ? 2 : 3.6);
        return true;
      }
      case 'bossEnter':
        // The heart of a beaten Titan sits down in its place: no roar for that.
        if (now - finishAt >= FALLING) return false;
        finishAt = -10; // the fall ends here: the next one to step in roars again
        play('thud', { beside: true });
        return true;
      case 'titanWake':
        // Only a breath behind the bench: the walk-in belongs to the duel.
        play('titanGrunt', { step: who * GRUNTS + gruntTake(), ...living() });
        return true;
      case 'titanIntro': case 'titanPhase': case 'titanHeld': case 'duelLaugh':
        if (kind === 'titanIntro') finishAt = -10;
        play(UI_CUE[kind], { step: who });
        return true;
      case 'duelWindup': {
        const second = speaking.beat ? speaking.beat === 2 : !beat.second && now - beat.at < SECOND_BEAT;
        // A new string of blows: it draws breath.
        if (now - beat.at > 1.6) play('titanGrunt', { step: who * GRUNTS + gruntTake(), rate: living().rate, vol: db(-6) * living().vol });
        beat = { at: now, second };
        const verb = Math.max(0, VERBS.indexOf(speaking.verb));
        const side = Math.sign(speaking.side) || 0;
        play('duelWindup', {
          step: verb * 2 + (second ? 1 : 0),
          rate: 0.99 + Math.random() * 0.02, // so little that a rise stays a rise
          pan: speaking.verb === 'dodge' ? (second ? [side * 0.45, side] : [0, side * 0.45]) : undefined,
        });
        return true;
      }
      case 'duelDodge':
        play('duelDodge', { pan: [0, Math.sign(speaking.away ?? -speaking.side) * 0.9 || 0] });
        return true;
      case 'duelHold': {
        const v = play('duelHold');
        if (v) trim(v, now + Math.min(LONGEST_HOLD, speaking.hold), 0.03);
        return true;
      }
      case 'duelFinish':
        stepBack(graph!.hold.gain, HELD_BREATH, 0, 0, 0.004, 0.002);
        stepBack(graph!.duck.gain, HELD_BREATH + 0.1, 0, 0, 0.01, 0.4);
        finishAt = now;
        play('duelFinish', { delay: HELD_BREATH + 0.012 });
        play('titanBreak', { step: who, delay: HELD_BREATH + 0.16, vol: db(-2), beside: true });
        return true;
      case 'buddyCall':
        // Nobody knows yet who is in there: it only knocks.
        if (now - eggAt < 0.3) {
          play('eggCrack', { step: 2 });
          return true;
        }
        // Asked for by name: one that was only booked (at the trick, at work) gives way.
        for (const v of voices.filter((x) => x.cue === 'buddyCall' && x.startAt > now)) kill(v);
        lastStart.delete('buddyCall');
        play('buddyCall', { step: Math.max(0, CALLERS.indexOf(buddyNow())) });
        return true;
      case 'buddyHatch': {
        const rank = BUDDIES.find((b) => b.id === buddyNow())?.rarity ?? 'COMMON';
        play('buddyHatch', { step: ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'CELESTIAL'].indexOf(rank) });
        // Its call belongs to the first look, and the scene knows when that is: it sends `buddyCall` itself.
        return true;
      }
      case 'buddyEquip':
        play('buddyEquip');
        play('buddyCall', { step: Math.max(0, CALLERS.indexOf(buddyNow())), delay: 0.42, vol: db(-3) });
        return true;
      case 'buddyPick':
        // Work in the background: never over a rare moment.
        if (now < fanfareUntil) return true;
        play('buddyPick', { step: TOOLS.indexOf(TOOL_OF[lead ?? 'pip'] ?? 'metal') * TOOL_TAKES + pickTake(), rate: chipRate });
        if (!lead) return true;
        if (chatterAt === 0 || now > chatterAt) {
          if (chatterAt > 0) play('buddyCall', { step: Math.max(0, CALLERS.indexOf(lead)), delay: 0.5, vol: db(CHATTER_LEVEL) });
          chatterAt = now + CHATTER[0] + Math.random() * (CHATTER[1] - CHATTER[0]);
        }
        return true;
      default:
        return false;
    }
  }

  /** The Titan's own music covers whatever scene the page is in. */
  function applyScene(): void {
    const scene: Scene = titanFight ? 'titan' : outer;
    breathe();
    if (scene === arranger.scene) return;
    if (scene === 'dig') library.load('mine');
    if (graph) {
      cutMusic(graph.ctx.currentTime, 0.9);
      musicHold = graph.ctx.currentTime + 0.5;
    }
    if (scene === 'title') fever = false;
    arranger.setScene(scene);
  }

  function setTitan(on: boolean): void {
    if (titanFight === on) return;
    titanFight = on;
    titanRun = 0;
    applyScene();
  }

  function stopRecut(): void {
    recutUntil = 0;
    silence('recutTick');
    syncTimer();
  }

  // ---------- Haptics ----------

  function buzz(pattern: number | number[] | undefined): void {
    if (!pattern || !haptics || !gestured || hidden) return;
    try {
      const nav = typeof navigator === 'undefined' ? undefined : navigator;
      if (!nav) return;
      // Chrome refuses (and logs) vibration before a real activation.
      const activation = (nav as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (activation && !activation.hasBeenActive) return;
      const now = Date.now();
      if (now - lastBuzz < 60) return;
      lastBuzz = now;
      vibrate(pattern);
    } catch {
      // Sandboxed frames may forbid it.
    }
  }

  // ---------- Events ----------

  /** Tapping something unaffordable again and again gets quieter, not louder. */
  function denied(): void {
    const now = graph?.ctx.currentTime ?? 0;
    const again = now - deniedAt < 2.5;
    deniedAt = now;
    play('denied', { vol: again ? 0.55 : 1 });
    if (!again) buzz([12, 50, 12]);
  }

  function route(e: GameEvent): void {
    switch (e.type) {
      case 'spawn': {
        const g = e.geode;
        striking = 0;
        megaRun = 0;
        floorUntil = silentUntil = 0; // a find that was cut short has said its piece
        place = g.tier;
        arranger.setPlace(g.tier);
        goldenOnBench = g.isGolden;
        benchTrait = g.trait ?? null;
        if (benchTrait) play(TRAIT_SPAWN[benchTrait], { delay: 0.34, vol: fever ? 0.6 : 1 });
        const soft = fever ? 0.6 : 1;
        if (g.isMega) play('megaThud', { delay: 0.13 });
        else play('thud', { delay: 0.12, vol: soft });
        if (g.isGolden) {
          jingle('spawnGold', 0.28);
          buzz([15, 40, 15, 40, 30]);
        } else {
          const cue = SPAWN_CUE[g.rarity];
          if (cue) play(cue, { delay: 0.3, vol: fever ? 0.6 : 1 });
        }
        if (g.pattern && g.pattern !== 'plain' && !fever) play('patternLook', { delay: 0.44, step: PATTERN_STEP[g.pattern] });
        break;
      }
      case 'swing':
        striking = Date.now();
        if (!titanFight) silence('titanGrunt', 0.12); // one that woke behind the bench lets the blow have the word
        // The gust passes 30 ms into the cue and the hammer lands a frame or so late: it is to be heard 90 ms before the hammer lands.
        if (!e.isAuto) {
          startBlow();
          play(swish, { delay: Math.max(0, e.duration - 0.1) });
        }
        break;
      case 'buddy-chip':
        // Climbs a little as the chips add up; silent under a rare moment, and where the pick
        // that the stage shows is already heard as it lands.
        chipRate = 1 + 0.22 * Math.min(1, e.chips / Math.max(1, e.max));
        if (graph && graph.ctx.currentTime >= Math.max(fanfareUntil, (lastStart.get('buddyPick') ?? -10) + 4)) {
          play('buddyChip', { rate: chipRate });
        }
        break;
      case 'impact': {
        if (e.isAuto) break; // buddies only chip, and that has its own event
        const final = e.hit >= e.hitsNeeded;
        if (e.grade === 'MISS') {
          play('miss');
          buzz(8);
        } else if (e.grade === 'GOOD') {
          play('good');
          buzz(14);
        } else if (e.grade === 'PERFECT') {
          play('perfect', { vol: fever ? 0.8 : 1 });
          buzz(24);
        } else {
          play('jackpot', { vol: fever ? 0.8 : 1 });
          buzz([25, 45, 45]);
        }
        // The one layer that is this place's own rock.
        if (e.grade !== 'MISS') {
          // (under the coins of a jackpot it stays lower)
          play('rockLayer', { step: (place - 1) * 3 + layerTake(), rate: 0.97 + Math.random() * 0.06, vol: e.grade === 'GOOD' ? 0.8 : e.grade === 'PERFECT' ? 1 : 0.6 });
        }
        // And one that is the skin's: at a clean hit, from Legendary up at every one.
        const worn = wornVoice();
        if (worn && e.grade !== 'MISS' && (e.grade !== 'GOOD' || EVERY_BLOW.has(worn.rarity))) {
          play('skinBlow', { step: VOICES.indexOf(worn.voice), rate: 0.97 + Math.random() * 0.06, vol: e.grade === 'GOOD' ? 0.56 : fever ? 0.8 : 1 });
        }
        if (!final) {
          if (benchTrait === 'armored') {
            play('armorBreak', { delay: 0.015 });
            buzz([30, 30, 40]);
          } else if (!e.isMega) play('megaHit');
        }
        if (e.isMega && e.grade !== 'MISS') {
          play('megaHit', { rate: Math.pow(2, MEGA_STEPS[Math.min(MEGA_STEPS.length, Math.max(1, e.hit)) - 1]! / 12) });
          if (!final) buzz([20, 30, 40]);
        }
        if ((e.grade === 'PERFECT' || e.grade === 'JACKPOT') && e.streak > 0) {
          // Past the top of the ladder the note stays, but steps back.
          play(LADDER[Math.min(LADDER.length, e.streak) - 1]!, { delay: 0.07, vol: e.streak > LADDER.length ? 0.6 : 1 });
        }
        break;
      }
      case 'split': {
        const r = e.result;
        if (r.isAuto) break;
        // Three layers, each from its own rotation and at its own moment: stone, crystal, pebbles.
        play(r.isMega ? 'splitBig' : 'splitStone', { delay: 0.02 + Math.random() * 0.015 });
        // After the stone a Radiant find is silent until its own chime (ui 'radiantHush', 'radiantChime').
        if (r.radiant && !r.fever && r.grade !== 'MISS') {
          // Whatever else this rock earned is told after the chime has had its moment.
          silence('goalTick', 0);
          if (graph) {
            silentUntil = graph.ctx.currentTime + CHIME_BY;
            giveFloor(silentUntil + CHIME_ALONE, takeBack());
          }
          break;
        }
        // The bloom lands as the crystal shows, not on the blow: everything else holds its breath.
        const quick = r.fever || fever;
        const jumped = r.jumpedFrom !== null && !quick;
        const hold = quick ? 0.05 : (goldenOnBench && r.rarity !== 'MYTHIC' ? GOLD_HOLD : SPLIT_HOLD[r.rarity]) + (jumped ? JUMP_HOLD : 0);
        const lead = goldenOnBench ? 0.05 : SPLIT_LEAD[r.rarity];
        const find = goldenOnBench ? 'splitGold' : SPLIT_CUE[r.rarity];
        const blooms = Math.max(0.09, hold - lead);
        // The first find of a kind is told once such a find has bloomed.
        const back = isGrand(find) ? takeBack() : null;
        play(find, {
          delay: blooms + Math.random() * 0.01, vol: fever ? 0.75 : 1,
          open: r.grade === 'PERFECT' || r.grade === 'JACKPOT', // the streak runs on
        });
        if (back && graph) giveFloor(graph.ctx.currentTime + blooms + BLOOM, back);
        if (jumped) play('jump', { step: JUMP_STEP[r.rarity] });
        if (hold > 0.3) duck(hold, 0.16);
        play('splitTail', { delay: 0.2 + Math.random() * 0.14, vol: fever ? 0.6 : 1 });
        // What the special rock does when it opens.
        if (r.trait === 'volatile') {
          if (r.grade === 'MISS') play('volatileFizz', { delay: 0.14 });
          else if (r.grade !== 'GOOD') {
            play('volatileBlast', { delay: 0.04 });
            buzz([30, 30, 70]);
          }
        } else if (r.trait === 'studded') {
          if (r.grade !== 'MISS') play('studdedBurst', { delay: 0.22 });
        } else if (r.trait === 'twin') play('twinSplit', { delay: 0.3 });
        if (goldenOnBench || r.isMega) buzz([30, 40, 30, 40, 60]);
        break;
      }
      case 'payout':
        // A dial that timed out sells without a result event: end the ticking.
        if (recutUntil > 0 && (e.source === 'sell' || e.source === 'recut')) stopRecut();
        if (e.source === 'sell') play('sell');
        else if (e.source === 'recut' && cutsWon > 0) play('recutBank'); // the last cut has its own fanfare
        if (e.source === 'sell' || e.source === 'recut') cutsWon = 0;
        else if (e.source === 'secret' && e.gems > 0) play('gemSpark', { delay: 0.45 });
        break;
      case 'recut-offer':
        recutCut = 1;
        cutsWon = 0; // its chime comes with its buttons (recutPanel.ts)
        break;
      case 'recut-start':
        if (graph) {
          recutUntil = graph.ctx.currentTime + RECUT_TIMEOUT;
          recutNext = graph.ctx.currentTime + 0.08;
          recutGap = 0.42 * Math.pow(0.82, recutCut - 1);
          play('equipHammer', { vol: 0.6 });
          duck(2.5, 0.5);
          syncTimer();
        }
        break;
      case 'recut-result':
        stopRecut();
        cutsWon = e.success && !e.final ? e.cut : 0;
        if (!e.success) play('recutFail');
        else if (e.final) play('recutWin');
        else play('recutCut', { step: e.cut - 1 });
        buzz(e.success ? [20, 40, 20, 40, 50] : 20);
        break;
      case 'recut-again':
        recutCut = e.cut;
        play('recutAgain', { delay: 0.1, step: e.cut - 1 });
        break;
      case 'fever-start':
        setFever(true);
        jingle('feverStart', 0.05);
        buzz([40, 40, 40, 40, 60]);
        chain = giantRun = 0;
        if (graph) {
          // The same moment the fever piece starts from, so the pulse sits on its beat.
          pulseNext = graph.ctx.currentTime + 0.08;
          countAt = pulseNext + e.duration + FEVER_OVERTIME;
          pulseUntil = countAt;
          syncTimer();
        }
        break;
      case 'frenzy-hit': {
        startBlow();
        const now = graph?.ctx.currentTime ?? 0;
        if (e.giant) {
          // The total cannot start while the giant still takes blows.
          if (giantRun === 0) giantAt = now;
          silence('frenzyCount', 0);
          countAt = Math.max(now + 0.25, giantAt + GIANT_STAY);
          pulseUntil = countAt + 1;
          play('giantHit', { step: giantRun++ });
          buzz(18);
          break;
        }
        chain = now - chainAt < CHAIN_GAP ? chain + 1 : 0;
        chainAt = now;
        countAt += HIT_STOP;
        pulseUntil = countAt;
        // At the top of the stairs it rocks between two bells and steps back.
        play('frenzyHit', chain > 12 ? { step: chain % 2 ? 10 : 12, vol: 0.6 } : { step: chain });
        if (e.broke) play('frenzyBreak', { delay: 0.01 });
        buzz(e.broke ? 16 : 9);
        break;
      }
      case 'frenzy-end':
        stopPulse();
        frenzyPaidAt = graph?.ctx.currentTime ?? 0;
        if (e.total > 0) {
          play(e.isBest ? 'frenzyBest' : 'frenzyTotal');
          buzz(e.isBest ? [30, 40, 30, 40, 90] : [20, 40, 40]);
        }
        break;
      case 'fever-end':
        setFever(false);
        stopPulse();
        // The total has just had its fanfare.
        if ((graph?.ctx.currentTime ?? 0) - frenzyPaidAt > 0.3) play('feverEnd');
        break;
      case 'streak-saved':
        play('streakSaved', { delay: 0.12 });
        break;
      case 'streak-lost':
        // The longer it was, the more there is to break.
        if (e.from >= 2) play('streakLost', { delay: 0.16, vol: e.from >= 10 ? 1 : e.from >= 5 ? 0.75 : 0.45 });
        break;
      case 'streak-drop':
        play('streakDrop', { delay: 0.14 });
        break;
      case 'streak-step':
        jingle('streakStep', 0.32, 1, e.step - 1);
        buzz(e.step >= 5 ? [20, 40, 30, 40, 60] : [14, 40, 20]);
        break;
      case 'mega-spots':
        megaRun = 0;
        play('megaSpots');
        break;
      case 'mega-spot':
        play('megaSpot', { step: megaRun++ });
        buzz(18);
        break;
      case 'critter':
        play('moleCatch');
        break;
      case 'titan-result':
        setTitan(false);
        break;
      case 'upgrade': {
        const cue: CueName = e.kind === 'hammer' ? 'upHammer' : e.kind === 'luck' ? 'upLuck' : 'upChisel';
        const now = graph?.ctx.currentTime ?? 0;
        upgradeRun = now - upgradeAt < BUYS_ON ? upgradeRun + 1 : 0;
        upgradeAt = now;
        // The last one may finish its answer under the new one; the one before that is through.
        for (const v of voices.filter((x) => UPGRADES.has(x.cue)).slice(0, -1)) kill(v, 0.16);
        play(cue, {
          rate: Math.pow(2, UPGRADE_STEPS[upgradeRun % UPGRADE_STEPS.length]! / 12),
          vol: upgradeRun ? db(Math.max(ONE_MORE + TIRED_MOST / 2, ONE_MORE + TIRED * Math.max(0, upgradeRun - 2))) : 1,
        });
        buzz(18);
        break;
      }
      case 'milestone':
        jingle('milestone', 0.4);
        buzz([20, 50, 20, 50, 45]);
        break;
      case 'hammer-evolve':
        jingle('hammerEvolve', 0.35);
        break;
      case 'unlock-tier':
        jingle('unlockTier', 0.05);
        buzz([30, 50, 50]);
        break;
      case 'titan-woke':
        speaks({ titan: e.tier });
        break;
      case 'egg-ready':
        eggAt = graph?.ctx.currentTime ?? -10;
        break;
      case 'buddy-hatched':
        speaking.buddy = e.id;
        break;
      case 'buddy-brought':
        if (e.slot === 0) lead = e.id;
        speaking.buddy = e.id;
        break;
      case 'select-tier':
        place = e.tier;
        breathe();
        arranger.setPlace(e.tier);
        // An arrival that is already sounding has the air and the chord in it.
        if (!graph || graph.ctx.currentTime - (lastStart.get('arrival') ?? -10) > 2.5) play('travel', { step: e.tier - 1 });
        break;
      case 'buy-hammer':
        // the fanfare plays when the forging scene reveals the hammer (ui 'forge')
        buzz([20, 40, 40]);
        break;
      case 'equip-hammer': {
        swish = WHOOSH[e.id] ?? 'whoosh';
        // Buying a hammer equips it too; the purchase fanfare covers both.
        const bought = lastStart.get('buyHammer');
        if (!graph || bought === undefined || graph.ctx.currentTime - bought > 0.3) play('equipHammer');
        break;
      }
      case 'star-up':
        jingle('starUp', 0.4);
        break;
      case 'level-up':
        jingle('levelUp', 0.5);
        buzz([20, 60, 35]);
        break;
      case 'level-reward':
        play('levelReward');
        buzz([15, 40, 30]);
        break;
      case 'era-up':
        jingle('eraUp', 0.7);
        break;
      case 'new-crystal':
        jingle(CRYSTAL_CUE[getCrystal(e.crystalId).rarity], 0.6);
        break;
      case 'shelf-complete':
        jingle('shelfComplete', 0.6);
        break;
      case 'shelf-claim':
        play('shelfClaim');
        break;
      case 'goal-progress':
        if ((graph?.ctx.currentTime ?? 0) >= floorUntil) play('goalTick', { delay: 0.45 });
        break;
      case 'goal-done':
        // one that pays by itself does so under a blow: it sounds when the line that tells it appears (hud.ts)
        quietGoal = e.auto === true;
        if (!quietGoal) jingle('goalDone', 0.6);
        break;
      case 'goal-claimed':
        if (quietGoal) {
          quietGoal = false;
          break;
        }
        play('goalClaim');
        buzz(18);
        break;
      case 'chest-ready':
        jingle('chestReady', 0.7);
        break;
      case 'chest-opened':
        // The chest screen may already have played this through ui('chestOpen').
        play('chestOpen');
        buzz([20, 30, 25, 30, 55]);
        break;
      case 'daily-ready':
        jingle('dailyReady', 0.5);
        break;
      case 'daily-claimed':
        play('dailyClaim');
        buzz([15, 40, 30]);
        break;
      case 'boost-start':
        jingle('boostStart', 0.3);
        break;
      case 'boost-end':
        play('boostEnd', { delay: 0.3 });
        break;
      case 'prestige':
        setFever(false);
        stopRecut();
        jingle('prestige', 0);
        break;
      case 'secret':
        play(e.id === 'cat' ? 'catPurr' : e.id === 'lamp' ? 'lampClink' : e.id === 'window' ? 'butterfly' : 'gearSpin');
        break;
      case 'denied':
        denied();
        break;
      case 'skill-learned':
        // The last rank has the string plucked right up to the octave, however few came before it.
        learned = { step: Math.min(4, e.rank >= getSkill(e.id).max ? 4 : e.rank - 1), branch: BRANCH_STEP[getSkill(e.id).branch] };
        play('skillLearn', { step: learned.step });
        buzz(18);
        break;
      case 'skills-reset':
        play('skillsReset');
        break;
      case 'hammer-mastery':
        jingle('masteryUp', 0.7);
        buzz([20, 50, 35]);
        break;
      case 'crystal-star':
        jingle('crystalStar', 0.9, Math.pow(2, STAR_STEPS[Math.min(2, Math.max(0, e.stars - 1))]! / 12));
        break;
      case 'mastery-star':
        jingle('masteryStar', 0.6);
        buzz([20, 60, 20, 60, 45]);
        break;
      case 'reset':
        setFever(false);
        nextJingle = floorUntil = silentUntil = 0;
        fanfareUntil = 0;
        tired.clear();
        specificAt = -10;
        goldenOnBench = false;
        benchTrait = null;
        recutCut = 1;
        cutsWon = 0;
        stopPulse();
        stopRecut();
        stopAll();
        play('reset');
        break;
      default:
        break; // options arrive through setOptions.
    }
  }

  function onVisibility(doc: Document): void {
    try {
      hidden = doc.visibilityState === 'hidden';
      if (hidden) {
        stopAll(0);
        stopMusic(0);
        nextJingle = 0;
        syncTimer();
        if (context?.state === 'running') void context.suspend().catch(() => {});
      } else if (context) {
        resumeAskedAt = Date.now();
        void Promise.resolve(context.resume()).then(syncTimer, () => {});
        syncTimer();
      }
    } catch {
      // Ignore: the next gesture will resume.
    }
  }

  function setGain(node: GainNode | undefined, value: number): void {
    if (!node || !graph) return;
    const now = graph.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(value, now, 0.03);
  }

  const system: SoundSystem = {
    install(target: Window): void {
      if (installed) return;
      installed = true;
      try {
        // pointerdown and keydown create the context. Touch browsers only count the
        // release as a user activation, so resume again on the way up.
        for (const type of ['pointerdown', 'keydown', 'pointerup', 'touchend', 'click']) {
          target.addEventListener(type, unlock, { capture: true, passive: true });
        }
        const doc = target.document;
        if (doc) {
          hidden = doc.visibilityState === 'hidden';
          doc.addEventListener('visibilitychange', () => onVisibility(doc));
        }
        // After this turn, so the scene and the saved place are known: the first piece goes first.
        setTimeout(() => {
          decodeWhen(() => {
            const now = Date.now();
            return now - lastTap > QUIET_AFTER_TAP && now - striking > 8000;
          });
          if (music && musicLevel > 0 && !muted) arranger.preload();
          loadPacks(null);
          inQuiet([
            () => growTail(LIKELY_RATE, ...ROOM_TAIL, SLICE) !== null,
            () => growTail(LIKELY_RATE, ...HALL_TAIL, SLICE) !== null,
            () => growHall(LIKELY_RATE, SLICE),
          ]);
        }, 0);
      } catch {
        // No DOM events: stay silent.
      }
    },

    handle(e: GameEvent): void {
      if (hold(() => system.handle(e))) return;
      try {
        route(e);
      } catch {
        // Audio must never break the game loop.
      }
    },

    setOptions(nextMuted: boolean, nextMusic: boolean): void {
      const musicOff = music && !nextMusic;
      const muteOn = !muted && nextMuted;
      muted = nextMuted;
      music = nextMusic;
      try {
        if (graph) {
          setGain(graph.master, muted ? 0 : MASTER_GAIN);
          if (muteOn) {
            stopAll(0.03);
            stopMusic(0.05);
            nextJingle = 0;
          } else if (musicOff) {
            stopMusic(0.3);
          }
          breathe();
        }
        syncTimer();
      } catch {
        // Options are still remembered for when audio becomes available.
      }
    },

    setVolumes(nextMusic: number, nextSfx: number): void {
      const silenced = musicLevel > 0 && clamp01(nextMusic) === 0;
      musicLevel = clamp01(nextMusic);
      sfxLevel = clamp01(nextSfx);
      try {
        setGain(graph?.musicVol, curve(musicLevel) * MUSIC_GAIN);
        setGain(graph?.sfxVol, curve(sfxLevel) * SFX_GAIN);
        if (silenced) stopMusic(0.1);
        if (sfxLevel === 0) stopAll(0.03);
        breathe();
        syncTimer();
      } catch {
        // Levels are applied when the context exists.
      }
    },

    setHaptics(on: boolean): void {
      haptics = on;
      try {
        if (!on && gestured) stopVibration();
      } catch {
        // Ignore.
      }
    },

    setScene(scene: Scene): void {
      try {
        if (scene === outer) return;
        outer = scene;
        if (scene === 'title') titanFight = false;
        applyScene();
      } catch {
        // Ignore.
      }
    },

    ui(kind: UiSound): void {
      if (hold(() => system.ui(kind))) return;
      try {
        if (kind === 'titanIntro') setTitan(true);
        else if (titanFight && (kind === 'titanBreak' || kind === 'titanHeld' || kind === 'close')) setTitan(false);
        // The last part has a drum of its own; it ends with the last blow, or with a new start.
        if (kind === 'titanPhase' && titanFight) arranger.setUrgent(true);
        else if (kind === 'duelFinish' || kind === 'titanIntro') arranger.setUrgent(false);
        buzz(UI_BUZZ[kind]);
        // Takes for a part of the game are fetched when it is first heard from.
        if (kind.startsWith('mine')) library.load('mine');
        else if (kind.startsWith('vault')) library.load('vault');
        else if (/^(titan|duel|bossEnter)/.test(kind)) loadThroat();
        if (!graph) return;
        if (ROLL_OVER.has(kind)) {
          climbs.delete('vaultRoll');
          lastStart.delete('vaultRoll');
        }
        // Skipped in the dark before a Primordial: the light comes back at once.
        if ((kind === 'reelStop' || kind === 'close') && isDark()) {
          endDark();
          giveBack();
        }
        // Claim screens borrow the chest sound; skip it when that claim has its own fanfare.
        if (kind === 'chestOpen') {
          const now = graph.ctx.currentTime;
          if (OWN_FANFARE.some((c) => now - (lastStart.get(c) ?? -10) < 0.4)) return;
        }
        if (kind === 'denied') {
          denied();
          return;
        }
        fromPage = !BLOWS.has(kind) && kind !== 'buddyPick';
        if (!fromPage && kind !== 'buddyPick') startBlow();
        if (kind === 'vaultHush') {
          goDark();
          return;
        }
        if (kind === 'radiantChime') {
          chime();
          return;
        }
        let rate = 1;
        if (kind === 'reward') {
          const now = graph.ctx.currentTime;
          rewardRun = now - rewardAt < 1.8 ? rewardRun + 1 : 0;
          rewardAt = now;
          rate = Math.pow(2, REWARD_STEPS[Math.min(rewardRun, REWARD_STEPS.length - 1)]! / 12);
        }
        // What hits it, it says so; a beaten one only falls, whatever still bursts out of it.
        const falls = graph.ctx.currentTime - finishAt < FALLING;
        if (!falls && (kind === 'titanPerfect' || kind === 'duelPerfect' || kind === 'duelStrike')) {
          // The first blow of an opening makes it cry, then every second or third.
          const t = graph.ctx.currentTime;
          if (t - struckAt > OPENING) bears = 0;
          struckAt = t;
          if (bears-- <= 0) {
            bears = 1 + Math.round(Math.random());
            const own = living();
            play('titanHurt', { step: onStage() * HURTS + hurtTake(), delay: 0.09, rate: own.rate, vol: db(-3) * own.vol });
          }
        }
        if (kind === 'titanPerfect') {
          play('titanPerfect', { step: titanRun++ });
          return;
        }
        if (kind === 'titanGood' || kind === 'titanGlance' || kind === 'titanTrap' || kind === 'titanPhase') titanRun = 0;
        // In a frenzy every press is a blow, and has its own bell.
        if (kind === 'press' && pulseUntil > 0) return;
        if (kind === 'moleRoll') {
          if (!voices.some((v) => v.cue === 'moleRoll')) play('moleRoll', { loop: MOLE_CROSSING });
          return;
        }
        if (kind === 'radiantHush') hush();
        const now = graph.ctx.currentTime;
        // Nothing speaks into the silence of a Radiant; it is told after the chime.
        if (now < silentUntil && kind !== 'radiantHush' && CUES[UI_CUE[kind]].bus !== 'small') {
          jingle(UI_CUE[kind], 0.01, rate);
          return;
        }
        if (someone(kind)) return;
        const rest = CLIMB[kind];
        if (rest !== undefined) {
          const c = climbs.get(kind);
          // A star made of the pieces just caught lands with its whole chord.
          const whole = kind === 'starLand' && now - (climbs.get('rulePiece')?.at ?? -10) < 1.5;
          const run = whole ? 2 : c && now - c.at < rest ? c.run + 1 : 0;
          climbs.set(kind, { run, at: now });
          play(UI_CUE[kind], { step: run });
          return;
        }
        if (kind === 'vaultRoll') {
          // The first call is the key and the rolling stone; every one after it the next rarity of the seam.
          const c = climbs.get(kind);
          const step = c && now - c.at < ROLL_REST ? c.run + 1 : -1;
          climbs.set(kind, { run: step, at: now });
          if (step < 0) play('vaultRoll');
          else play('rollStep', { step });
          return;
        }
        if (kind === 'skinCommon') {
          const c = climbs.get(kind);
          const run = c && now - c.at < RIPPLE ? c.run + 1 : 0;
          climbs.set(kind, { run, at: now });
          if (run) {
            play('crateKnock', { step: (run - 1) % 10 });
            return;
          }
        }
        // Its scene begins in the dark that vaultHush made, and the first heartbeat is what ends it.
        if (kind === 'skinPrimordial') endDark();
        if (kind === 'learn' || kind === 'learnMaster') {
          play(UI_CUE[kind], { step: kind === 'learn' ? learned.step : learned.branch });
          return;
        }
        if (kind === 'skinEquip') {
          play('skinEquip', { step: Math.max(0, VOICES.indexOf(wornVoice()?.voice ?? 'wood')) });
          return;
        }
        if (kind === 'arrival') {
          // Over the fanfare of a place just opened it stays below, and in the fanfare's key.
          const opened = now - (lastStart.get('unlockTier') ?? -10) < 3;
          play('arrival', { step: opened ? 0 : place - 1, vol: opened ? 0.6 : 1 });
          return;
        }
        play(UI_CUE[kind], { rate });
      } catch {
        // Ignore.
      } finally {
        fromPage = false;
      }
    },

    pickup(kind: 'coin' | 'gem'): void {
      try {
        if (!live()) return;
        const now = graph!.ctx.currentTime;
        const gap = now - lastPickup;
        // A fountain climbs to the top of its scale, rings there a few times and falls silent.
        if (gap > PICKUP_REST) pickupRun.coin = pickupRun.gem = 0;
        const run = pickupRun[kind];
        if (run >= PICKUP_NOTES[kind] || gap < 0.05) return;
        if (now - lastKind[kind] < PICKUP_GAP[kind]) return;
        pickupRun[kind] = run + 1;
        lastPickup = now;
        lastKind[kind] = now;
        const under = now < fanfareUntil ? UNDER_FANFARE : 1;
        if (kind === 'coin') {
          const top = run >= COIN_STEPS;
          const step = top ? COIN_STEPS - 3 + Math.floor(Math.random() * 3) : run;
          play('coin', { step, rate: 0.994 + Math.random() * 0.012, vol: under * (top ? 0.55 : 1) });
        } else play('gem', { rate: Math.pow(2, GEM_STEPS[Math.min(run, GEM_STEPS.length - 1)]! / 12), vol: under });
      } catch {
        // Ignore.
      }
    },

    status() {
      prune();
      return { state: context ? context.state : ('none' as const), voices: voices.length + band.length };
    },
  };
  return system;
}
