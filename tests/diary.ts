/**
 * What an average player meets hour by hour: the simulated player of pacing.ts keeps a diary. It lists when
 * something new arrives and names the longest stretches in which only numbers grew. Not a test: a way to look.
 *
 *   npx vite build --config vitest.config.ts --ssr tests/diary.ts --outDir <work folder>/diary
 *   ALL=1 node <work folder>/diary/diary.js [seed] [hour of the prestige] [hours]
 *   AIMS=1: once every place is open the player goes where the long aim points (src/game/aims.ts)
 */
import { getCrystal, getTier, HAMMERS } from '../src/data/catalog';
import { BUDDIES, type BuddyId } from '../src/buddy/roster';
import type { Engine, GameEvent } from '../src/shared/types';
import { createAimKeeper } from '../src/game/aims';
import { eraForLevel } from '../src/game/balance';
import { ROAD_STOPS } from '../src/game/roadExtra';
import { human, playDuel } from './duelBots';
import { simulate } from './pacing';

const [seed = 12345, prestigeAt = Infinity, hours = 20] = process.argv.slice(2).map(Number);

interface Line { at: number; what: string; text: string; aim: boolean }
const lines: Line[] = [];
/** `aim`: the player had set out for it. */
const note = (at: number, what: string, text: string, aim = false): void => { lines.push({ at, what, text, aim }); };
const skins = new Set<string>();
const traits = new Set<string>();
const relics = new Set<string>();
let bestFloor = 0;
let level = 0;
const titles = new Set([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
let gone = false;
let fought = 0;
const keeper = createAimKeeper();
let aimed = '';

function event(e: GameEvent, engine: Engine, at: number): void {
  switch (e.type) {
    case 'unlock-tier': note(at, gone ? 'place again' : 'place', getTier(e.tier).place, true); break;
    case 'buy-hammer': note(at, 'hammer', e.id, true); break;
    case 'hammer-forged': note(at, 'forge', `${e.id} ${e.step}`, true); break;
    case 'level-up':
      if (e.level <= level) break;
      level = e.level;
      if (titles.has(level)) note(at, 'title', `level ${level}`);
      if (ROAD_STOPS.some((r) => r.level === level)) note(at, 'road prize', ROAD_STOPS.find((r) => r.level === level)!.name);
      if (eraForLevel(level) !== eraForLevel(level - 1)) note(at, 'room', `bench ${eraForLevel(level) + 1}`);
      break;
    case 'new-crystal': note(at, 'crystal', getCrystal(e.crystalId).name); break;
    case 'shelf-complete': note(at, 'shelf', getTier(e.tier).place, true); break;
    case 'radiant': if (e.isNew) note(at, 'radiant', getCrystal(e.crystalId).name); break;
    case 'buddy-hatched': if (!e.repeat) note(at, 'buddy', `${e.id} (${BUDDIES.find((b) => b.id === e.id)?.rarity})`, true); break;
    case 'buddy-mastery': note(at, 'mastery', `${e.id} step ${e.step}`); break;
    case 'titan-woke': note(at, 'titan wakes', `${e.tier} stage ${e.rank}`); break;
    case 'titan-result': if (e.newMedal) note(at, 'titan beaten', `${e.tier} stage ${e.rank}`, true); break;
    case 'chapter-prize': note(at, 'chapter', `place ${e.place}, ${e.at} ticks`, true); break;
    case 'vault-opened': {
      for (const r of e.results) if (!skins.has(r.skinId)) { skins.add(r.skinId); note(at, 'skin', `${r.skinId} (${r.rarity})`); }
      break;
    }
    case 'spawn': if (e.geode.trait && !traits.has(e.geode.trait)) { traits.add(e.geode.trait); note(at, 'trait', e.geode.trait); } break;
    case 'star-up': note(at, 'place star', `place ${e.tier}, ${e.stars} stars`); break;
    case 'hammer-mastery': note(at, 'hammer mastery', `${e.id} ${e.level}`); break;
    case 'crystal-star': if (e.stars === 3) note(at, 'gold crystal', getCrystal(e.crystalId).name); break;
    case 'mastery-star': if (e.stars % 5 === 0) note(at, 'master star', `${e.stars}`); break;
    case 'prestige': gone = true; note(at, 'prestige', `${e.shards} shards`, true); break;
  }
  void engine;
}

function tick(engine: Engine, at: number): number {
  let spent = 0;
  const { dig, vault, unlockedTier, ownedHammers } = engine.state();
  for (const id of dig.relicsSeen) if (!relics.has(id)) { relics.add(id); note(at, 'relic', id); }
  for (const f of [5, 10, 15, 20, 25, 30]) if (dig.bestFloor >= f && bestFloor < f) note(at, 'dig floor', String(f), true);
  bestFloor = Math.max(bestFloor, dig.bestFloor);
  if (vault.keys > 0) { engine.vault.open(1); spent += 8; }
  const t = engine.titan.view().titans.find((x) => x.nextRank && x.fights === x.nextRank);
  // somebody who has just lost cracks on for ten minutes first
  if (t && unlockedTier > 1 && at > fought + 10) {
    const duel = engine.titan.beginDuel(t.tier, { slower: t.losses.some((n) => n >= 2) });
    if (duel) {
      const v = playDuel(duel, human(seed + Math.floor(at)), 1 / 60);
      spent += v.time + 12;
      if (!v.done?.won) fought = at;
    }
  }
  // gems go to the forge once the shop is empty
  if (HAMMERS.every((h) => ownedHammers.includes(h.id))) for (const id of ownedHammers) if (engine.forge(id)) break;
  if (process.env.AIMS && engine.costs().nextTier === null) {
    const { aim, reached } = keeper.look(engine.state());
    if (process.env.ALL && aim && aim.id !== aimed) note(at, 'aims at', `${aim.text} ${aim.have}/${aim.need}, ${aim.rocks} rocks`);
    aimed = aim?.id ?? '';
    if (reached) note(at, 'long aim', reached.text, true);
    if (aim?.place) engine.selectTier(aim.place);
    if (aim?.buddy && engine.state().buddies.lead !== aim.buddy) engine.bring(aim.buddy as BuddyId, 0);
  }
  if (!gone && at >= prestigeAt * 60 && engine.prestigeInfo().eligible) engine.prestige();
  return spent;
}

const r = simulate({ hours, seed, watch: { event, tick } });
lines.sort((a, b) => a.at - b.at);
const clock = (m: number): string => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
if (process.env.ALL) for (const l of lines) console.log(clock(l.at), l.what.padEnd(13), l.text, l.aim ? '*' : '');

const table = new Map<string, number[]>();
for (const l of lines) {
  const row = table.get(l.what) ?? Array<number>(Math.ceil(hours)).fill(0);
  const h = Math.min(row.length - 1, Math.floor(l.at / 60));
  row[h]!++;
  table.set(l.what, row);
}
console.log('by hour'.padEnd(14), Array.from({ length: Math.ceil(hours) }, (_, i) => String(i).padStart(3)).join(''));
for (const [what, row] of table) console.log(what.padEnd(14), row.map((n) => String(n || '.').padStart(3)).join(''));

/** Longest stretches between two entries that count. */
function empty(name: string, counts: (l: Line) => boolean, from = 15): void {
  const at = [from, ...lines.filter((l) => l.at > from && counts(l)).map((l) => l.at), hours * 60];
  const gaps = at.slice(1).map((end, i) => ({ start: at[i]!, end })).sort((a, b) => b.end - b.start - (a.end - a.start));
  console.log(`${name}:`, gaps.slice(0, 6).map((g) => `${clock(g.start)} to ${clock(g.end)} (${Math.round(g.end - g.start)} min)`).join(', '));
}
const SMALL = new Set(['aims at', 'place star', 'master star', 'mastery', 'hammer mastery', 'gold crystal', 'titan wakes', 'place again', 'skin']);
empty('nothing new at all', () => true);
empty('nothing new but skins and steps', (l) => !SMALL.has(l.what));
empty('no aim reached', (l) => l.aim);
console.log('places', Object.values(r.tierAt).map(Math.round).join(' '), 'level', r.end.level, 'skins', skins.size, 'relics', relics.size);
