/**
 * The director: turns what the duel says into what the Titan does. It owns no time of its own, so a hit
 * stop or a pause of the duel stops him as well. Signs, words and sounds belong to the screen.
 */
import type { DuelView, MoveView } from './duel';
import type { Rig } from './rig';
import { ARMOUR, type Move, STALL, STALL_LEFT } from './verbs';

export interface Actor {
  /** Once a frame, after the duel's update and before rig.draw(). */
  play(v: DuelView): void;
}

/** He is in place this long before he lands: the moment to read him. */
const STILL = 60;
/** The big hand leaves this long before the blow lands. */
const BLOW = 0.13;
const FLY_BACK = 0.3;
const LIE = 0.7;
const NONE: Partial<Move> = {};
const CHUNKS = ['chunk1', 'chunk2', 'chunk3', 'chunk4', 'chunk5', 'chunk6', 'chunk7', 'chunk8'] as const;

/** `late`: seconds after a tap at which the hammer lands; only then does he feel it. */
export function createActor(rig: Rig, late = 0): Actor {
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

  const named = (prop: string, t: number): string => (prop === 'chunk' ? CHUNKS[Math.floor(t * 14) % 8]! : prop);
  /** What flies at the player: small at his hand, large in front, a stone of the river hopping on the way; and home again. */
  function flights(v: DuelView, m: MoveView | null): void {
    const u = (v.time - homeAt) / FLY_BACK;
    if (homeAt >= 0 && u < 1) {
      rig.prop(named(home, v.time), homeX * (1 + u * 5), -14 - u * 40, v.time * 700, 1.5 - 1.05 * u, 1 - Math.max(0, u - 0.7) / 0.3);
    }
    if (!m || !m.move.prop || m.move.verb !== 'parry' || m.answered) return;
    const { prop, limb } = m.move;
    const side = limb === 'L' ? -1 : limb === 'R' ? 1 : m.id % 2 ? -1 : 1;
    flying = prop;
    homeX = side * 4;
    const p = Math.min(1.08, m.p);
    const hop = prop.startsWith('stone') ? Math.abs(Math.sin(p * Math.PI * 3)) * 11 * (1 - p * 0.5) : Math.sin(Math.min(1, p) * Math.PI) * 14;
    rig.prop(named(prop, v.time), side * (30 - 26 * p), -40 + p * 26 - hop, v.time * 260 * side, 0.5 + 1.2 * p * p, Math.min(1, p * 6));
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
  }

  function attack(v: DuelView, m: MoveView): void {
    const { move, left } = m;
    const slow = v.slower ? 1.2 : 1;
    const feint = move.sign === 'feint';
    const toWind = Math.max(200, (move.windup - (move.sign === 'delay' ? STALL + STALL_LEFT : 0)) * 1000 * 0.86 - STILL * slow);
    // Out of the way in time: the floor is hit all the same.
    if (m.answered && move.verb !== 'dodge') {
      if (move.verb !== 'hold') rig.pose('idleA', 220);
      return;
    }
    if (move.order) {
      rig.pose(m.answer ? 'laugh' : 'idleB', 260);
      rig.eyes(m.answer ? 'half' : 'open');
      return;
    }
    if (move.verb === 'hold') {
      rig.pose('breath', left > 0 ? toWind : 120, 'inOut');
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
    if (move.pose === 'breath') return; // a coal comes out of his belly: he stays as he is
    const hit = move.limb === 'L' ? 'hitL' : move.limb === 'R' ? 'hitR' : move.pose === 'windL' ? 'hitL' : move.pose === 'windR' ? 'hitR' : 'both';
    rig.pose(hit, 120, 'in');
    if (!move.prop || (move.prop === 'pillar' && v.tier !== 2)) rig.blow(move.limb === 'L' ? 'L' : move.limb === 'R' ? 'R' : 'both');
  }

  return {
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
          rig.mouth('o');
          break;
        case 'opening':
          rig.pose('dizzy', 380, 'inOut');
          rig.eyes('dizzy');
          rig.mouth('o');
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
        case 'won':
          rig.pose('dizzy', 500, 'inOut');
          rig.eyes('dizzy');
          rig.mouth('o');
          break;
        case 'lost':
          rig.pose('laugh', 300);
          rig.eyes('shut');
          rig.mouth('roar');
          break;
      }
      if (v.time < ouch && !fresh && v.act !== 'laugh' && v.act !== 'opening') rig.eyes('hurt');
      flights(v, v.move);
      if (v.tier === 2) pillars(v, v.act === 'string' ? v.move : null);
      // the honest sign, for a body that has one
      rig.cell('vent', v.move?.real && !v.move.answered && v.move.left < 0.3 ? 'ventOn' : 'ventOff');
    },
  };
}
