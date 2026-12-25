/**
 * The Titan fight on screen: the card before it, the fight, and the two endings. The rules live in
 * fight.ts; this file shows them, times them and turns taps into picture coordinates.
 */
import './titan.css';
import { hammerLook } from '../dig/uiArt';
import { getTier } from '../data/catalog';
import { sprite, spriteUrl } from '../render/sprites';
import type { GeodeDebug, Reward, UiSound } from '../shared/types';
import { animate, button, el, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import { closeIcon, coinIcon } from '../ui/icons';
import { rewardTile } from '../ui/text';
import { rankPrize } from './data';
import { RANK_NAMES, titanText } from './model';
import { createPainter, drawBoulder, lookOf } from './uiFight';
import type { FightResult, TitanDef, TitanEntry, TitanFight, TitanRank } from './types';

export interface TitanScreen {
  readonly open: boolean;
  /** What a test needs to play a fight. */
  probe(): GeodeDebug['titanFight'];
  show(tier: number): void;
  hide(): void;
  escape(): void;
}

type Stop = 'intro' | 'fight' | 'ending' | 'result';
type Cue = 'titanIntro' | 'titanSpot' | 'titanPerfect' | 'titanGood' | 'titanGlance' | 'titanTrap' | 'titanPhase'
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
const SLOW_SECONDS = 0.25;
const PIPS = [1, 2, 3] as const;
const calm = reducedMotion;

export const rankPips = (rank: number): string =>
  `<span class="tt-pips" aria-label="${rank} of 3 ranks beaten">${PIPS.map((r) => `<i class="r${r}${rank >= r ? ' is-won' : ''}">${'I'.repeat(r)}</i>`).join('')}</span>`;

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
  arena.append(el('i', 'tt-shadow'), boulder, pics.idle, pics.cracks, pics.hurt, pics.broken);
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
  panel.append(head, life, el('div', 'tt-gap'), cardHost, counts);
  screen.append(back, beam, arena, painter.canvas, flash, panel, slam);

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
  let shakeLeft = 0;
  let roarLeft = 0;
  let laughLeft = 0;
  let hurtLeft = 0;
  let slowLeft = 0;
  let after: { left: number; run: () => void } | null = null;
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
    if (b.width) painter.aim(b.left - a.left + b.width / 2, b.top - a.top + b.height / 2);
    paintBack();
    if (!settled) Object.assign(pose, carded);
  }

  // ------------------------------------------------------------ the place behind
  let backKey = '';
  function paintBack(): void {
    if (!entry) return;
    const img = sprite(`place/${entry.tier}-back`);
    const key = `${entry.tier}|${w}|${h}|${!!img}`;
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
      g.fillStyle = 'rgba(14, 8, 22, 0.42)';
      g.fillRect(0, 0, bw, bh);
    } else {
      const t = getTier(entry.tier);
      const grad = g.createLinearGradient(0, 0, 0, bh);
      grad.addColorStop(0, t.shell);
      grad.addColorStop(1, '#160d18');
      g.fillStyle = grad;
      g.fillRect(0, 0, bw, bh);
    }
    const shade = g.createLinearGradient(0, 0, 0, bh);
    shade.addColorStop(0, 'rgba(12, 6, 18, 0.78)');
    shade.addColorStop(0.3, 'rgba(12, 6, 18, 0.08)');
    shade.addColorStop(0.66, 'rgba(12, 6, 18, 0.12)');
    shade.addColorStop(1, 'rgba(12, 6, 18, 0.88)');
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
      };
      img.onerror = key === 'idle' ? standIn : null;
      if (!url) {
        img.removeAttribute('src');
        if (key === 'idle') standIn();
        continue;
      }
      // a picture set to the address it already has does not always load again
      if (img.getAttribute('src') === url && img.complete && img.naturalWidth) img.classList.add('is-ready');
      else img.src = url;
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
  function slamWord(title: string, text = ''): void {
    slam.innerHTML = `<b>${title}</b>${text ? `<small>${text}</small>` : ''}`;
    slam.style.top = `${pose.y + side * pose.k * 0.5}px`;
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
    go('intro');
    fight = null;
    screen.style.setProperty('--hue', lookOf(tier).hue);
    screen.style.setProperty('--light', lookOf(tier).light);
    painter.setTitan(tier);
    painter.clear();
    breakOpen(false);
    wince(false);
    setClass(arena, 'is-cracked', false);
    load(found.def);
    setText(nameNode, found.def.name);
    setText(rankNode, RANK_NAMES[rank]);
    pipHost.innerHTML = rankPips(found.rank);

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
    roarLeft = 0.7;
    cue('titanIntro');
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
    hammer = (worn ? sprite(`skins/${worn}`) : null) ?? sprite(`hammer/${hammerLook(s)}`);
    painter.clear();
    breakOpen(false);
    wince(false);
    setClass(arena, 'is-cracked', false);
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
    painter.hit(spot.x, spot.y, hit.grade, hit.kind, hp - view.hp, hammer);
    showCounts();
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
    shakeLeft = 0.08;
    hurtLeft = hit.grade === 'GLANCE' ? 0.1 : 0.26;
    wince(true);
    if (view.done) finish(view.done);
  }
  /** The ring that a tap is about to meet, read before the fight takes it away. */
  let lastRing = 1;

  // ------------------------------------------------------------ the endings
  function finish(result: FightResult): void {
    go('ending');
    const r: FightResult = { ...result };
    if (r.won) {
      slowLeft = calm() ? 0 : SLOW_SECONDS;
      after = {
        left: slowLeft + 0.02,
        run: () => {
          cue('titanBreak');
          animate(flash, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 620, easing: 'ease-out' });
          // the bodies move apart, so the swap hides under the white
          after = {
            left: calm() ? 0 : 0.1,
            run: () => {
              breakOpen(true);
              wince(false);
              showPhase(2, true);
              const [x, y] = lookOf(entry!.tier).heart;
              painter.setHeart(true);
              painter.blast(x, y, 70, 1.5);
              shakeLeft = 0.35;
              after = { left: calm() ? 0.2 : 1.05, run: () => showWin(r) };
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

  function tally(r: FightResult): string {
    return `<p class="tt-tally"><span class="is-perfect"><b>${r.perfect}</b> Perfect</span><span class="is-good"><b>${r.good}</b> Good</span>${r.glance ? `<span><b>${r.glance}</b> Glance</span>` : ''}<span class="is-miss"><b>${r.miss}</b> Miss</span></p>`;
  }

  function showWin(r: FightResult): void {
    if (!entry) return;
    const before = entry.rank;
    const found = find(entry.tier)!;
    entry = found;
    const text = titanText(r);
    const next = found.fights !== null && found.fights > r.rank;
    const card = el('div', 'tt-card is-won', `<h2>${text.headline}</h2><p class="tt-line">${text.line}</p>${rankPips(before)}`, 'titan-result');
    const fresh = paid?.fresh ?? false;
    const tiles = fresh ? prizeTiles(found.tier, r.rank, paid!.rewards) : [];
    if (tiles.length) {
      const row = el('div', 'tt-prizes');
      row.append(...tiles);
      card.append(row);
    } else card.append(el('p', 'tt-best', `Score <b>${r.score}</b> Best <b>${found.best}</b>`));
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

    // the pip fills, then each prize flies out of the heart to its place
    const pip = card.querySelector<HTMLElement>(`.tt-pips .r${r.rank}`);
    timers.push(window.setTimeout(() => {
      pip?.classList.add('is-won');
      if (pip) pop(pip, 1.8, 520);
      pipHost.innerHTML = rankPips(found.rank);
    }, 260));
    const heart = lookOf(found.tier).heart;
    tiles.forEach((tile, i) => {
      const delay = calm() ? 0 : 520 + i * 380;
      const box = screen.getBoundingClientRect();
      const at = tile.getBoundingClientRect();
      const dx = box.left + carded.x + heart[0] * side * carded.k - (at.left + at.width / 2);
      const dy = box.top + carded.y + heart[1] * side * carded.k - (at.top + at.height / 2);
      const trophy = tile.classList.contains('is-trophy');
      animate(tile, trophy
        ? [{ transform: 'translate(0, -130px) scale(2.1)', opacity: 0 }, { transform: 'translate(0, -120px) scale(2.1)', opacity: 1, offset: 0.35 }, { transform: 'translate(0, 0) scale(1.12, 0.86)', opacity: 1, offset: 0.78 }, { transform: 'none', opacity: 1 }]
        : [{ transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 }, { transform: `translate(${dx * 0.55}px, ${dy * 0.8}px) scale(1.5)`, opacity: 1, offset: 0.45 }, { transform: 'scale(1.16)', opacity: 1, offset: 0.85 }, { transform: 'none', opacity: 1 }],
      { duration: trophy ? 620 : 520, delay, easing: 'cubic-bezier(.4,.1,.4,1)', fill: 'backwards' });
      timers.push(window.setTimeout(() => cue('titanPrize'), delay + 430));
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
      dt *= 0.25;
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
    const goal = stop === 'fight' || stop === 'ending' ? battle : carded;
    const pull = !settled || calm() ? 1 : 1 - Math.exp(-real * 9);
    settled = true;
    pose.x += (goal.x - pose.x) * pull;
    pose.y += (goal.y - pose.y) * pull;
    pose.k += (goal.k - pose.k) * pull;
    if (stop === 'fight' && Math.abs(pose.k - 1) < 0.004) Object.assign(pose, battle);
    let dx = 0;
    let dy = 0;
    let sx = 1;
    let sy = 1;
    if (!calm()) {
      if (shakeLeft > 0) {
        shakeLeft -= dt;
        dx = Math.sin(clock * 90) * 4;
        dy = Math.cos(clock * 70) * 2;
      }
      if (roarLeft > 0) {
        roarLeft -= dt;
        const k = Math.max(0, Math.sin((roarLeft / 0.8) * Math.PI)) * 0.06;
        sx += k;
        sy += k + Math.sin(clock * 60) * 0.006;
      }
      if (laughLeft > 0) {
        laughLeft -= dt;
        const k = Math.abs(Math.sin(clock * 15));
        dy -= k * side * 0.03;
        sy += (0.5 - k) * 0.04;
      }
      // breath: only outside a fight, where nothing has to line up with it
      if (stop !== 'fight') {
        const k = Math.sin(clock * 2.1) * 0.009;
        sy += k;
        sx -= k * 0.6;
      }
    }
    // it swells from its feet
    dx += (side * pose.k * (1 - sx)) / 2;
    dy += side * pose.k * (1 - sy);
    arena.style.transform = `translate(${pose.x + dx}px, ${pose.y + dy}px) scale(${pose.k * sx}, ${pose.k * sy})`;
    painter.place(pose.x + dx, pose.y + dy, side * pose.k);
    painter.draw(dt, stop === 'fight' && fight ? fight.view() : null, landed);
    if (lesson) painter.lesson(lesson, lessonW, lessonH, rank, clock);
  }

  // ------------------------------------------------------------ taps
  screen.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (ev.button > 0) return;
    if (frozen) return thaw();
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
    if ((ev.code !== 'Space' && ev.code !== 'Enter') || ev.repeat || stop !== 'fight' || !fight) return;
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
    if (e.type === 'titan-result' && open) paid = { rewards: e.rewards, fresh: e.newMedal };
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
