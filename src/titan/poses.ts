/**
 * The director: turns what the duel says into what the Titan does. It owns no time of its own, so a hit
 * stop or a pause of the duel stops him as well. Signs, words and sounds belong to the screen.
 */
import { orbitAt } from './decks';
import { CORE_FIRST, type DuelView, type MoveView } from './duel';
import type { Mouth, Rig } from './rig';
import { ARMOUR, LET_GO_GOOD, type Move, STALL, STALL_LEFT } from './verbs';

export interface Actor {
  /** Once a frame, after the duel's update and before rig.draw(). */
  play(v: DuelView): void;
  /** What he does while he breaks open: set by the screen, which owns that moment. */
  finale: Finale | null;
}
/** Thrown about by one burst after another, everything flung up, down on his seat. */
export type Finale = 'reelL' | 'reelR' | 'up' | 'sit';

/** He is in place this long before he lands: the moment to read him. */
const STILL = 60;
/** The big hand leaves this long before the blow lands. */
const BLOW = 0.13;
/** How long before a beat the frog is full. */
const CROAK = 0.15;
const FLY_BACK = 0.3;
/** His cheeks stay empty for a moment once the breath is out. */
const EMPTY = 0.45;
const LIE = 0.7;
const NONE: Partial<Move> = {};
const GEMS = ['gem1', 'gem2', 'gem3'] as const;
const GEM_LIT = ['gem1Lit', 'gem2Lit', 'gem3Lit'] as const;
const GEM_WINK = ['gem1Wink', 'gem2Wink', 'gem3Wink'] as const;
const SEALS = ['seal1', 'seal2', 'seal3'] as const;
const SEAL_LIT = ['seal1Lit', 'seal2Lit', 'seal3Lit'] as const;
const CREST = ['crest1', 'crest2', 'crest3', 'crest4'] as const;
const CREST_ON = ['crest1On', 'crest2On', 'crest3On', 'crest4On'] as const;
const CHUNKS = ['chunk1', 'chunk2', 'chunk3', 'chunk4', 'chunk5', 'chunk6', 'chunk7', 'chunk8'] as const;

/** An icicle of the King's hangs in the air until this long before it lands. */
const SHOOT = 0.26;
/** Where the two hang, by their upper ends, and how large: the second one clear of his crown, also while he leans. */
const ICE_X = [-38, -35] as const;
const ICE_Y = [-80, -118] as const;
const ICE_SMALL = 0.8;
/** Where icicle `n` of a pair is: x, y of its upper end, turn, scale. It grows, turns its tip to the player, then shoots. */
export function icicleAt(m: MoveView, n: number, out: { x: number; y: number; turn: number; scale: number }): void {
  const turnOf = m.move.rally?.[0] ?? 0;
  const mine = n === turnOf;
  // the second one was there all along
  const grown = turnOf > 0 ? 1 : Math.min(1, (m.move.windup - m.left) / 0.3);
  const k = mine ? Math.min(1, Math.max(0, 1 - m.left / SHOOT)) ** 2 : 0;
  const aim = mine ? Math.min(1, Math.max(0, (m.p - 0.25) / 0.3)) : 0;
  const x = ICE_X[n]!;
  const y = ICE_Y[n]!;
  out.x = x + (-6 - x) * k;
  out.y = y + (-50 - y) * k;
  out.turn = -24 * aim * (1 - k);
  out.scale = (ICE_SMALL + 0.6 * k) * (1 - (1 - grown) ** 2);
}
/** Its middle: there the ring lies, and there the hammer meets it. */
export const ICICLE_MID = 13;

/** `late`: seconds after a tap at which the hammer lands; only then does he feel it. */
export function createActor(rig: Rig, late = 0, calm = () => false): Actor {
  let act: DuelView['act'] | null = null;
  let id = 0;
  let seen = 0;
  let thrown = false;
  let ouch = 0; // he makes a face until then
  let homeAt = -1; // what he threw flies back to him since then
  let flying = ''; // what is on its way to the player
  let homeX = 0;
  let home = '';
  let fellAt = -1;
  let fellSide = 1;
  let outAt = -1; // since when his breath is out
  const dial = { x: 0, y: 0 };
  const ice = { x: 0, y: 0, turn: 0, scale: 1 };
  let hangs = 0; // the first of a pair (its id) while the second still hangs there
  const paw = { x: 0, y: 0, front: false };
  // his breath mouth is a duck bill anywhere else
  const gape: Mouth = rig.body.id === 'magma' || rig.body.id === 'frost' ? 'roar' : 'o';

  const named = (prop: string, t: number): string => (prop === 'chunk' ? CHUNKS[Math.floor(t * 14) % 8]! : prop);
  /** What flies at the player: small at his hand, large in front, a stone of the river hopping on the way; and home again. */
  function flights(v: DuelView, m: MoveView | null): void {
    const u = (v.time - homeAt) / FLY_BACK;
    if (homeAt >= 0 && u < 1) {
      rig.prop(named(home, v.time), homeX * (1 + u * 5), -14 - u * 40, v.time * 700, 1.5 - 1.05 * u, 1 - Math.max(0, u - 0.7) / 0.3);
    }
    if (m && m.id !== hangs) hangs = m.move.prop === 'icicle' && m.move.rally?.[0] === 0 ? m.id : 0;
    if (v.act !== 'string') hangs = 0;
    if (hangs && (!m || m.answered)) rig.prop('icicle', ICE_X[1], ICE_Y[1], 0, ICE_SMALL, 1);
    if (!m || !m.move.prop || m.move.verb !== 'parry' || m.answered) return;
    const { prop, limb } = m.move;
    if (prop === 'icicle') {
      flying = 'icicleBroken';
      homeX = -5;
      const [first, of] = m.move.rally ?? [0, 1];
      for (let n = of - 1; n >= first; n--) {
        icicleAt(m, n, ice);
        // it trembles before it goes
        const shake = !calm() && n === first && m.left > SHOOT && m.left < 0.55 ? Math.sin(v.time * 60) * 2.5 : 0;
        rig.prop(prop, ice.x, ice.y, ice.turn + shake, ice.scale, 1);
      }
      return;
    }
    const side = limb === 'L' ? -1 : limb === 'R' ? 1 : m.id % 2 ? -1 : 1;
    flying = prop;
    homeX = side * 4;
    const p = Math.min(1.08, m.p);
    const hop = prop.startsWith('stone') ? Math.abs(Math.sin(p * Math.PI * 3)) * 11 * (1 - p * 0.5) : Math.sin(Math.min(1, p) * Math.PI) * 14;
    rig.prop(named(prop, v.time), side * (30 - 26 * p), -40 + p * 26 - hop, v.time * 260 * side, 0.5 + 1.2 * p * p, Math.min(1, p * 6));
  }
  /** The star's front paws circle him: before him with the lit pads to the player, behind him with their backs. */
  function orbit(v: DuelView): void {
    const on = v.act === 'opening' && v.opening === 'orbit';
    for (let i = 0; i < 2; i++) {
      const hand = i ? 'handR' : 'handL';
      if (!on) { rig.cell(hand, null); continue; }
      orbitAt(i, v.since - CORE_FIRST, paw);
      const wide = rig.body.size[0];
      rig.carry(hand, paw.x * wide, paw.y * wide, 1 + (paw.y + 0.42) * 2, !paw.front);
      rig.cell(hand, paw.front ? hand : null);
    }
  }
  /** Pillars: one beside him tips over onto the half it is meant for, and lies there a moment. */
  function pillars(v: DuelView, m: MoveView | null): void {
    const lies = v.time - fellAt;
    if (fellAt >= 0 && lies < LIE) rig.prop('pillar', fellSide * 20, 5, fellSide * 84, 1, Math.min(1, (LIE - lies) / 0.25));
    const { side, blocked, prop } = m?.move ?? NONE;
    if (!m || prop !== 'pillar' || !side) return;
    const s = side === 'left' ? -1 : 1;
    if (blocked) rig.prop('pillar', -s * 36, 6, 0, 0.8, Math.min(1, m.p * 5));
    if (m.left <= 0.02) { fellAt = v.time; fellSide = s; return; }
    if (fellAt >= 0 && lies < 0.1) return;
    const tip = m.left > 0.32 ? Math.sin(v.time * 40) * 1.2 * m.p : (1 - m.left / 0.32) ** 2 * 84;
    rig.prop('pillar', s * 20, 5, tip * s, 1, Math.min(1, m.p * 6));
    // not over the one that still lies there: a body may draw 32 pictures
    if (rig.body.cells.pillarLit && (fellAt < 0 || lies >= LIE) && !blocked) rig.prop('pillarLit', s * 20, 5, tip * s, 1, Math.min(1, m.p * 6));
  }

  function attack(v: DuelView, m: MoveView): void {
    const { move, left } = m;
    const slow = v.slower ? 1.2 : 1;
    const feint = move.sign === 'feint';
    const toWind = Math.max(200, (move.windup - (move.sign === 'delay' ? STALL + STALL_LEFT : 0)) * 1000 * 0.86 - STILL * slow);
    // Out of the way in time: the floor is hit all the same.
    if (m.answered && move.verb !== 'dodge') {
      if (move.rally && move.prop === 'icicle' && !move.rally[0]) return; // his sceptre stays up for the second
      rig.pose('idleA', move.verb === 'hold' ? 400 : 220, move.verb === 'hold' ? 'inOut' : 'out');
      if (move.verb === 'hold') {
        rig.mouth('shut');
        if (outAt < 0) outAt = v.time + 0.4;
      }
      return;
    }
    if (move.order) {
      rig.pose(m.answer ? 'idleA' : 'idleB', 260);
      rig.eyes(m.answer ? 'half' : 'open');
      return;
    }
    if (move.verb === 'hold') {
      const beam = move.beam ?? 1.2;
      if (left > 0) outAt = -1;
      if (rig.body.id === 'frost' && -left >= beam - LET_GO_GOOD) {
        // his cheeks fall: half way exactly when it is time to let go
        rig.pose('idleA', LET_GO_GOOD * 2000, 'inOut');
        rig.mouth('shut');
        rig.eyes('half');
        if (outAt < 0) outAt = v.time + LET_GO_GOOD * 2;
        return;
      }
      rig.pose('breath', left > 0 ? toWind : 120, 'inOut');
      rig.strain(left > 0 ? m.p * 0.25 : 0.45 + 0.55 * m.beam);
      rig.mouth('o');
      rig.eyes(left > 0 ? 'half' : 'angry');
      return;
    }
    if (left > (feint ? 0.2 : BLOW)) {
      rig.pose(move.pose, toWind, 'inOut');
      rig.eyes(feint ? 'sly' : 'angry');
      rig.mouth(feint ? 'talk' : 'shut');
      return;
    }
    if (feint) {
      // it ends short, and he looks round to see who believed it
      rig.pose('idleA', 260);
      return;
    }
    if (thrown) return;
    thrown = true;
    rig.mouth('roar');
    if (move.prop === 'icicle' && move.rally?.[0] === 0) return;
    if (move.prop === 'icicle') { rig.pose('idleA', 200, 'in'); return; } // the sceptre comes down, and it goes
    if (move.pose === 'breath') return; // a coal comes out of his belly: he stays as he is
    const hit = move.limb === 'L' ? 'hitL' : move.limb === 'R' ? 'hitR' : move.pose === 'windL' ? 'hitL' : move.pose === 'windR' ? 'hitR' : 'both';
    rig.pose(hit, 120, 'in');
    if (!move.prop || (move.prop === 'pillar' && v.tier !== 2)) rig.blow(move.limb === 'L' ? 'L' : move.limb === 'R' ? 'R' : 'both');
  }

  return {
    finale: null,
    play(v) {
      const fresh = v.act !== act;
      act = v.act;
      for (; seen < v.log.length; seen++) {
        const e = v.log[seen]!;
        if (v.time < e.at + late && !v.done) break;
        const side = e.limb === 'L' ? -1 : e.limb === 'R' ? 1 : 0;
        if (flying && e.verb === 'parry') {
          if (e.word === 'good' || e.word === 'perfect') { home = flying; homeAt = v.time; }
          if (e.word !== 'soon') flying = '';
        }
        if (e.word === 'good') rig.shove(side, 3.1);
        else if (e.word === 'perfect') rig.shove(side, 5.3);
        else if (e.word === 'strike') rig.shove(e.core % 2 ? -0.5 : 0.5, 2.2);
        else if (e.word === 'last' || e.word === 'armour') rig.shove(0.7, 5.3);
        else continue;
        ouch = v.time + (e.word === 'good' ? 0.22 : 0.34);
      }
      const armour = (v.armour[0]! + v.armour[1]! + v.armour[2]!) / (3 * ARMOUR);
      if (seen === v.log.length) rig.plates(armour > 0 ? Math.max(0.5, Math.ceil(armour * 12) / 2) : 0);

      rig.strain(0);
      switch (v.act) {
        case 'enter':
          if (v.since < 1.3) { rig.pose('idleA', 0); rig.eyes(v.since < 0.8 ? 'shut' : 'half'); rig.mouth('shut'); } else {
            rig.pose('both', 420, 'inOut');
            rig.eyes('angry');
            rig.mouth('roar');
          }
          break;
        case 'string': {
          const m = v.move;
          if (!m) {
            if (hangs) break;
            const t = v.tell;
            rig.pose(t === '<' || t === 'L' ? 'windL' : t === '>' || t === 'R' ? 'windR' : t === 'B' ? 'both' : t === 'H' ? 'breath' : 'idleA', t ? 160 : 240);
            rig.eyes(t ? 'open' : 'angry');
            rig.mouth(t ? 'talk' : 'shut');
            break;
          }
          if (m.id !== id) { id = m.id; thrown = false; }
          attack(v, m);
          break;
        }
        case 'laugh':
          if (v.since > 0.25) rig.pose('laugh', 260);
          rig.eyes(v.since > 0.25 ? 'shut' : 'angry');
          rig.mouth('roar');
          break;
        case 'stagger':
          rig.pose('stagger', 300);
          rig.eyes('hurt');
          rig.mouth(gape);
          break;
        case 'opening':
          rig.pose('dizzy', 380, 'inOut');
          rig.eyes('dizzy');
          rig.mouth(gape);
          if (v.opening === 'dial' && rig.body.cells.dial && rig.where('dial', dial)) rig.prop('dial', dial.x, dial.y, v.dial, 1, 1);
          break;
        case 'recover':
          rig.pose('idleA', 420, 'inOut');
          rig.eyes('angry');
          rig.mouth('shut');
          break;
        case 'rest':
          rig.pose(v.since < 1.2 ? 'stagger' : 'idleA', 380, 'inOut');
          rig.eyes(v.since < 1.2 ? 'hurt' : 'angry');
          rig.mouth(v.since < 1.2 ? 'roar' : 'shut');
          break;
        case 'finish':
        case 'won': {
          const end = this.finale;
          if (end && end !== 'sit') {
            rig.pose(end === 'reelL' ? 'stagger' : end === 'reelR' ? 'hitL' : 'both', end === 'up' ? 190 : 150);
            rig.eyes('hurt');
            rig.mouth('roar');
            break;
          }
          rig.pose('dizzy', end ? 280 : 500, 'inOut');
          rig.eyes('dizzy');
          rig.mouth(gape);
          break;
        }
        case 'lost':
          rig.pose('laugh', 300);
          rig.eyes('shut');
          rig.mouth('roar');
          break;
      }
      if (v.time < ouch && !fresh && v.act !== 'laugh' && v.act !== 'opening') rig.eyes('hurt');
      flights(v, v.move);
      if (v.tier === 2) {
        pillars(v, v.act === 'string' ? v.move : null);
        // he shows where it will fall
        const p = v.act === 'string' && v.move && v.move.move.verb === 'dodge' && v.move.left > 0 ? v.move.move.pose : null;
        rig.cell('handL', p === 'windL' ? 'pointL' : null);
        rig.cell('handR', p === 'windR' ? 'pointR' : null);
      }
      if (v.tier === 8) orbit(v);
      if (v.tier === 5) rig.cell('cheeks', outAt >= 0 && v.time > outAt && v.time < outAt + EMPTY ? 'cheekEmpty' : null);
      // the honest sign, for a body that has one
      const m = v.move;
      const left = m?.real && !m.answered ? m.left : 9;
      // the first Titan teaches: his frog swells into every beat on the way to the blow, not only into the last
      const counts = v.tier === 1 && v.beat > 0 && left > 0 && left < 9 && left % v.beat < CROAK;
      rig.cell('vent', left < (v.tier === 7 ? 0.45 : 0.3) || counts ? 'ventOn' : 'ventOff');
      if (v.tier === 3) {
        // the eyes of her riddle blink the order; when you answer, the seals you may tap are lit
        const o = v.act === 'string' && m?.move.order ? m : null;
        for (let i = 0; i < 3; i++) {
          const on = !!o && o.blink >= 0 && o.move.order![o.blink] === i;
          rig.cell(GEMS[i]!, on ? (o.blink === o.move.lie ? GEM_WINK[i]! : GEM_LIT[i]!) : null);
          rig.cell(SEALS[i]!, o?.answer ? SEAL_LIT[i]! : null);
        }
      }
      if (v.tier === 4) {
        // her crest counts the blow in, the fourth stone on the blow itself
        const lit = left > 8 ? 0 : left <= 0.03 ? 4 : left < 0.2 ? 3 : left < 0.38 ? 2 : left < 0.56 ? 1 : 0;
        for (let i = 0; i < 4; i++) rig.cell(CREST[i]!, i < lit ? CREST_ON[i]! : null);
        // the last part beats faster than her habit knows
        const b = v.phase === 2 && !v.done ? (v.time / 0.44) % 1 : -1;
        rig.cell('beat', b < 0 ? null : b < 0.2 ? 'heartL' : b < 0.34 || (b > 0.46 && b < 0.6) ? 'heartM' : 'heartS');
      }
    },
  };
}
