/**
 * The expedition pass on the Goals screen: the track of level prizes, today's three quests, and the word
 * on the goal bar when a prize waits. Rules: model.ts. Styles: pass.css.
 */
import type { Reward } from '../shared/types';
import { TUTORIAL_DONE } from '../game/balance';
import { spriteUrl } from '../render/sprites';
import { animate, burst, button, centreIn, el, floatLabel, flyIcons, pop, type UiContext } from '../ui/dom';
import type { SheetContext } from '../ui/drawers';
import {
  checkIcon, chestIcon, crystalsIcon, flameIcon, gemIcon, geodeIcon, goalsIcon, hammersIcon, lanternIcon, mapIcon, starIcon,
  streakIcon, trophyIcon,
} from '../ui/icons';
import { bar, divider, medal } from '../ui/kit';
import { RANK, urgent, type UrgentEntry } from '../ui/objective';
import { rewardTile } from '../ui/text';
import { PASS_LEVELS, passRewards, XP, XP_PER_LEVEL } from './data';
import { mergePrizes } from './model';
import type { PassLevel, PassQuest, PassView } from './types';
import './pass.css';

/** The pass's own sign, an explorer's compass, so its xp is never taken for the artisan's. */
export const compassIcon = (cls = ''): string => `<svg class="ico ${cls}" viewBox="0 0 48 48" aria-hidden="true">
<defs><linearGradient id="ps-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#ffc53a"/><stop offset="1" stop-color="#b0640c"/></linearGradient>
<radialGradient id="ps-face" cx=".4" cy=".3" r=".85"><stop offset="0" stop-color="#7ff5e2"/><stop offset=".55" stop-color="#1a9c94"/><stop offset="1" stop-color="#07444c"/></radialGradient></defs>
<circle cx="24" cy="24" r="22" fill="url(#ps-rim)" stroke="#2e160b" stroke-width="2"/>
<circle cx="24" cy="24" r="16.5" fill="url(#ps-face)" stroke="#6d3c0c" stroke-width="1.6"/>
<path d="M24 9.5v4M24 34.5v4M9.5 24h4M34.5 24h4" stroke="#fff4dc" stroke-width="2" stroke-linecap="round"/>
<g transform="rotate(38 24 24)"><path d="M24 9.5 29 24h-5z" fill="#ff7a52"/><path d="M24 9.5 19 24h5z" fill="#e2332b"/><path d="M24 38.500 29 24h-5z" fill="#d9c9a8"/><path d="M24 38.500 19 24h5z" fill="#fffaea"/></g>
<circle cx="24" cy="24" r="3" fill="#ffd45a" stroke="#6d3c0c" stroke-width="1.2"/>
<path d="M12 19a13.500 13.500 0 0 1 17-8c-6 0-12 3-17 8z" fill="#fff" opacity=".55"/></svg>`;

const moleIcon = (): string => {
  const url = spriteUrl('critter/mole-0');
  return url ? `<img class="ico" alt="" src="${url}">` : geodeIcon();
};

const QUEST_ICON: Record<string, () => string> = {
  perfects: goalsIcon, jackpots: () => starIcon(), rares: crystalsIcon, chest: chestIcon, streak: streakIcon, frenzy: flameIcon,
  megas: geodeIcon, recuts: crystalsIcon, spots: hammersIcon, epics: crystalsIcon, mole: moleIcon, titan: trophyIcon, boss: lanternIcon,
};

const WAYS: ReadonlyArray<{ icon: () => string; name: string; xp: number }> = [
  { icon: goalsIcon, name: 'Goal', xp: XP.goal },
  { icon: lanternIcon, name: 'Dig boss', xp: XP.boss },
  { icon: mapIcon, name: 'New place', xp: XP.place },
  { icon: trophyIcon, name: 'Titan rank', xp: XP.titan },
];

const COLORS = ['#FFD23F', '#FFF4DC', '#B79CFF', '#7CF29C'];

export interface PassPart {
  signature(): string;
  panel(): HTMLElement;
  today(): HTMLElement | null;
  /** Once the panel is in the page: bring the level in hand to the middle. */
  settle(): void;
}

export function passPart(ctx: SheetContext, cheer: (title: string, rewards: Reward[]) => void): PassPart {
  const { engine, sound } = ctx;
  const { pass } = engine;
  let track: HTMLElement | null = null;
  let at = -1; // where the track was left
  let shownXp = -1; // what the bar said last

  const tileOf = (level: number): HTMLElement | null => track?.querySelector<HTMLElement>(`[data-level="${level}"] .ps-tile`) ?? null;

  /** The tile turns over in place and its prize leaves for the wallet. */
  const celebrate = (levels: number[], from: { x: number; y: number }, got: Reward[], title: string): void => {
    sound.ui('passClaim');
    burst(ctx.fx, from.x, from.y, COLORS, levels.length > 1 ? 40 : 26, levels.length > 1 ? 150 : 96);
    const wallet = ctx.root.querySelector('.sheet .wallet');
    if (wallet && got.some((r) => r.kind === 'gems')) flyIcons(ctx.fx, from, centreIn(ctx.root, wallet), gemIcon(), 7);
    if (title) cheer(title, got);
    else floatLabel(ctx.fx, from.x, from.y - 34, got.map((r) => rewardTile(r, engine.state().selectedTier).label).join(', '), 'pass');
    ctx.refresh();
    for (const level of levels) {
      const tile = tileOf(level);
      if (tile) {
        animate(tile, [
          { transform: 'rotateY(180deg) scale(1.16)' }, { transform: 'rotateY(0deg) scale(1.08)', offset: 0.7 }, { transform: 'none' },
        ], { duration: 460, easing: 'cubic-bezier(.3,1.3,.5,1)' });
      }
    }
    ctx.find('pass-crest')?.animate?.([{ scale: 1 }, { scale: 1.16 }, { scale: 1 }], { duration: 360 });
  };

  const claim = (step: PassLevel, node: Element): void => {
    const from = centreIn(ctx.root, node);
    const got = pass.claim(step.level);
    if (got) celebrate([step.level], from, got, step.big ? `Level ${step.level} prize!` : '');
  };

  const claimAll = (node: Element): void => {
    const levels = pass.view().levels.filter((l) => l.state === 'ready').map((l) => l.level);
    const from = centreIn(ctx.root, node);
    const got = pass.claimAll();
    if (got) celebrate(levels, from, got, 'All prizes claimed!');
  };

  const loot = (rewards: readonly Reward[]): string => rewards.map((r) => {
    const t = rewardTile(r, engine.state().selectedTier);
    return `<span class="ps-prize">${t.icon}<b>${t.short}</b></span>`;
  }).join('');

  const say = (rewards: readonly Reward[]): string => rewards.map((r) => rewardTile(r, engine.state().selectedTier).label).join(' and ');

  /** How much of a tile's stretch of rail is gold: the rail runs from the middle of one tile to the next. */
  const railAt = (level: number, v: PassView): number => {
    const p = v.into / v.per;
    if (level < v.level) return 1;
    if (level === v.level) return 0.5 + Math.min(0.5, p);
    if (level === v.level + 1) return v.level === 0 ? p / 2 : Math.max(0, p - 0.5);
    return 0;
  };

  const stepNode = (step: PassLevel, v: PassView): HTMLElement => {
    const next = step.level === v.level + 1;
    const li = el('li', `ps-step is-${step.state}${step.big ? ' is-big' : ''}${next ? ' is-next' : ''}`);
    li.dataset.level = String(step.level);
    const tile = button(
      'ps-tile',
      `${step.big ? '<i class="ps-rays"></i>' : ''}<span class="ps-loot">${loot(step.rewards)}</span>${
        step.state === 'ready' ? '<em class="ps-go">Claim</em>' : step.state === 'claimed' ? `<span class="ps-got">${checkIcon()}</span>` : ''}`,
      `pass-level-${step.level}`,
      () => {
        if (step.state === 'ready') return claim(step, tile);
        pop(tile, 1.06, 300);
        sound.ui('tap');
        const c = centreIn(ctx.root, tile);
        floatLabel(ctx.fx, c.x, c.y - 30, step.state === 'claimed' ? 'Claimed' : say(step.rewards), 'pass');
      },
    );
    tile.setAttribute('aria-label', `Level ${step.level}: ${say(step.rewards)}. ${
      step.state === 'ready' ? 'Claim' : step.state === 'claimed' ? 'Claimed' : 'Not reached yet'}`);
    const rail = el('span', 'ps-rail', '<i></i>');
    rail.style.setProperty('--f', railAt(step.level, v).toFixed(3));
    li.append(tile, rail, el('span', 'ps-node', String(step.level)));
    return li;
  };

  /** Past the last tile the levels go on: a key with every fifth, gems with the others. */
  const extraNode = (v: PassView): HTMLElement => {
    const ready = v.extra > 0;
    const { claimed } = engine.state().pass;
    const owed: number[] = [];
    for (let l = PASS_LEVELS + 1; l <= v.level; l++) if (!claimed.includes(l)) owed.push(l);
    const prizes = ready ? mergePrizes(owed.flatMap((l) => passRewards(l))) : passRewards(Math.max(PASS_LEVELS, v.level) + 1);
    const li = el('li', `ps-step is-more is-${ready ? 'ready' : 'ahead'}`);
    const tile = button(
      'ps-tile',
      `<span class="ps-loot">${loot(prizes)}</span>${ready ? '<em class="ps-go">Claim</em>' : `<small>every ${XP_PER_LEVEL} xp</small>`}`,
      'pass-level-more',
      () => {
        if (!ready) return void pop(tile, 1.06, 300);
        const from = centreIn(ctx.root, tile);
        const got = mergePrizes(owed.flatMap((l) => pass.claim(l) ?? []));
        if (got.length) celebrate([], from, got, '');
      },
    );
    const rail = el('span', 'ps-rail', '<i></i>');
    rail.style.setProperty('--f', v.level > PASS_LEVELS ? '1' : railAt(PASS_LEVELS + 1, v).toFixed(3));
    li.append(tile, rail, el('span', 'ps-node', `${PASS_LEVELS + 1}+`));
    return li;
  };

  const closed = (v: PassView): HTMLElement => {
    const level = engine.levelRoad().level;
    const box = el('section', 'ps-panel is-closed', '', 'pass');
    box.append(
      el('span', 'ps-crest', compassIcon()),
      el('div', 'ps-words', `<h3>Expedition pass</h3><small>Free prizes. Opens at level ${v.openAt}</small>`),
      el('b', 'ps-lvl', `${Math.min(level, v.openAt)}/${v.openAt}`),
    );
    box.querySelector('.ps-words')!.appendChild(bar(level / v.openAt, { tone: 'gold' }).node);
    return box;
  };

  const paidCard = (v: PassView): HTMLElement => {
    const box = el('div', 'ps-paid', `<div><h4>Last season is over</h4><p>What you had not claimed yet is yours:</p><span class="ps-paid-list">${loot(v.paid)}</span></div>`);
    box.appendChild(button('btn btn-gold btn-sm ps-ok', 'OK', 'pass-paid-ok', () => {
      pass.seenPaid();
      ctx.refresh(true);
    }));
    return box;
  };

  const questRow = (q: PassQuest): HTMLElement => {
    const li = el('li', `ps-quest${q.done ? ' is-done' : ''}`, '', `pass-quest-${q.id}`);
    const words = el('div', 'ps-qbody', `<h3>${q.title}</h3>`);
    if (q.done) words.appendChild(el('p', '', 'Done for today'));
    else {
      const line = el('div', 'ps-qline');
      line.append(bar(q.progress / q.target, { tone: 'xp' }).node, el('b', '', `${q.progress} / ${q.target}`));
      words.appendChild(line);
    }
    li.append(
      medal((QUEST_ICON[q.id] ?? geodeIcon)(), 'md', q.done ? 'is-lit' : ''),
      words,
      el('span', 'ps-xp', q.done ? checkIcon() : `${compassIcon()}<b>+${q.xp}</b>`),
    );
    return li;
  };

  return {
    signature() {
      const s = engine.state().pass;
      return `${s.xp}|${s.claimed.length}|${s.season}|${s.daily.map((q) => `${q.id}${q.progress}`).join()}`;
    },
    panel() {
      const v = pass.view();
      track = null;
      if (!v.open) return closed(v);
      const box = el('section', 'ps-panel', '', 'pass');
      if (v.paid.length) box.appendChild(paidCard(v));

      const head = el('div', 'ps-head');
      const words = el('div', 'ps-words', '<h3>Expedition pass</h3>');
      const meter = el('div', 'ps-meter', `<i></i><em>${v.into} / ${v.per} xp</em>`);
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-valuenow', String(v.into));
      const fill = meter.querySelector('i')!;
      const full = `scaleX(${(v.into / v.per).toFixed(3)})`;
      fill.style.transform = full;
      if (shownXp >= 0 && v.xp > shownXp) {
        const old = Math.floor(shownXp / v.per) === v.level ? (shownXp % v.per) / v.per : 0;
        animate(fill, [{ transform: `scaleX(${old})` }, { transform: full }], { duration: 600, easing: 'ease-out' });
      }
      shownXp = v.xp;
      words.appendChild(meter);
      head.append(
        el('span', 'ps-crest', `${compassIcon()}<b>${v.level}</b>`, 'pass-crest'),
        words,
        el('span', 'ps-days', `<b>${v.daysLeft}</b><small>${v.daysLeft === 1 ? 'day' : 'days'} left</small>`),
      );

      const list = el('ol', 'ps-list');
      for (const step of v.levels) list.appendChild(stepNode(step, v));
      list.appendChild(extraNode(v));
      track = el('div', 'ps-track');
      track.appendChild(list);
      track.addEventListener('scroll', () => (at = track?.scrollLeft ?? at), { passive: true });
      const frame = el('div', 'ps-frame');
      frame.appendChild(track);
      box.append(head, frame);

      const waiting = pass.waiting();
      if (waiting > 1) {
        const all = button('btn btn-gold can-buy ps-all', `Claim all ${waiting}`, 'pass-claim-all', () => claimAll(all));
        box.appendChild(all);
      } else {
        box.appendChild(el('div', 'ps-ways', WAYS.map((w) => `<span>${w.icon()}<b>+${w.xp}</b><small>${w.name}</small></span>`).join('')));
      }
      return box;
    },
    today() {
      const v = pass.view();
      if (!v.open || !v.quests.length) return null;
      const box = el('section', 'ps-today');
      const left = v.quests.filter((q) => !q.done).length;
      box.appendChild(divider(left ? 'Today' : 'Today: all done'));
      const list = el('ol', 'ps-quests kit-stagger');
      for (const q of v.quests) list.appendChild(questRow(q));
      box.appendChild(list);
      return box;
    },
    settle() {
      if (!track) return;
      if (at < 0) {
        const goal = track.querySelector<HTMLElement>('.is-ready') ?? track.querySelector<HTMLElement>('.is-next') ?? track.querySelector<HTMLElement>('.is-more');
        at = goal ? Math.max(0, goal.offsetLeft - (track.clientWidth - goal.offsetWidth) / 2) : 0;
      }
      track.scrollLeft = at;
    },
  };
}

/** A prize waiting on the pass joins the goal bar, after goals and level rewards. */
export function installPass(ui: UiContext, openGoals: () => void): void {
  const { engine } = ui;
  urgent((): UrgentEntry | null => {
    if (engine.state().tutorial < TUTORIAL_DONE) return null;
    const waiting = engine.pass.waiting();
    if (!waiting) return null;
    return {
      id: 'pass', rank: RANK.level + 5, icon: () => compassIcon(), label: 'Expedition pass',
      text: waiting === 1 ? 'A free prize is waiting' : `${waiting} free prizes waiting`, act: 'Open', go: openGoals,
    };
  });
}
