/**
 * The pass: a stamp card on the second tab of Goals. A shelf of prizes slides sideways and snaps; the one in the
 * middle is explained below it, and one button takes everything that is ready. Rules: model.ts. Styles: pass.css.
 */
import type { Reward } from '../shared/types';
import { TUTORIAL_DONE } from '../game/balance';
import { rewardLabel } from '../data/rewards';
import { skinById } from '../vault/catalog';
import { spriteUrl } from '../render/sprites';
import { goldRockIcon, spriteImg } from '../ui/art';
import { animate, burst, button, centreIn, el, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import type { SheetContext } from '../ui/drawers';
import {
  checkIcon, chestIcon, crystalsIcon, geodeIcon, goalsIcon, hammersIcon, lanternIcon, mapIcon, starIcon, streakIcon,
  trophyIcon,
} from '../ui/icons';
import { basePicture, type PrizeArt, prizePicture } from '../ui/journeyArt';
import { button as kitButton } from '../ui/kit';
import { RANK, urgent, type UrgentEntry } from '../ui/objective';
import { rewardTile } from '../ui/text';
import { isBig, PASS_LEVELS, PASS_MAX_LEVEL, passRewards, QUEST_XP, seasonName, XP } from './data';
import type { PassTileState, PassView } from './types';
import './pass.css';

/** A stamp of the pass: the rendered one, or a drawn one until there is a picture. */
export const stampIcon = (cls = ''): string => {
  const url = spriteUrl('icon/stamp');
  if (url) return `<svg class="ico ico-art ${cls}" viewBox="0 0 48 48" aria-hidden="true"><image href="${url}" width="48" height="48"/></svg>`;
  return `<svg class="ico ${cls}" viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(-7 24 24)">
<path d="M9 5.500a3 3 0 0 0 5 0h2.500a3 3 0 0 0 5 0h5a3 3 0 0 0 5 0H34a3 3 0 0 0 5 0h2.500V9a3 3 0 0 0 0 5v3a3 3 0 0 0 0 5v4a3 3 0 0 0 0 5v3a3 3 0 0 0 0 5v3.500H39a3 3 0 0 0-5 0h-2.500a3 3 0 0 0-5 0h-5a3 3 0 0 0-5 0H14a3 3 0 0 0-5 0H6.500V39a3 3 0 0 0 0-5v-3a3 3 0 0 0 0-5v-4a3 3 0 0 0 0-5v-3a3 3 0 0 0 0-5V5.500z" fill="#fff4dc" stroke="#2a130c" stroke-width="2" stroke-linejoin="round"/>
<rect x="11" y="10" width="26" height="28" rx="2.500" fill="#12857d"/><path d="M11 12.500A2.500 2.500 0 0 1 13.500 10h21a2.500 2.500 0 0 1 2.500 2.500V20c-8 1-17 4-26 9z" fill="#2cc4b0"/>
<path d="M11 34l8.500-11 6 7 4-4.500L37 34v1.500a2.500 2.500 0 0 1-2.500 2.500h-21a2.500 2.500 0 0 1-2.500-2.500z" fill="#0a4f52"/><path d="M19.500 23l3.300 3.900-3.600 1.600-3-1.100z" fill="#fff4dc"/>
<circle cx="29.500" cy="17.500" r="4" fill="#ffc53f" stroke="#a8620c" stroke-width="1.200"/></g></svg>`;
};

const picture = (name: string, otherwise: () => string) => (): string => {
  const url = spriteUrl(name);
  return url ? `<img class="ico" alt="" draggable="false" src="${url}">` : otherwise();
};

/** What each task of the day asks for, as a picture. */
export const TASK_ICON: Record<string, () => string> = {
  perfects: goalsIcon, jackpots: () => starIcon(), rares: picture('geode/1-rare', geodeIcon), chest: chestIcon, streak: streakIcon,
  frenzy: () => goldRockIcon(), megas: picture('geode/1-common', geodeIcon), recuts: crystalsIcon, spots: hammersIcon, epics: crystalsIcon,
  mole: picture('critter/mole-0', geodeIcon), titan: trophyIcon, boss: lanternIcon,
};

const WAYS: ReadonlyArray<{ icon: () => string; name: string; xp: string }> = [
  { icon: goalsIcon, name: 'A goal', xp: `+${XP.goal}` },
  { icon: () => stampIcon(), name: 'A task of today', xp: `+${QUEST_XP[0]} to ${QUEST_XP[2]}` },
  { icon: mapIcon, name: 'A new place', xp: `+${XP.place}` },
  { icon: trophyIcon, name: 'A Titan medal', xp: `+${XP.titan}` },
  { icon: lanternIcon, name: 'A Deep Dig boss', xp: `+${XP.boss}` },
];

/** What a prize is good for, in one line. */
function use(r: Reward): string {
  switch (r.kind) {
    case 'coins': return 'Buy upgrades and new places';
    case 'gems': return 'Buy hammers and forge them';
    case 'keys': return r.amount === 1 ? 'Opens a skin in the Vault' : 'Each opens a skin in the Vault';
    case 'chest': return 'Coins, gems and a surprise inside';
    case 'boost': return `Double coins for ${r.amount} rocks`;
    case 'fever': return 'Gold Fever starts at once';
    case 'skin': return 'A new look for your hammer';
    default: return rewardLabel(r);
  }
}
const nameOf = (r: Reward): string => (r.kind === 'boost' ? 'Double coins' : rewardLabel(r));

/** The picture of a prize, the same one that stands on the level road. */
const ART: Partial<Record<Reward['kind'], PrizeArt>> = {
  coins: 'coins', gems: 'gems', keys: 'key', boost: 'double', fever: 'fever', skin: 'skin', egg: 'egg', power: 'power', fortune: 'fortune', buddy: 'buddy',
};
function prize(r: Reward): HTMLElement {
  const skin = r.kind === 'skin' ? skinById(r.skin ?? '') : undefined;
  const art = r.kind === 'chest' ? (r.amount > 1 ? 'chests' : 'chest') : ART[r.kind] ?? 'gems';
  return prizePicture(art, 'ps-art', skin && `skins/stills_${skin.id}`);
}

/** Room a tile takes on the shelf, and before the first one; pass.css has the same numbers. */
const STEP = 104;
const LEAD = 16;
/** Tiles that exist at one time on a phone. */
const TILES = 7;
/** The shelf is at least this long, and goes on ten at a time for those who come further. */
const SHELF = PASS_LEVELS + 10;

interface Tile {
  node: HTMLButtonElement;
  level: number;
  key: string;
}

export interface PassPart {
  /** The tab itself, and what stands in the foot of the page under it. */
  node: HTMLElement;
  foot: HTMLElement;
  signature(): string;
  /** Bring everything up to date. */
  sync(): void;
  /** A new visit to the page begins. */
  opening(): void;
  /** The tab is on the screen and has a size. */
  shown(): void;
}

export function passPart(ctx: SheetContext, haul: (title: string, rewards: readonly Reward[], medal?: string) => void): PassPart {
  const { engine, sound } = ctx;
  const { pass } = engine;

  // ---------------------------------------------------------------- the parts, made once
  const node = el('div', 'ps-tab', '', 'pass');
  const head = el('div', 'ps-head', `<span class="ps-case"></span>
    <div class="ps-words"><h3></h3><p class="ps-level"></p><span class="ps-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></span><small></small></div>`);
  const pic = spriteImg('pass/case', 'ps-pic', mapIcon());
  // without the picture the drawn map stands there
  pic.addEventListener('error', () => pic.replaceWith(el('span', 'ps-pic', mapIcon())), { once: true });
  head.querySelector('.ps-case')!.appendChild(pic);
  const help = button('ps-help', '<span>?</span>', 'pass-help', () => note(true));
  help.setAttribute('aria-label', 'How stamps are earned');
  head.appendChild(help);
  const shelf = el('div', 'ps-shelf');
  const track = el('div', 'ps-track');
  const rail = el('ol', 'ps-rail');
  track.appendChild(rail);
  shelf.append(spriteImg('gift/shelf', 'ps-plank'), track);
  const chosen = el('div', 'ps-chosen', '<span class="ps-stand"></span><div><h4></h4><p></p></div>', 'pass-chosen');
  const chosenPic = el('span', 'ps-prize');
  chosen.querySelector('.ps-stand')!.append(basePicture('pedestal'), chosenPic);
  const main = el('div', 'ps-main');
  main.append(shelf);
  const side = el('div', 'ps-side');
  side.append(head, chosen);
  node.append(side, main);
  const foot = el('div', 'ps-foot');

  const title = head.querySelector('h3')!;
  const levelLine = head.querySelector('.ps-level')!;
  const barNode = head.querySelector('.ps-bar')!;
  const fill = barNode.querySelector('i')!;
  const count = head.querySelector('small')!;
  const chosenName = chosen.querySelector('h4')!;
  const chosenUse = chosen.querySelector('p')!;

  // ---------------------------------------------------------------- the shelf
  let view: PassView = pass.view();
  let claimed = new Set<number>();
  let length = 0;
  let middle = 0; // the level in the middle; 0 before the shelf was ever on the screen
  let going = 0; // the level a tap is on its way to
  let chosenKey = '';
  let footKey = '';
  const tiles: Tile[] = [];

  const stateOf = (level: number): PassTileState => (claimed.has(level) ? 'claimed' : level <= view.level ? 'ready' : 'ahead');
  const loot = (level: number): HTMLElement[] => passRewards(level).map((r) => {
    const box = el('span', '');
    box.append(prize(r), el('b', '', r.kind === 'boost' ? 'x2' : r.kind === 'gems' || r.amount > 1 ? String(r.amount) : ''));
    return box;
  });
  const say = (level: number): string => passRewards(level).map(rewardLabel).join(' and ');

  const write = (t: Tile, level: number): void => {
    const state = stateOf(level);
    const key = `${level}|${state}`;
    if (t.key === key) return;
    const reached = t.level === level && state === 'claimed' && t.key.endsWith('ready');
    t.key = key;
    if (t.level !== level) {
      t.level = level;
      const big = isBig(level) || (level > PASS_LEVELS && level % 5 === 0);
      const dish = el('span', 'ps-dish');
      const things = el('span', 'ps-loot');
      things.append(...loot(level));
      dish.append(basePicture(big ? 'pedestal' : 'tile'), things);
      t.node.replaceChildren(dish, el('span', 'ps-num', String(level)), el('span', 'ps-tick', checkIcon()));
      t.node.dataset.testid = `pass-level-${level}`;
      setClass(t.node, 'is-big', big);
      setClass(t.node, 'is-pair', passRewards(level).length > 1);
      rail.children[level - 1]?.appendChild(t.node);
    }
    for (const s of ['claimed', 'ready', 'ahead'] as const) setClass(t.node, `is-${s}`, s === state);
    t.node.setAttribute('aria-label', `Level ${level}: ${say(level)}. ${state === 'ready' ? 'Ready' : state === 'claimed' ? 'Collected' : 'Not reached yet'}`);
    if (reached) {
      animate(t.node.querySelector('.ps-tick')!, [{ transform: 'scale(1.9)', opacity: 0 }, { transform: 'scale(.9)', opacity: 1, offset: 0.7 }, { transform: 'none' }],
        { duration: 240, easing: 'ease-in' });
    }
  };

  /** Only the tiles around the middle exist; the others are empty places of the same width. */
  const place = (): void => {
    const c = Math.max(1, middle);
    const want = Math.max(TILES, Math.ceil((track.clientWidth || 0) / STEP) + 3);
    while (tiles.length < Math.min(want, length)) {
      const t: Tile = { node: button('ps-tile', '', undefined, () => go(t.level)), level: 0, key: '' };
      t.node.addEventListener('focus', () => t.node.matches(':focus-visible') && go(t.level));
      tiles.push(t);
    }
    const n = tiles.length;
    const from = Math.max(1, Math.min(length - n + 1, c - Math.floor(n / 2)));
    const free = tiles.filter((t) => t.level < from || t.level >= from + n);
    for (let l = from; l < from + n; l++) {
      const t = tiles.find((x) => x.level === l) ?? free.pop();
      if (t) write(t, l);
      if (t) setClass(t.node, 'is-middle', l === c);
    }
  };

  const showChosen = (): void => {
    const level = Math.max(1, middle);
    const key = `${level}|${engine.state().selectedTier}`;
    if (key === chosenKey) return;
    const fresh = chosenKey !== '';
    chosenKey = key;
    const list = passRewards(level);
    const lead = list[0]!;
    chosenPic.replaceChildren(prize(lead));
    // a skin turns a little
    setClass(chosen, 'is-skin', lead.kind === 'skin');
    setText(chosenName, list.map((r, i) => (i ? rewardLabel(r) : nameOf(r))).join(' and '));
    setText(chosenUse, use(lead));
    if (fresh) pop(chosenPic, 1.08, 220);
  };

  /** Where the shelf stands when a level is in the middle. The first ones cannot get there: the shelf begins at its edge. */
  const spot = (level: number): number => Math.max(0, LEAD + (level - 0.5) * STEP - track.clientWidth / 2);
  const look = (): void => {
    const width = track.clientWidth;
    if (!width) return;
    const x = Math.max(0, track.scrollLeft);
    let at = Math.max(1, Math.min(length, Math.round((x + width / 2 - LEAD) / STEP + 0.5)));
    // at the edge several stand at the same spot: the one that was tapped stays, else the one the stamps go to
    if (x < spot(at) / 2 || spot(at) === 0) {
      const next = wanted();
      at = [going, middle, next].find((l) => l > 0 && spot(l) === 0) ?? 1;
    }
    if (going && at === going) going = 0;
    if (at === middle) return;
    middle = at;
    place();
    if (going) return;
    sound.ui('tabTick');
    showChosen();
  };
  track.addEventListener('scroll', look, { passive: true });
  // a finger on the shelf ends the way a tap had begun
  track.addEventListener('pointerdown', () => (going = 0), { passive: true });

  const go = (level: number, at: 'smooth' | 'instant' = reducedMotion() ? 'instant' : 'smooth'): void => {
    if (level === middle && at === 'smooth') {
      const t = tiles.find((x) => x.level === level);
      if (t) pop(t.node, 1.04, 240);
      return;
    }
    const to = spot(level);
    // a shelf that does not have to move sends no word of it
    const still = Math.abs(track.scrollLeft - to) < 1;
    going = at === 'smooth' && !still ? level : 0;
    if (at === 'instant') middle = level;
    else sound.ui('tabTick');
    track.scrollTo({ left: to, behavior: at });
    const was = middle;
    middle = level;
    showChosen();
    if (!still) middle = was;
    place();
  };

  // ---------------------------------------------------------------- the card behind the "?"
  const note = (asked: boolean): void => {
    ctx.page.el.querySelector('.ps-note')?.remove();
    const v = pass.view();
    const paid = v.paid.length > 0 && !asked;
    const box = el('div', 'ps-note', '', 'pass-note');
    const card = el('div', 'ps-card', paid
      ? `<h3>Last season is over</h3><p>What you had earned was paid out.</p><div class="ps-paid">${v.paid.map((r) => {
        const t = rewardTile(r, engine.state().selectedTier);
        return `<span>${t.icon}<b>${t.short}</b></span>`;
      }).join('')}</div>`
      : `<h3>How to earn stamps</h3><ul>${WAYS.map((w) => `<li>${w.icon()}<span>${w.name}</span><b>${w.xp}</b></li>`).join('')}</ul>
        <p>${v.open ? `Ends in ${v.daysLeft} ${v.daysLeft === 1 ? 'day' : 'days'}. What you have earned is paid out then.` : `The pass opens at level ${v.openAt}.`}</p>`);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', card.querySelector('h3')!.textContent!);
    const done = (): void => {
      if (paid) pass.seenPaid();
      const out = animate(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
      if (out) out.onfinish = () => box.remove();
      else box.remove();
      ctx.refresh();
    };
    const ok = kitButton({ kind: 'quiet', label: 'Got it', testid: paid ? 'pass-paid-ok' : 'pass-note-ok', onClick: done });
    card.appendChild(ok);
    box.appendChild(card);
    box.addEventListener('click', (ev) => ev.target === box && done());
    ctx.page.el.appendChild(box);
    animate(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    animate(card, [{ transform: 'translateY(24px)' }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.3,1.3,.5,1)' });
  };

  // ---------------------------------------------------------------- collecting
  const collect = (): void => {
    const levels = Array.from({ length: view.level }, (_, i) => i + 1).filter((l) => !claimed.has(l));
    const got = pass.claimAll();
    if (!got) return;
    sound.ui('passClaim');
    const from = centreIn(ctx.root, shelf);
    burst(ctx.fx, from.x, from.y, ['#FFC53F', '#FFF0B4', '#2CC4B0'], levels.length > 1 ? 34 : 22, 120);
    haul(levels.length > 1 ? `${levels.length} prizes` : `Level ${levels[0]} prize`, got);
    ctx.refresh();
    // on to the one the stamps are going to
    if (view.level + 1 <= length) window.setTimeout(() => node.isConnected && !node.hidden && go(view.level + 1), 900);
  };

  const syncFoot = (): void => {
    const waiting = pass.waiting();
    const key = waiting ? `take ${waiting}` : view.open ? `${view.per - view.into}` : 'closed';
    if (key === footKey) return;
    footKey = key;
    if (waiting) {
      foot.replaceChildren(kitButton({ kind: 'claim', label: waiting > 1 ? `Collect all, ${waiting}` : 'Collect', testid: 'pass-claim-all', onClick: collect }));
    } else {
      const left = view.per - view.into;
      foot.innerHTML = `<p>${view.open ? `${stampIcon()}<span>${left} ${left === 1 ? 'stamp' : 'stamps'} to the next prize</span>` : `<span>Opens at level ${view.openAt}</span>`}</p>`;
    }
  };

  const sync = (): void => {
    view = pass.view();
    claimed = new Set(engine.state().pass.claimed);
    setText(title, seasonName(view.season));
    setText(levelLine, `Level ${view.level}`);
    const share = view.into / view.per;
    fill.style.transform = `translateX(${(share * 100 - 100).toFixed(2)}%)`;
    barNode.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    setText(count, `${view.into} of ${view.per} stamps`);
    if (length) place();
    showChosen();
    syncFoot();
  };

  const wanted = (): number => {
    for (let l = 1; l <= view.level; l++) if (!claimed.has(l)) return l;
    return Math.min(length, view.level + 1);
  };

  return {
    node,
    foot,
    signature() {
      const s = engine.state().pass;
      return `${s.xp}|${s.claimed.length}|${s.season}|${s.daily.map((q) => `${q.id}${q.progress}${q.claimed}`).join()}`;
    },
    sync,
    opening() {
      // as long as it will be for the whole visit
      const need = Math.min(PASS_MAX_LEVEL, Math.max(SHELF, Math.ceil((pass.view().level + 5) / 10) * 10));
      if (need !== length) {
        length = need;
        for (const t of tiles) [t.level, t.key] = [0, ''];
        rail.replaceChildren(...Array.from({ length: need }, () => el('li')));
      }
      middle = 0;
      sync();
      middle = 0;
      ctx.page.el.querySelector('.ps-note')?.remove();
    },
    shown() {
      if (!length || !track.clientWidth) return;
      if (!middle) {
        const to = wanted();
        go(to, 'instant');
        middle = to;
        place();
        if (pass.view().paid.length) note(false);
      } else track.scrollLeft = spot(middle);
    },
  };
}

/** A prize waiting on the pass joins the goal bar, after goals and level rewards. */
export function installPass(ui: UiContext, openPass: () => void): void {
  const { engine } = ui;
  urgent((): UrgentEntry | null => {
    if (engine.state().tutorial < TUTORIAL_DONE) return null;
    const waiting = engine.pass.waiting();
    if (!waiting) return null;
    return {
      id: 'pass', rank: RANK.level + 5, icon: () => stampIcon(), label: 'Pass',
      text: waiting === 1 ? 'A prize is waiting' : `${waiting} prizes are waiting`, act: 'Open', go: openPass,
    };
  });
}
