/**
 * The Titan fight on screen: the card before it, the fight, and the two endings. The rules live in
 * fight.ts; this file shows them, times them and turns taps into picture coordinates.
 */
import './titan.css';
import { hammerLook } from '../dig/uiArt';
import { getTier } from '../data/catalog';
import { sprite, spriteUrl } from '../render/sprites';
import type { GeodeDebug, Reward, UiSound } from '../shared/types';
import { animate, burst, button, el, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import { closeIcon, coinIcon } from '../ui/icons';
import { rewardTile } from '../ui/text';
import { DAMAGE, rankPrize, SPOT_COUNT, TITAN_HP } from './data';
import { RANK_NAMES, titanText } from './model';
import { drawCracks, drawFloor, drawShape } from './uiArena';
import { createPainter, drawBoulder, FEET, lookOf } from './uiFight';
import type { FightResult, TitanDef, TitanEntry, TitanFight, TitanRank } from './types';

export interface TitanScreen {
  readonly open: boolean;
  /** What a test needs to play a fight. */
  probe(): GeodeDebug['titanFight'];
  show(tier: number): void;
  hide(): void;
  escape(): void;
}

type Stop = 'arrive' | 'intro' | 'fight' | 'ending' | 'result';
type Cue = 'bossEnter' | 'titanIntro' | 'titanSpot' | 'titanPerfect' | 'titanGood' | 'titanGlance' | 'titanTrap' | 'titanPhase'
  | 'titanBreak' | 'titanHeld' | 'titanPrize';

const RULES: Record<TitanRank, { title: string; text: string }> = {
  1: { title: 'Tap when the ring meets the edge', text: 'The ring turns white: that is Perfect, and it hits hardest.' },
  2: { title: 'Red rings are traps', text: 'Leave the red crosses alone. Tap only the bright spots.' },
  3: { title: 'The spots drift', text: 'From phase 2 on they slide. The arrows show which way.' },
};
/** The smallest picture on which a spot is still a fair target. */
const SIDE_MIN = 291;
/** Between a frame being drawn and the glass showing it. */
const SCREEN_LAG = 0.04;
/** The last hit is seen slowly, while light breaks out of every crack. */
const SLOW_SECONDS = 0.72;
const SLOW_RATE = 0.2;
/** The entrance, in seconds: three steps in the dark, the eyes, the name with the roar, the card. */
const STEPS = [0.2, 0.58, 0.96] as const;
const EYES_AT = 1.22;
const NAME_AT = 1.58;
const CARD_AT = 2.55;
/** Hits in a row that make the counter hotter. */
const HEAT = [3, 6, 10, 15] as const;
const BODY_PX = 512;
/** Every spot struck perfectly. */
const TOP_SCORE = SPOT_COUNT * DAMAGE.PERFECT;
const PIPS = [1, 2, 3] as const;
const calm = reducedMotion;

export const rankPips = (rank: number): string =>
  `<span class="tt-pips" aria-label="${rank} of 3 ranks beaten">${PIPS.map((r) => `<i class="r${r}${rank >= r ? ' is-won' : ''}">${'I'.repeat(r)}</i>`).join('')}</span>`;

/** What a win is remembered by: a medal with its face, and the trophy itself for the last rank. */
function medalHtml(tier: number, rank: TitanRank): string {
  const url = spriteUrl(`titan/trophy-${tier}`);
  const pic = url ? `<span style="background-image:url('${url}')"></span>` : '';
  return `<span class="tt-medal r${rank}${rank === 3 && url ? ' is-cup' : ''}">${pic}${rank === 3 && url ? '' : `<em>${'I'.repeat(rank)}</em>`}</span>`;
}

export function createTitanScreen(layer: HTMLElement, ui: UiContext): TitanScreen {
  const { engine, sound } = ui;
  // the cues are made elsewhere; a name nobody knows is simply silent
  const cue = (name: Cue): void => {
    try {
      sound.ui(name as UiSound);
    } catch { /* a sound is never worth a stopped fight */ }
  };

  const screen = el('div', 'tt-screen', '', 'titan-fight');
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Titan fight');
  screen.tabIndex = -1;

  // ------------------------------------------------------------ the picture
  const back = el('canvas', 'tt-back');
  const beam = el('i', 'tt-beam');
  const arena = el('div', 'tt-arena');
  const boulder = el('canvas', 'tt-pic tt-boulder');
  const pics = {
    idle: el('img', 'tt-pic is-idle'), cracks: el('img', 'tt-pic is-cracks'),
    hurt: el('img', 'tt-pic is-hurt'), broken: el('img', 'tt-pic is-broken'),
  };
  for (const img of Object.values(pics)) {
    img.alt = '';
    img.draggable = false;
  }
  // cracks for each third of its health, and the black shape it arrives as
  const veins = [0, 1, 2].map(() => el('canvas', 'tt-pic tt-vein'));
  const shape = el('canvas', 'tt-pic tt-shape');
  for (const c of [...veins, shape]) c.width = c.height = BODY_PX;
  arena.append(el('i', 'tt-shadow'), boulder, pics.idle, pics.cracks, ...veins, pics.hurt, pics.broken, shape);
  arena.style.transformOrigin = `50% ${FEET * 100}%`;
  const dark = el('i', 'tt-dark');
  const rise = el('div', 'tt-rise');
  const painter = createPainter(calm);
  const flash = el('i', 'tt-flash');

  // ------------------------------------------------------------ words and bars
  const panel = el('div', 'tt-panel');
  const head = el('div', 'tt-head');
  const leave = button('tt-x', closeIcon(), 'titan-leave', () => hide());
  leave.setAttribute('aria-label', 'Leave the fight');
  const plate = el('div', 'tt-plate', '<b></b><span class="tt-under"><small></small></span>');
  const nameNode = plate.querySelector('b')!;
  const rankNode = plate.querySelector('small')!;
  const pipHost = el('span', 'tt-pophost');
  plate.querySelector('.tt-under')!.append(pipHost);
  head.append(leave, plate);
  const life = el('div', 'tt-life', '<span class="tt-hp"><i class="tt-lost"></i><i class="tt-left"></i><u></u><u></u><b></b></span><span class="tt-phases"><i></i><i></i><i></i></span>');
  const hpBar = life.querySelector<HTMLElement>('.tt-hp')!;
  const hpLeft = life.querySelector<HTMLElement>('.tt-left')!;
  const hpLost = life.querySelector<HTMLElement>('.tt-lost')!;
  const hpNum = life.querySelector('b')!;
  const phasePips = [...life.querySelectorAll<HTMLElement>('.tt-phases i')];
  const slam = el('div', 'tt-slam');
  slam.setAttribute('role', 'status');
  const counts = el('div', 'tt-counts', '<span class="is-perfect"><b>0</b><small>Perfect</small></span><span class="is-good"><b>0</b><small>Good</small></span><span class="is-miss"><b>0</b><small>Miss</small></span>');
  const [cPerfect, cGood, cMiss] = [...counts.querySelectorAll('b')] as [HTMLElement, HTMLElement, HTMLElement];
  const cardHost = el('div', 'tt-cardhost');
  const combo = el('div', 'tt-combo', '<i></i><b>0</b><small>in a row</small>', 'titan-combo');
  const comboNum = combo.querySelector('b')!;
  panel.append(head, life, combo, el('div', 'tt-gap'), cardHost, counts);
  screen.append(back, el('i', 'tt-shafts'), beam, dark, arena, painter.canvas, flash, rise, panel, slam);

  // ------------------------------------------------------------ state
  let open = false;
  let stop: Stop = 'intro';
  let entry: TitanEntry | null = null;
  let fight: TitanFight | null = null;
  let rank: TitanRank = 1;
  let raf = 0;
  /** When the frame on screen was drawn, and the one before it began. */
  let last = 0;
  let lastFrame = 0;
  let clock = 0;
  let frozen = false;
  let paid: { rewards: Reward[]; fresh: boolean } | null = null;
  let hammer: HTMLImageElement | null = null;
  let lesson: CanvasRenderingContext2D | null = null;
  let lessonW = 0;
  let lessonH = 0;
  let spentSeen = 0;
  const opened = new Uint8Array(64);
  let phaseSeen = 0;
  let resting = false;
  const misses = { late: 0, early: 0, slow: 0, fooled: 0 };
  /** Seconds left of each of the Titan's reactions. */
  let roarLeft = 0;
  let laughLeft = 0;
  let hurtLeft = 0;
  let slowLeft = 0;
  let after: { left: number; run: () => void } | null = null;
  /** The whole screen shaking, in pixels; and the body knocked about on a spring, in picture sizes. */
  let jolt = 0;
  let jolted = false;
  const knocked = { x: 0, y: 0, r: 0, s: 0, vx: 0, vy: 0, vr: 0, vs: 0 };
  /** The eye moves in on the last hit. */
  const zoom = { k: 1, u: 0.5, v: 0.5 };
  let arriveT = 0;
  let steps = 0;
  /** How near it has come: 1 is in front of you. */
  let near = 1;
  /** Titans met this visit: the second time they waste no time. */
  const met = new Set<number>();
  let row = 0;
  let bestRow = 0;
  let count: { node: HTMLElement; to: number; t: number } | null = null;
  let skippable = false;
  /** Everything started by a card that must stop with it. */
  let timers: number[] = [];
  let resizer: ResizeObserver | null = null;

  // ------------------------------------------------------------ sizes
  let w = 0;
  let h = 0;
  let side = SIDE_MIN;
  /** Where the picture stands in a fight and over a card; `pose` glides between them. */
  const battle = { x: 0, y: 0, k: 1 };
  const carded = { x: 0, y: 0, k: 1 };
  const pose = { x: 0, y: 0, k: 1 };
  let settled = false;

  function fit(): void {
    if (!open) return;
    w = screen.clientWidth;
    h = screen.clientHeight;
    if (!w || !h) return;
    const wide = w > h;
    setClass(screen, 'is-wide', wide);
    side = wide ? Math.max(SIDE_MIN, Math.min(h - 16, w - 330)) : Math.max(SIDE_MIN, Math.min(w - 16, h - 250));
    side = Math.min(side, w - 4);
    arena.style.width = arena.style.height = `${side}px`;
    screen.style.setProperty('--col', wide ? `${side + 20}px` : '0px');
    painter.resize(w, h);
    if (wide) {
      battle.x = carded.x = 8;
      battle.y = carded.y = (h - side) / 2;
      carded.k = 1;
    } else {
      const top = life.offsetTop + life.offsetHeight;
      const room = h - top - counts.offsetHeight - side;
      battle.x = (w - side) / 2;
      battle.y = top + room * 0.5;
      const from = head.offsetTop + head.offsetHeight + 2;
      const card = cardHost.offsetHeight;
      // the Titan stands on the card, its feet just behind the edge
      const free = h - card - from + (card ? side * 0.03 : 0);
      carded.k = Math.min(1, Math.max(0.42, free / side));
      carded.x = (w - side * carded.k) / 2;
      carded.y = from + Math.max(0, (free - side * carded.k) * 0.7);
    }
    const a = screen.getBoundingClientRect();
    const b = hpBar.getBoundingClientRect();
    painter.place(battle.x, battle.y, side);
    screen.style.setProperty('--feet', `${battle.y + side * FEET}px`);
    if (b.width) painter.aim(b.left - a.left + b.width / 2, b.top - a.top + b.height / 2);
    paintBack();
    if (!settled) Object.assign(pose, carded);
  }

  // ------------------------------------------------------------ the place behind
  let backKey = '';
  function paintBack(): void {
    if (!entry) return;
    const img = sprite(`place/${entry.tier}-back`);
    const key = `${entry.tier}|${w}|${h}|${!!img}|${Math.round(battle.y)}`;
    if (key === backKey) return;
    backKey = key;
    const bw = Math.ceil(w / 2);
    const bh = Math.ceil(h / 2);
    back.width = bw;
    back.height = bh;
    const g = back.getContext('2d');
    if (!g) return;
    if (img) {
      // blurred by shrinking it: the filter does not exist in every browser
      const cover = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
      const iw = img.naturalWidth * cover;
      const ih = img.naturalHeight * cover;
      let from: CanvasImageSource = img;
      for (const px of [120, 64, 130]) {
        const step = document.createElement('canvas');
        step.width = px;
        step.height = Math.ceil((px * bh) / bw);
        const s = step.getContext('2d')!;
        s.imageSmoothingQuality = 'high';
        if (from === img) {
          const k = px / bw;
          s.drawImage(img, ((bw - iw) / 2) * k, (bh - ih) * 0.35 * k, iw * k, ih * k);
        } else s.drawImage(from, 0, 0, step.width, step.height);
        from = step;
      }
      g.imageSmoothingQuality = 'high';
      g.drawImage(from, 0, 0, bw, bh);
      g.fillStyle = 'rgba(14, 8, 22, 0.2)';
      g.fillRect(0, 0, bw, bh);
    } else {
      const t = getTier(entry.tier);
      const grad = g.createLinearGradient(0, 0, 0, bh);
      grad.addColorStop(0, t.shell);
      grad.addColorStop(1, '#160d18');
      g.fillStyle = grad;
      g.fillRect(0, 0, bw, bh);
    }
    const look = lookOf(entry.tier);
    g.save();
    g.scale(bw / w, bh / h);
    // the light of the place pours down behind it
    const pour = g.createRadialGradient(battle.x + side / 2, battle.y + side * 0.4, side * 0.1, battle.x + side / 2, battle.y + side * 0.4, side * 0.85);
    pour.addColorStop(0, `${look.light}cc`);
    pour.addColorStop(0.5, `${look.light}44`);
    pour.addColorStop(1, `${look.light}00`);
    g.fillStyle = pour;
    g.fillRect(0, 0, w, h);
    drawFloor(g, battle.x + side / 2, battle.y + side * 0.935, side, w, h, look, entry.tier);
    g.restore();
    const shade = g.createLinearGradient(0, 0, 0, bh);
    shade.addColorStop(0, 'rgba(12, 6, 18, 0.72)');
    shade.addColorStop(0.28, 'rgba(12, 6, 18, 0)');
    shade.addColorStop(0.8, 'rgba(12, 6, 18, 0)');
    shade.addColorStop(1, 'rgba(12, 6, 18, 0.7)');
    g.fillStyle = shade;
    g.fillRect(0, 0, bw, bh);
  }

  // ------------------------------------------------------------ the Titan's face
  let drawnState = '';
  let shownBroken = false;
  let noArt = false;
  function drawStandIn(state: 'idle' | 'hurt' | 'broken'): void {
    if (!noArt || !entry || drawnState === state) return;
    drawnState = state;
    boulder.width = boulder.height = 512;
    const g = boulder.getContext('2d');
    if (g) drawBoulder(g, 512, entry.def, state);
  }
  let dressed = '';
  /** Its cracks, its dark shape and the pieces that can break off all come from its own picture. */
  function dress(): void {
    if (!entry) return;
    const real = pics.idle.classList.contains('is-ready') && pics.idle.naturalWidth > 0;
    const key = `${entry.tier}|${real}`;
    if (key === dressed) return;
    dressed = key;
    const look = lookOf(entry.tier);
    const body = real ? pics.idle : boulder;
    const ink = (c: HTMLCanvasElement): CanvasRenderingContext2D | null => c.getContext('2d');
    veins.forEach((c, i) => {
      const g = ink(c);
      if (g) drawCracks(g, BODY_PX, entry!.def, look, i, body);
    });
    const g = ink(shape);
    if (g) drawShape(g, BODY_PX, body, look.hue);
    if (real) painter.setBody(pics.idle);
  }
  function load(def: TitanDef): void {
    const t = def.tier;
    const look = lookOf(t);
    drawnState = '';
    noArt = false;
    setClass(screen, 'no-art', false);
    const [x, y, rx, ry] = look.face;
    const mask = `radial-gradient(ellipse ${rx * 145}% ${ry * 145}% at ${x * 100}% ${y * 100}%, transparent 62%, #000 100%)`;
    pics.cracks.style.setProperty('-webkit-mask-image', mask);
    pics.cracks.style.setProperty('mask-image', mask);
    const standIn = (): void => {
      if (entry?.tier !== t || noArt) return;
      noArt = true;
      setClass(screen, 'no-art', true);
      drawStandIn(shownBroken ? 'broken' : 'idle');
      dress();
    };
    for (const [key, name] of [['idle', `${t}`], ['hurt', `${t}-hurt`], ['cracks', `${t}-hurt`], ['broken', `${t}-broken`]] as const) {
      const url = spriteUrl(`titan/${name}`);
      const img = pics[key];
      img.classList.remove('is-ready');
      img.onload = () => {
        img.classList.add('is-ready');
        if (key !== 'idle') return;
        noArt = false;
        setClass(screen, 'no-art', false);
        dress();
      };
      img.onerror = key === 'idle' ? standIn : null;
      if (!url) {
        img.removeAttribute('src');
        if (key === 'idle') standIn();
        continue;
      }
      // a picture set to the address it already has does not always load again
      if (img.getAttribute('src') === url && img.complete && img.naturalWidth) {
        img.classList.add('is-ready');
        if (key === 'idle') dress();
      } else img.src = url;
    }
    if (!noArt) timers.push(window.setTimeout(() => !pics.idle.classList.contains('is-ready') && standIn(), 900));
    // the place's picture may still be on its way
    timers.push(window.setTimeout(paintBack, 700), window.setTimeout(paintBack, 2500));
  }
  function wince(on: boolean): void {
    setClass(arena, 'is-hurt', on);
    if (!shownBroken) drawStandIn(on ? 'hurt' : 'idle');
  }
  function breakOpen(on: boolean): void {
    shownBroken = on;
    setClass(arena, 'is-broken', on);
    if (on) drawStandIn('broken');
  }

  // ------------------------------------------------------------ the bars
  function showLife(hp: number, max: number): void {
    const p = (hp / max).toFixed(3);
    hpLeft.style.transform = hpLost.style.transform = `scaleX(${p})`;
    setText(hpNum, String(hp));
    const lost = 1 - hp / max;
    veins.forEach((c, i) => {
      c.style.opacity = Math.max(0, Math.min(1, (lost - 0.02 - i * 0.3) / 0.26)).toFixed(2);
    });
    setClass(hpBar, 'is-low', hp > 0 && lost > 0.72);
  }
  function showRow(): void {
    const heat = HEAT.filter((n) => row >= n).length;
    combo.dataset.heat = String(heat);
    setClass(combo, 'is-on', row > 1);
    if (row < 2) return;
    setText(comboNum, `x${row}`);
    pop(comboNum, 1.4 + heat * 0.1, 280);
  }
  function showCounts(): void {
    const v = fight?.view();
    setText(cPerfect, String(v?.perfect ?? 0));
    setText(cGood, String(v?.good ?? 0));
    setText(cMiss, String(v?.miss ?? 0));
  }
  function showPhase(phase: number, done: boolean): void {
    phasePips.forEach((n, i) => {
      n.className = i < phase || done ? 'is-done' : i === phase ? 'is-now' : '';
    });
    screen.dataset.phase = String(phase);
  }
  function slamWord(title: string, text = '', at = 0.5, cls = ''): void {
    slam.innerHTML = `<b>${title}</b>${text ? `<small>${text}</small>` : ''}`;
    slam.className = `tt-slam ${cls}`;
    slam.style.top = `${pose.y + side * pose.k * at}px`;
    slam.style.left = `${pose.x + (side * pose.k) / 2}px`;
    slam.classList.remove('is-on');
    void slam.offsetWidth; // once a phase: starts the animation over
    slam.classList.add('is-on');
  }

  // ------------------------------------------------------------ cards
  function setCard(node: HTMLElement | null): void {
    cardHost.replaceChildren(...(node ? [node] : []));
    lesson = null;
    setClass(screen, 'has-card', !!node);
    // the pressed button went with its card: keep the focus here, on nothing in particular
    if (open) screen.focus({ preventScroll: true });
    fit();
  }
  function dropTimers(): void {
    for (const t of timers) window.clearTimeout(t);
    timers = [];
  }
  function go(next: Stop): void {
    stop = next;
    screen.dataset.stop = next;
  }
  function find(tier: number): TitanEntry | null {
    return engine.titan.view().titans.find((t) => t.tier === tier) ?? null;
  }

  function prizeTiles(tier: number, r: TitanRank, rewards: readonly Reward[]): HTMLElement[] {
    const prize = rankPrize(tier, r);
    const tile = (icon: string, text: string, cls = ''): HTMLElement => el('span', `tt-prize ${cls}`, `<i>${icon}</i><b>${text}</b>`);
    const list = rewards.map((x) => {
      const t = rewardTile(x, engine.state().selectedTier);
      return tile(t.icon, x.kind === 'gems' ? `${t.short} gems` : t.short);
    });
    if (prize.coinBonus) list.push(tile(coinIcon(), `+${Math.round(prize.coinBonus * 100)}% coins`, 'is-bonus'));
    if (prize.trophy) {
      const url = spriteUrl(`titan/trophy-${tier}`);
      list.push(tile(url ? `<span class="tt-cup" style="background-image:url('${url}')"></span>` : '', 'Trophy', 'is-trophy'));
    }
    return list;
  }

  function begin(tier: number): void {
    const found = find(tier);
    if (!found?.fights) return hide();
    entry = found;
    rank = found.fights;
    fight = null;
    after = null;
    row = bestRow = 0;
    showRow();
    screen.style.setProperty('--hue', lookOf(tier).hue);
    screen.style.setProperty('--light', lookOf(tier).light);
    painter.setTitan(tier);
    painter.clear();
    breakOpen(false);
    wince(false);
    setClass(arena, 'is-cracked', false);
    showLife(TITAN_HP, TITAN_HP);
    zoom.k = near = 1;
    rise.replaceChildren();
    load(found.def);
    setText(nameNode, found.def.name);
    setText(rankNode, RANK_NAMES[rank]);
    pipHost.innerHTML = rankPips(found.rank);
    if (calm()) {
      cue('titanIntro');
      showIntro();
    } else arrive();
  }

  // ------------------------------------------------------------ the entrance
  function arrive(): void {
    const again = met.has(entry!.tier);
    met.add(entry!.tier);
    go('arrive');
    setCard(null);
    Object.assign(pose, battle);
    setClass(screen, 'is-dark', true);
    steps = again ? 2 : 0;
    arriveT = again ? STEPS[2] - 0.05 : 0;
    near = again ? 0.86 : 0.6;
  }
  function entrance(real: number): void {
    arriveT += real;
    if (steps < 3 && arriveT >= STEPS[steps]!) {
      steps++;
      jolt = 5 + steps * 4;
      painter.stomp(0.5 + steps * 0.25);
      cue(steps === 3 ? 'titanIntro' : steps === 1 ? 'bossEnter' : 'titanGlance');
    }
    near += (0.6 + steps * 0.4 / 3 - near) * (1 - Math.exp(-real * 11));
    const lit = Math.max(0, Math.min(1, (arriveT - EYES_AT) / 0.14));
    const named = arriveT - NAME_AT;
    painter.setGlow(named > 0 ? Math.max(0, 1.4 - named * 2.4) : lit * (0.85 + 0.15 * Math.sin(arriveT * 40)), 0);
    if (named >= 0 && screen.classList.contains('is-dark')) {
      setClass(screen, 'is-dark', false);
      near = 1;
      roarLeft = 0.8;
      jolt = 20;
      painter.stomp(1.5);
      animate(flash, [{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
      slamWord(entry!.def.name, RANK_NAMES[rank], 0.8, 'is-name');
    }
    if (arriveT >= CARD_AT) showIntro();
  }
  function skipArrival(): void {
    if (steps < 3) cue('titanIntro');
    slam.classList.remove('is-on');
    showIntro();
  }

  function showIntro(): void {
    if (!entry) return;
    const { tier } = entry;
    const found = entry;
    go('intro');
    setClass(screen, 'is-dark', false);
    near = 1;
    painter.setGlow(0, 0);
    const replay = found.rank >= rank;
    const rule = RULES[rank];
    const card = el('div', 'tt-card is-intro', `
      <div class="tt-rule"><canvas class="tt-demo" aria-hidden="true"></canvas><span><em>${rank === 1 ? 'How to win' : 'New rule'}</em><b>${rule.title}</b><small>${rule.text}</small></span></div>
      <div class="tt-win"><small>${replay ? 'Beaten already. Fight for a better score.' : 'Win for the first time'}</small><div class="tt-prizes"></div></div>`, 'titan-intro');
    const row = card.querySelector('.tt-prizes')!;
    if (replay) row.append(el('span', 'tt-best', `Best score <b>${found.best}</b>`));
    else row.append(...prizeTiles(tier, rank, rankPrize(tier, rank).rewards));
    const buttons = el('div', 'tt-buttons');
    buttons.append(button('btn btn-gold btn-big can-buy', 'Start', 'titan-start', () => startFight()));
    card.append(buttons);
    setCard(card);
    const demo = card.querySelector<HTMLCanvasElement>('.tt-demo')!;
    lessonW = demo.clientWidth;
    lessonH = demo.clientHeight;
    const k = Math.min(2, window.devicePixelRatio || 1);
    demo.width = lessonW * k;
    demo.height = lessonH * k;
    lesson = demo.getContext('2d');
    lesson?.scale(k, k);
    if (calm()) roarLeft = 0.7;
  }

  function startFight(): void {
    if (!entry || stop === 'fight') return;
    dropTimers();
    fight = engine.titan.begin(entry.tier);
    if (!fight) return hide();
    const v = fight.view();
    rank = v.rank;
    paid = null;
    after = null;
    spentSeen = 0;
    phaseSeen = 0;
    resting = false;
    opened.fill(0);
    misses.late = misses.early = misses.slow = misses.fooled = 0;
    const s = engine.state();
    const worn = s.vault.worn;
    hammer = (worn ? (sprite(`skins/stills_${worn}`) ?? sprite(`skins/${worn}`)) : null) ?? sprite(`hammer/${hammerLook(s)}`);
    painter.clear();
    breakOpen(false);
    wince(false);
    setClass(arena, 'is-cracked', false);
    zoom.k = 1;
    rise.replaceChildren();
    row = bestRow = 0;
    showRow();
    showLife(v.hp, v.hpMax);
    showCounts();
    showPhase(0, false);
    go('fight');
    setCard(null);
    sound.ui('tap');
    slamWord('Phase 1');
  }

  function onSpent(): void {
    const v = fight!.view();
    for (; spentSeen < v.spent.length; spentSeen++) {
      const s = v.spent[spentSeen]!;
      // a tap has already been shown; what is left are rings that closed by themselves
      if (s.grade !== 'MISS' || s.kind === 'decoy') continue;
      misses.late++;
      row = 0;
      showRow();
      painter.missed(s.x, s.y);
      cue('titanGlance');
      showCounts();
    }
  }

  function tap(clientX: number, clientY: number, stamp: number): void {
    if (stop !== 'fight' || !fight || frozen) return;
    const box = screen.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    strike((x - battle.x) / side, (y - battle.y) / side, x, y, stamp);
  }

  function strike(u: number, v: number, x: number, y: number, stamp: number): void {
    if (!fight) return;
    const view = fight.view();
    const hp = view.hp;
    const late = Math.max(0, (stamp - last) / 1000) + SCREEN_LAG;
    const hit = fight.tap(u, v, late);
    if (!hit) {
      painter.ripple(x, y);
      return;
    }
    const spot = view.spent[view.spent.length - 1]!;
    spentSeen = view.spent.length;
    const solid = hit.kind !== 'decoy' && (hit.grade === 'PERFECT' || hit.grade === 'GOOD');
    if (solid) bestRow = Math.max(bestRow, ++row);
    else if (hit.kind === 'decoy') row = 0;
    painter.hit(spot.x, spot.y, hit.grade, hit.kind, hp - view.hp, hammer, HEAT.filter((n) => row >= n).length);
    showCounts();
    showRow();
    if (hit.kind === 'decoy') {
      misses.fooled++;
      cue('titanTrap');
      laughLeft = 0.45;
      animate(screen, [{ boxShadow: 'inset 0 0 0 0 #ff3b28' }, { boxShadow: 'inset 0 0 60px 14px #ff3b28' }, { boxShadow: 'inset 0 0 0 0 #ff3b28' }], { duration: 300 });
      return;
    }
    if (hit.grade === 'GLANCE') lastRing > 1 ? misses.early++ : misses.slow++;
    cue(hit.grade === 'PERFECT' ? 'titanPerfect' : hit.grade === 'GOOD' ? 'titanGood' : 'titanGlance');
    showLife(view.hp, view.hpMax);
    const power = hit.grade === 'PERFECT' ? 1 : hit.grade === 'GOOD' ? 0.62 : 0.2;
    knock(spot.x, spot.y, power);
    if (power === 1) jolt = Math.max(jolt, 7);
    zoom.u = spot.x;
    zoom.v = spot.y;
    hurtLeft = hit.grade === 'GLANCE' ? 0.1 : 0.26;
    wince(true);
    if (view.done) finish(view.done);
  }
  /** Away from the hammer, turning about its feet. */
  function knock(u: number, v: number, power: number): void {
    if (calm()) return;
    knocked.vx += (0.5 - u) * 3.4 * power;
    knocked.vy += (0.35 - v * 0.7) * 1.5 * power;
    knocked.vr += (0.5 - u) * 6 * power;
    knocked.vs -= 1.9 * power;
  }
  /** The ring that a tap is about to meet, read before the fight takes it away. */
  let lastRing = 1;

  // ------------------------------------------------------------ the endings
  function finish(result: FightResult): void {
    go('ending');
    const r: FightResult = { ...result };
    if (r.won) {
      slowLeft = calm() ? 0 : SLOW_SECONDS;
      const { tier } = entry!;
      const [hx, hy] = lookOf(tier).heart;
      if (!calm()) {
        // white just as the light has filled every crack, so the bodies change over unseen
        animate(flash, [{ opacity: 0 }, { opacity: 0.12, offset: 0.26 }, { opacity: 1, offset: 0.46 }, { opacity: 1, offset: 0.54 }, { opacity: 0 }], { duration: SLOW_SECONDS * 2150, easing: 'linear' });
      }
      after = {
        left: slowLeft + 0.03,
        run: () => {
          cue('titanBreak');
          breakOpen(true);
          wince(false);
          showPhase(2, true);
          painter.setGlow(0, 0);
          painter.setHeart(true);
          painter.burst(hx, hy);
          jolt = 26;
          skippable = true;
          slamWord('Shattered!', '', 0.86, 'is-win');
          after = {
            left: calm() ? 0 : 0.34,
            run: () => {
              if (!calm()) raise(tier, r.rank);
              after = { left: calm() ? 0.2 : 1.5, run: () => showWin(r) };
            },
          };
        },
      };
      return;
    }
    cue('titanHeld');
    laughLeft = 1.3;
    after = { left: calm() ? 0.1 : 0.75, run: () => showLoss(r) };
  }

  /** The medal climbs out of the heart and hangs over the Titan until the card takes it. */
  function raise(tier: number, won: TitanRank): void {
    const [hx, hy] = lookOf(tier).heart;
    const y = battle.y + hy * side;
    const top = Math.max(head.offsetTop + head.offsetHeight + 74, y - side * 0.3);
    rise.innerHTML = `<i></i>${medalHtml(tier, won)}`;
    rise.style.left = `${battle.x + hx * side}px`;
    rise.style.top = `${top}px`;
    animate(rise, [
      { transform: `translateY(${y - top}px) scale(0.1)`, opacity: 0 },
      { transform: `translateY(${(y - top) * 0.5}px) scale(0.8)`, opacity: 1, offset: 0.3 },
      { transform: 'translateY(-8px) scale(1.12)', opacity: 1, offset: 0.72 },
      { transform: 'none', opacity: 1 },
    ], { duration: 900, easing: 'cubic-bezier(.3,.1,.3,1)' });
    cue('titanPrize');
  }

  /** Score beside the best one, on a bar that is full when every spot is struck perfectly. */
  function scoreRow(score: number, before: number): HTMLElement {
    const full = Math.max(TOP_SCORE, score, before);
    const fresh = score > before;
    const node = el('div', `tt-score${fresh ? ' is-new' : ''}`, `
      <span><small>Score</small><b>0</b></span>
      <span class="tt-scorebar"><i style="--at:${(score / full).toFixed(3)}"></i>${before ? `<u style="left:${((before / full) * 100).toFixed(1)}%"></u>` : ''}</span>
      <span><small>Best</small><b>${Math.max(score, before)}</b></span>${fresh ? '<em>New best!</em>' : ''}`, 'titan-score');
    const num = node.querySelector('b')!;
    if (calm()) setText(num, String(score));
    else count = { node: num, to: score, t: -0.25 };
    return node;
  }

  function tally(r: FightResult): string {
    return `<p class="tt-tally">${bestRow > 2 ? `<span class="is-row"><b>${bestRow}</b> in a row</span>` : ''}<span class="is-perfect"><b>${r.perfect}</b> Perfect</span><span class="is-good"><b>${r.good}</b> Good</span>${r.glance ? `<span><b>${r.glance}</b> Glance</span>` : ''}<span class="is-miss"><b>${r.miss}</b> Miss</span></p>`;
  }

  function showWin(r: FightResult): void {
    if (!entry) return;
    const before = entry.best;
    const found = find(entry.tier)!;
    entry = found;
    skippable = false;
    const text = titanText(r);
    const next = found.fights !== null && found.fights > r.rank;
    const card = el('div', 'tt-card is-won', `<div class="tt-crest">${medalHtml(found.tier, r.rank)}</div><h2>${text.headline}</h2><p class="tt-line">${text.line}</p>`, 'titan-result');
    const fresh = paid?.fresh ?? false;
    const tiles = fresh ? prizeTiles(found.tier, r.rank, paid!.rewards) : [];
    card.append(scoreRow(r.score, before));
    if (tiles.length) {
      const prizes = el('div', 'tt-prizes');
      prizes.append(...tiles);
      card.append(prizes);
    }
    card.insertAdjacentHTML('beforeend', tally(r));
    const buttons = el('div', 'tt-buttons');
    buttons.append(button(`btn ${next ? 'btn-slate' : 'btn-gold'} btn-big`, 'Back to the bench', 'titan-back', () => hide()));
    if (next) buttons.append(button('btn btn-gold btn-big can-buy', 'Next rank', 'titan-next', () => {
      painter.setHeart(false);
      begin(found.tier);
    }));
    card.append(buttons);
    go('result');
    setCard(card);

    // the medal drops onto the card and its pip fills, then each prize flies out of the heart to its place
    const crest = card.querySelector<HTMLElement>('.tt-crest')!;
    const from = rise.firstElementChild ? rise.getBoundingClientRect() : null;
    if (from) {
      const to = crest.getBoundingClientRect();
      const lift = `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px)`;
      animate(crest, [{ transform: `${lift} scale(1.7)` }, { transform: `${lift} scale(1.7)`, offset: 0.2 }, { transform: 'scale(0.9)', offset: 0.8 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.5,0,.4,1)' });
    }
    rise.replaceChildren();
    timers.push(window.setTimeout(() => {
      pipHost.innerHTML = rankPips(found.rank);
      const pip = pipHost.querySelector(`.r${r.rank}`);
      if (pip) pop(pip, 1.9, 520);
    }, 460));
    const heart = lookOf(found.tier).heart;
    tiles.forEach((tile, i) => {
      const delay = calm() ? 0 : 760 + i * 400;
      const box = screen.getBoundingClientRect();
      const at = tile.getBoundingClientRect();
      const dx = box.left + carded.x + heart[0] * side * carded.k - (at.left + at.width / 2);
      const dy = box.top + carded.y + heart[1] * side * carded.k - (at.top + at.height / 2);
      const trophy = tile.classList.contains('is-trophy');
      animate(tile, trophy
        ? [{ transform: 'translate(0, -130px) scale(2.1)', opacity: 0 }, { transform: 'translate(0, -120px) scale(2.1)', opacity: 1, offset: 0.35 }, { transform: 'translate(0, 0) scale(1.12, 0.86)', opacity: 1, offset: 0.78 }, { transform: 'none', opacity: 1 }]
        : [{ transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 }, { transform: `translate(${dx * 0.55}px, ${dy * 0.8}px) scale(1.5)`, opacity: 1, offset: 0.45 }, { transform: 'scale(1.16)', opacity: 1, offset: 0.85 }, { transform: 'none', opacity: 1 }],
      { duration: trophy ? 620 : 520, delay, easing: 'cubic-bezier(.4,.1,.4,1)', fill: 'backwards' });
      timers.push(window.setTimeout(() => {
        cue('titanPrize');
        burst(screen, at.left - box.left + at.width / 2, at.top - box.top + at.height / 2, trophy ? ['#fff3a8', '#ffc83a'] : [lookOf(found.tier).hue, '#fff6d8'], trophy ? 20 : 11, trophy ? 84 : 54);
      }, delay + 430));
    });
  }

  function showLoss(r: FightResult): void {
    const v = fight!.view();
    const reasons = ([
      [misses.late, (n: number) => `Late on ${n} ${n === 1 ? 'spot' : 'spots'}`],
      [misses.fooled, (n: number) => `Fell for ${n} ${n === 1 ? 'trap' : 'traps'}`],
      [misses.early, (n: number) => `Early on ${n} ${n === 1 ? 'tap' : 'taps'}`],
      [misses.slow, (n: number) => `Slow on ${n} ${n === 1 ? 'tap' : 'taps'}`],
    ] as const).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).slice(0, 3);
    const card = el('div', 'tt-card is-lost', `
      <h2>The Titan held</h2><p class="tt-line"><b>${v.hp}</b> health left</p>
      <div class="tt-why">${reasons.map(([n, say]) => `<span>${say(n)}</span>`).join('')}</div>
      <p class="tt-tip">${titanText(r).line}</p>${tally(r)}`, 'titan-result');
    card.querySelector('.tt-why')!.before(scoreRow(r.score, entry!.best));
    const buttons = el('div', 'tt-buttons');
    buttons.append(
      button('btn btn-slate btn-big', 'Back', 'titan-back', () => hide()),
      button('btn btn-gold btn-big can-buy', 'Try again', 'titan-retry', () => startFight()),
    );
    card.append(buttons);
    go('result');
    setCard(card);
  }

  // ------------------------------------------------------------ the one loop
  const landed = (): void => pop(hpBar, 1.05, 160);

  function frame(now: number): void {
    if (!open) return;
    raf = requestAnimationFrame(frame);
    const real = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    last = now;
    if (frozen) return;
    let dt = real;
    if (slowLeft > 0) {
      slowLeft -= real;
      dt *= SLOW_RATE;
      const p = 1 - Math.max(0, slowLeft) / SLOW_SECONDS;
      zoom.k = 1 + 0.26 * p * p;
      painter.setGlow(p, p);
    } else if (zoom.k !== 1) {
      zoom.k = Math.abs(zoom.k - 1) < 0.003 ? 1 : 1 + (zoom.k - 1) * Math.exp(-real * 6);
    }
    if (stop === 'arrive') entrance(real);
    if (count) {
      count.t += real;
      const p = Math.max(0, Math.min(1, count.t / 0.7));
      setText(count.node, String(Math.round(count.to * (1 - (1 - p) * (1 - p)))));
      if (p >= 1) count = null;
    }
    clock += dt;
    let v = null;
    if (fight && stop === 'fight') {
      fight.update(real);
      v = fight.view();
      onSpent();
      for (const s of v.spots) {
        if (opened[s.id]) continue;
        opened[s.id] = 1;
        if (s.kind === 'weak') cue('titanSpot');
      }
      if (v.phase !== phaseSeen) {
        phaseSeen = v.phase;
        resting = true;
        roarLeft = 0.8;
        cue('titanPhase');
        showPhase(v.phase, false);
        setClass(arena, 'is-cracked', true);
        painter.shed(v.phase);
        knock(0.5, 0.2, 1.7);
        jolt = 18;
        animate(flash, [{ opacity: 0.6 }, { opacity: 0 }], { duration: 320, easing: 'ease-out' });
        wince(true);
        hurtLeft = 0.75;
        slamWord(`Phase ${v.phase + 1}`, v.phase === 1 ? (rank === 3 ? 'The spots drift' : 'Two at a time') : 'It is almost open');
      }
      if (resting && v.rest <= 0) resting = false;
      if (v.done) finish(v.done);
    }
    if (hurtLeft > 0 && (hurtLeft -= dt) <= 0 && stop !== 'ending') wince(false);
    if (after && (after.left -= real) <= 0) {
      const { run } = after;
      after = null;
      run();
    }

    // ---- where the picture is: gliding between its two places, and never still
    const goal = stop === 'fight' || stop === 'ending' || stop === 'arrive' ? battle : carded;
    const pull = !settled || calm() ? 1 : 1 - Math.exp(-real * 9);
    settled = true;
    pose.x += (goal.x - pose.x) * pull;
    pose.y += (goal.y - pose.y) * pull;
    pose.k += (goal.k - pose.k) * pull;
    if (stop === 'fight' && Math.abs(pose.k - 1) < 0.004) Object.assign(pose, battle);
    let dx = 0;
    let dy = 0;
    let turn = 0;
    let sx = 1;
    let sy = 1;
    if (!calm()) {
      if (jolt > 0.4) {
        jolt *= Math.exp(-real * 7.5);
        dx = Math.sin(now * 0.075) * jolt;
        dy = Math.cos(now * 0.093) * jolt * 0.7;
        jolted = true;
        back.style.transform = `translate(${(dx * 0.6).toFixed(1)}px, ${(dy * 0.6).toFixed(1)}px) scale(1.04)`;
      } else if (jolted) {
        jolted = false;
        back.style.transform = '';
      }
      // a stiff spring, in two small steps so a slow frame cannot throw it off
      const bit = Math.min(0.033, dt) / 2;
      const o = knocked;
      for (let i = 0; i < 2; i++) {
        o.vx -= (o.x * 520 + o.vx * 19) * bit;
        o.vy -= (o.y * 520 + o.vy * 19) * bit;
        o.vr -= (o.r * 420 + o.vr * 15) * bit;
        o.vs -= (o.s * 520 + o.vs * 17) * bit;
        o.x += o.vx * bit;
        o.y += o.vy * bit;
        o.r += o.vr * bit;
        o.s += o.vs * bit;
      }
      dx += o.x * side;
      dy += o.y * side;
      turn = o.r;
      sy += o.s;
      sx -= o.s * 0.6;
      if (roarLeft > 0) {
        roarLeft -= dt;
        const k = Math.max(0, Math.sin((roarLeft / 0.8) * Math.PI)) * 0.07;
        sx += k;
        sy += k + Math.sin(clock * 60) * 0.006;
      }
      if (laughLeft > 0) {
        laughLeft -= dt;
        const k = Math.abs(Math.sin(clock * 15));
        dy -= k * side * 0.03;
        sy += (0.5 - k) * 0.04;
      }
      // breath: hardly any in a fight, where the rings have to sit on it
      const k = Math.sin(clock * 2.1) * (stop === 'fight' ? 0.004 : 0.01);
      sy += k;
      sx -= k * 0.6;
    }
    // it comes nearer from its feet; the eye moves in on the spot last struck
    const big = side * pose.k;
    const scale = pose.k * zoom.k * near;
    const left = pose.x + big * ((1 - zoom.k) * zoom.u + zoom.k * (1 - near) * 0.5);
    const top = pose.y + big * ((1 - zoom.k) * zoom.v + zoom.k * (1 - near) * FEET);
    arena.style.transform = `translate(${(left - (1 - scale) * side * 0.5 + dx).toFixed(2)}px, ${(top - (1 - scale) * side * FEET + dy).toFixed(2)}px) rotate(${turn.toFixed(4)}rad) scale(${(scale * sx).toFixed(4)}, ${(scale * sy).toFixed(4)})`;
    painter.place(left, top, side * scale);
    painter.lean(dx, dy, turn);
    painter.draw(dt, stop === 'fight' && fight ? fight.view() : null, landed);
    if (lesson) painter.lesson(lesson, lessonW, lessonH, rank, clock);
  }

  // ------------------------------------------------------------ taps
  /** A tap goes straight on to the card from the entrance, and from the prize once it is open. */
  function hurry(target: EventTarget | null): boolean {
    if (target instanceof Element && target.closest('button')) return false;
    if (stop === 'arrive' && arriveT > 0.15) skipArrival();
    else if (stop === 'ending' && skippable && after && rise.firstElementChild) after.left = Math.min(after.left, 0.05);
    else return false;
    return true;
  }
  screen.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (ev.button > 0) return;
    if (frozen) return thaw();
    if (hurry(ev.target)) return;
    if (stop !== 'fight' || !fight) return;
    ev.preventDefault();
    const box = screen.getBoundingClientRect();
    const u = (ev.clientX - box.left - battle.x) / side;
    const v = (ev.clientY - box.top - battle.y) / side;
    let near = Infinity;
    for (const s of fight.view().spots) {
      const d = Math.hypot(s.x - u, s.y - v);
      if (d < near) [near, lastRing] = [d, s.ring];
    }
    tap(ev.clientX, ev.clientY, performance.now());
  });
  screen.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') return;
    ev.stopPropagation();
    if ((ev.code !== 'Space' && ev.code !== 'Enter') || ev.repeat) return;
    if (hurry(ev.target)) return ev.preventDefault();
    if (stop !== 'fight' || !fight) return;
    if (frozen) return thaw();
    ev.preventDefault();
    // one key plays the whole fight: it strikes the weak spot whose ring is furthest in
    let best = null;
    for (const s of fight.view().spots) if (s.kind === 'weak' && (!best || s.ring < best.ring)) best = s;
    if (!best) return;
    lastRing = best.ring;
    strike(best.x, best.y, 0, 0, performance.now());
  });

  /** Coming back to a fight that ran on would be unfair: it waits for a tap. */
  function freeze(): void {
    if (!open || stop !== 'fight' || document.visibilityState !== 'hidden') return;
    frozen = true;
    setClass(screen, 'is-frozen', true);
    slamWord('Paused', 'Tap to go on');
  }
  function thaw(): void {
    frozen = false;
    setClass(screen, 'is-frozen', false);
    slam.classList.remove('is-on');
    last = lastFrame = performance.now();
  }
  document.addEventListener('visibilitychange', freeze);

  engine.on((e) => {
    if (e.type === 'titan-result' && open) paid = { rewards: e.rewards, fresh: e.newMedal || e.rewards.some((x) => x.kind === 'skin') };
  });

  function hide(): void {
    if (!open) return;
    open = false;
    cancelAnimationFrame(raf);
    resizer?.disconnect();
    dropTimers();
    thaw();
    fight = null;
    after = null;
    lesson = null;
    count = null;
    skippable = false;
    jolt = 0;
    sound.ui('close');
    engine.setPaused(false, 'titan');
    ui.lock('titan', false);
    screen.classList.add('leaving');
    window.setTimeout(() => {
      if (open) return;
      screen.remove();
      setCard(null);
      painter.clear();
    }, 220);
  }

  return {
    get open() {
      return open;
    },
    probe() {
      if (stop !== 'fight' || !fight) return null;
      const v = fight.view();
      return {
        hp: v.hp, phase: v.phase,
        spots: v.spots.map((s) => ({ x: battle.x + s.x * side, y: battle.y + s.y * side, ring: s.ring, trap: s.kind === 'decoy' })),
      };
    },
    show(tier) {
      if (open || !find(tier)?.fights) return;
      open = true;
      settled = false;
      backKey = '';
      screen.classList.remove('leaving');
      layer.append(screen);
      ui.lock('titan', true);
      engine.setPaused(true, 'titan');
      begin(tier);
      if (typeof ResizeObserver === 'function') {
        resizer = new ResizeObserver(fit);
        resizer.observe(screen);
        resizer.observe(cardHost);
      }
      last = lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
      screen.focus({ preventScroll: true });
    },
    hide,
    escape: hide,
  };
}
