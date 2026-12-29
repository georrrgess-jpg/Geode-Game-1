/** The reward sequences: opening geode chests, the seven parcels of the daily gift and claimed level rewards. */
import { chestRewards, dailyRewards, rewardLabel } from '../data/rewards';
import { rewardCoins } from '../game/balance';
import { keep, release } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Reward } from '../shared/types';
import { KEY_REWARD } from '../vault/types';
import { onBoard } from '../game/firstGoals';
import { goldRockIcon, spriteImg } from './art';
import { animate, burst, button as press, centreIn, el, flyIcons, pop, reducedMotion, slam, type UiContext } from './dom';
import { rewardFrame, type RewardFrame } from './frame';
import { boostIcon, coinIcon, crossIcon, gemIcon, keyIcon, trophyIcon } from './icons';
import { button, meter, stateLine } from './kit';
import { grandeur, worthOf } from './prizeStage';
import {
  chestActor, chestGrade, gradeOf, landPrizes, leapOut, type Landing, parcelActor, parcelPicture, prizeObject, prizeWords, rewardStage, SNAP_MS, type RewardStage,
} from './rewardScene';
import { mergeRewards, opensNow, rankAt, rankSprite } from './sheetRoad';
import './rewards.css';

export interface RewardModals {
  readonly active: boolean;
  /** True while a sequence is still holding back the coin and gem counters. */
  readonly holding: boolean;
  /** Opens a waiting chest; with none waiting, shows the one that is filling. */
  chest(): void;
  daily(): void;
  /** Show rewards that were just granted (a level reward). */
  granted(title: string, rewards: Reward[]): void;
  close(): void;
}

export interface WalletTargets {
  coins(): Element;
  gems(): Element;
}

/** A tap that hurries must not also collect: the button takes taps from anywhere only after this. */
const ANYWHERE_MS = 420;
/** What is left of a sequence plays out in this long once the player taps. */
const HURRY_MS = 260;

/** The chest, in ms: it stands, then a padlock goes at every tap or by itself, then a held breath, then the lid. */
const FIRST_LOCK = 400;
/** With several chests waiting there is a choice to make first. */
const FIRST_LOCK_SEVERAL = 1500;
const LOCK_EVERY = 400;
const HOLD_BREATH = 780;
/** A prize on its way into its counter. */
const TAKE_MS = 480;
/** The parcel swells before its lid goes. */
const GIFT_STRAIN = 460;
const PRIZES_AFTER = 200;
/** "Open all": one chest after another at twice the pace, and never longer than this together. */
const RUN_EACH = 1500;
const RUN_MOST = 5200;
/** The number comes down on the rank badge. */
const STRUCK_AT = 420;
/** How long the day's prizes lie on the table before they go into the purse by themselves. */
const GIFT_LIES = 1100;

interface Purse {
  coins: number;
  gems: number;
  keys: number;
}

/** One moment of a sequence that is still to come. */
interface Beat {
  at: number;
  id: number;
  fn: () => void;
}

interface Wallet {
  node: HTMLElement;
  /** Send what was won from the table into the counters. */
  /** Returns when the last of it is in (ms). */
  take(tiles: HTMLElement[], rewards: Reward[]): number;
}

// (the modals carry a purse of their own, so the HUD's counters are no longer flown to)
/** What a day brings, in a few words: "2x coins for 30 rocks", "chest and 40 gems". */
export const dayWords = (day: number, tier: number): string =>
  dailyRewards(day, tier).sort((a, b) => Number(b.kind === 'chest') - Number(a.kind === 'chest'))
    .map((r) => dayWord(r, tier)).join(' and ');
const dayWord = (r: Reward, tier: number): string =>
  r.kind === 'boost' ? `2x coins for ${r.amount} rocks` : r.kind === 'chest' ? 'geode chest' : r.kind === 'coins' ? `${formatNum(rewardCoins(r.amount, tier))} coins` : rewardLabel(r);

export function createRewardModals(layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext, _targets: WalletTargets): RewardModals {
  const { engine, sound } = ui;
  let node: HTMLElement | null = null;
  let frame: RewardFrame | null = null;
  let stops: Array<() => void> = [];
  let beats: Beat[] = [];
  let holding = false;

  const arm = (beat: Beat, ms: number): void => {
    beat.at = performance.now() + ms;
    beat.id = window.setTimeout(() => {
      beats = beats.filter((b) => b !== beat);
      beat.fn();
    }, ms);
  };
  const later = (ms: number, fn: () => void): void => {
    const beat: Beat = { at: 0, id: 0, fn };
    beats.push(beat);
    arm(beat, ms);
  };
  const clearTimers = (): void => {
    beats.forEach((b) => window.clearTimeout(b.id));
    beats = [];
  };
  /** Nobody waits for a show: everything still to come plays, in order, in a quarter of a second. */
  const hurry = (): void => {
    const now = performance.now();
    const last = beats.reduce((m, b) => Math.max(m, b.at - now), 0);
    if (last <= HURRY_MS) return;
    for (const b of beats) {
      window.clearTimeout(b.id);
      arm(b, Math.max(0, b.at - now) * (HURRY_MS / last));
    }
  };

  const close = (): void => {
    if (!node) return;
    const leaving = frame;
    const old = stops;
    node = frame = null;
    stops = [];
    holding = false;
    clearTimers();
    void leaving?.close().then(() => old.forEach((f) => f()));
    ui.lock('reward', false);
  };

  /** The frame of a sequence, with the purse on top; the stage takes the picture row. */
  const shell = (cls: string, testid: string, title: string, purse: HTMLElement, kind: 'chest' | 'gift' | 'honour'): { f: RewardFrame; stage: RewardStage } => {
    close();
    const stage = rewardStage(kind);
    const f = rewardFrame({ title, picture: stage.el, cls: `rw-modal ${cls}`, testid });
    f.head.prepend(purse);
    node = f.el;
    frame = f;
    layer.appendChild(f.el);
    f.el.prepend(spriteImg('chest/stage_room', 'rw-room'));
    // only the chests that may be shown are unpacked: a grade weighs 7 MB
    const art = ['chest/stage', 'chest/prize', ...(kind === 'gift' ? ['gift/'] : []),
      ...(kind === 'chest' ? ['chest/lock', 'chest/keylight', 'chest/hoard', 'chest/light',
        ...(engine.chest().key ? ['chest/gold'] : ['chest/walnut', 'chest/silver']), ...(engine.chest().ready > 1 ? ['chest/walnut', 'chest/silver'] : [])] : [])];
    for (const group of art) void keep(group);
    stops.push(() => art.forEach((group) => release(group)));
    later(260, () => f.el.classList.add('is-covering'));
    ui.lock('reward', true);
    return { f, stage };
  };

  /** Count a figure up to `to`; `end` is what it reads when it gets there. */
  const roll = (node: HTMLElement, from: number, to: number, ms: number, end = formatNum(to), sign = ''): void => {
    if (reducedMotion() || Math.abs(to - from) < 1) {
      node.textContent = end;
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (): void => {
      const k = Math.min(1, (performance.now() - start) / ms);
      node.textContent = k < 1 ? sign + formatNum(Math.floor(from + (to - from) * (1 - Math.pow(1 - k, 3)))) : end;
      if (k < 1) frame = requestAnimationFrame(step);
    };
    step();
    stops.push(() => cancelAnimationFrame(frame));
  };

  const purseNow = (): Purse => {
    const s = engine.state();
    return { coins: s.coins, gems: s.gems, keys: s.vault.keys };
  };

  /** The modal covers the HUD, so it carries its own purse for the prizes to fly into. */
  const wallet = (before: Purse, withKeys: boolean): Wallet => {
    const box = el('div', 'rw-wallet');
    const chip = (icon: string, value: number): { node: HTMLElement; figure: HTMLElement; icon: string } => {
      const node = el('span', 'rw-chip');
      const figure = el('b', '', formatNum(value));
      node.append(el('i', '', icon), figure);
      box.appendChild(node);
      return { node, figure, icon };
    };
    const coins = chip(coinIcon(), before.coins);
    const gems = chip(gemIcon(), before.gems);
    const keys = withKeys ? chip(keyIcon(), before.keys) : null;
    let shown = before;
    const take = (tiles: HTMLElement[], rewards: Reward[]): number => {
      const calm = reducedMotion();
      const now = purseNow();
      // one after another, so that each is seen to arrive; many of them close up
      const step = calm ? 0 : Math.min(170, 600 / Math.max(1, rewards.length));
      const lastOf = { coins: 0, gems: 0, keys: 0 };
      const home = box.getBoundingClientRect().height ? box : tiles[0] ?? box;
      rewards.forEach((r, i) => {
        const tile = tiles[i];
        if (!tile) return;
        const wait = i * step;
        const from = centreIn(ui.root, tile);
        const kind = r.kind === 'coins' || r.kind === 'gems' || r.kind === 'keys' ? r.kind : null;
        const to = kind === 'coins' ? coins : kind === 'gems' ? gems : kind === 'keys' ? keys : null;
        if (kind) lastOf[kind] = wait;
        if (to) later(wait + 90, () => flyIcons(fxLayer, from, centreIn(ui.root, to.node), to.icon, kind === 'keys' ? 2 : 10));
        // the object itself follows, over the top and into the counter
        const at = centreIn(ui.root, to ? to.node : home);
        const dx = at.x - from.x;
        const dy = at.y - from.y;
        animate(tile, [
          { transform: 'none', opacity: 1, easing: 'ease-out' },
          { transform: `translate(${dx * -0.06}px, -16px) scale(1.14)`, opacity: 1, offset: 0.26, easing: 'cubic-bezier(.5,0,.8,.7)' },
          { transform: `translate(${dx * 0.42}px, ${dy * 0.62}px) scale(0.72)`, opacity: 1, offset: 0.7, easing: 'linear' },
          { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 },
        ], { duration: TAKE_MS, delay: wait, fill: 'forwards' });
      });
      let heard = false;
      for (const [c, from, to, wait] of [
        [coins, shown.coins, now.coins, lastOf.coins], [gems, shown.gems, now.gems, lastOf.gems], [keys, shown.keys, now.keys, lastOf.keys],
      ] as const) {
        if (!c || to === from) continue;
        heard = true;
        later(calm ? 0 : wait + TAKE_MS - 40, () => {
          sound.ui('reward');
          roll(c.figure, from, to, 400);
          pop(c.node, 1.2, 340);
        });
      }
      if (!heard) later(calm ? 0 : TAKE_MS, () => sound.ui('reward'));
      shown = now;
      return calm ? 0 : Math.max(0, rewards.length - 1) * step + TAKE_MS + 330;
    };
    return { node: box, take };
  };

  /** The figure of a prize runs up from nothing as it lands, or from what lay there before. */
  const countUp = (tile: HTMLElement, r: Reward, tier: number, had = 0): void => {
    const figure = tile.querySelector<HTMLElement>('b')!;
    const [end, word] = prizeWords(r, tier);
    tile.querySelector('small')!.textContent = word;
    const to = r.kind === 'coins' ? rewardCoins(r.amount, tier) : r.kind === 'gems' ? r.amount : 0;
    if (to > 2) roll(figure, had || to * 0.1, to, 250, end);
    else figure.textContent = end;
  };

  const HOT = ['#FFF4DC', '#FFD23F'];
  const spray = (at: { x: number; y: number }, hue: string, worth: number): void =>
    burst(fxLayer, at.x, at.y, [hue, ...HOT], 8 + worth * 6, 50 + worth * 16);
  const landed = (rewards: Reward[], tier: number) => (tile: HTMLElement, i: number): void => {
    const r = rewards[i]!;
    spray(centreIn(ui.root, tile.querySelector('.rs-obj')!), tile.style.getPropertyValue('--hue'), worthOf(r));
    countUp(tile, r, tier);
    sound.ui('reward');
  };

  /** The Collect button, once every prize is down. Then a tap anywhere counts as pressing it. */
  const collectButton = (
    n: HTMLElement, actions: HTMLElement, id: string, tiles: HTMLElement[], rewards: Reward[], bank: Wallet,
    more?: { label: string; go: () => void },
  ): void => {
    let done = false;
    const take = (then: () => void): void => {
      if (done) return;
      done = true;
      n.removeEventListener('click', anywhere);
      actions.querySelectorAll('button').forEach((b) => (b.disabled = true));
      sound.ui('claim');
      later(bank.take(tiles, rewards), then);
    };
    const ok = button({ kind: 'claim', label: 'Collect', testid: id, onClick: () => take(close) });
    // its room was kept from the start, so nothing moves when it comes
    actions.replaceChildren(ok);
    if (more) {
      actions.prepend(button({ kind: 'quiet', label: more.label, testid: 'chest-more', onClick: (ev) => {
        ev.stopPropagation();
        take(more.go);
      } }));
    }
    animate(actions, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'scale(1.03)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 240 });
    ok.focus({ preventScroll: true });
    const since = performance.now();
    const anywhere = (): void => {
      if (performance.now() - since > ANYWHERE_MS) ok.click();
    };
    n.addEventListener('click', anywhere);
  };

  const closeButton = (id: string): HTMLButtonElement => {
    const x = press('rw-close close-btn', `<span>${crossIcon()}</span>`, id, close);
    x.setAttribute('aria-label', 'Close');
    return x;
  };

  /** Everything one chest gives, the key it held among it. */
  const openOne = (): Reward[] | null => {
    const keys = engine.state().vault.keys;
    const got = engine.openChest();
    if (!got) return null;
    const more = engine.state().vault.keys - keys;
    return more > 0 ? [...got, { kind: 'keys', amount: more }] : got;
  };

  const chest = (): void => {
    const waiting = engine.chest().ready;
    if (waiting <= 0) filling();
    else openChests(waiting);
  };

  /** Nothing to open yet: how far the chest is, what can be in it, and whether this one holds a key. */
  const filling = (): void => {
    const info = engine.chest();
    const tier = engine.state().selectedTier;
    const { f, stage } = shell('chest-modal is-filling', 'chest-modal', 'Geode chest', el('span'), 'chest');
    const box = chestActor({ grade: chestGrade(info.key), key: info.key });
    stage.show.append(box.el);
    // the odds are read off the rule itself
    const tenths = { boost: 0, gems: 0, fever: 0 };
    for (let i = 0; i < 10; i++) {
      const { kind } = chestRewards(tier, [0, 0, (i + 0.5) / 10])[2]!;
      if (kind in tenths) tenths[kind as keyof typeof tenths]++;
    }
    const odds = el('ul', 'rw-odds');
    for (const [icon, word, n] of [[boostIcon(), '2x coins', tenths.boost], [gemIcon(), 'More gems', tenths.gems], [goldRockIcon(), 'Gold Fever', tenths.fever]] as const) {
      odds.append(el('li', '', `<i>${icon}</i><span>${word}</span><b>${n * 10}%</b>`));
    }
    const left = info.need - info.charge;
    f.foot.prepend(
      meter(info.charge, info.need, 'rocks').el,
      el('p', 'rf-line rw-key', `<i>${keyIcon()}</i><span>${info.key ? 'This one holds a key!' : '1 chest in 4 holds a key'}</span>`),
      el('p', 'rf-line rw-always', 'Always coins and gems, and one of these:'), odds,
    );
    f.actions.append(button({ kind: 'quiet', label: 'Back', testid: 'chest-back', onClick: close }));
    f.el.append(closeButton('chest-close'));
    f.fit();
    f.picture.setAttribute('aria-label', `${left} more ${left === 1 ? 'rock' : 'rocks'}`);
    f.el.addEventListener('click', (ev) => {
      if ((ev.target as Element).closest('button')) return;
      sound.ui('chestShake');
      box.rattle();
    });
    sound.ui('open');
  };

  const openChests = (waiting: number): void => {
    const tier = engine.state().selectedTier;
    const bank = wallet(purseNow(), engine.state().chestKeys > 0);
    const { f, stage } = shell('chest-modal', 'chest-modal', 'Geode chest', bank.node, 'chest');
    const n = f.el;
    const { actions } = f;
    const { key } = engine.chest();
    let box = chestActor({ grade: chestGrade(key), key });
    stage.show.append(box.el);
    box.drop();
    later(170, () => sound.ui('chestShake'));
    let going = false;

    /** The chests whose lids are to go, one after another, and all their prizes on one table. */
    const run = (count: number, sofar: Reward[][] = []): void => {
      going = true;
      holding = true;
      clearTimers();
      n.classList.add('is-covering');
      while (sofar.length < count) {
        const got = openOne();
        if (!got) break;
        sofar.push(got);
      }
      if (!sofar.length) {
        close();
        return;
      }
      actions.replaceChildren(el('p', 'rw-hint'));
      const all = mergeRewards(sofar.flat());
      const several = sofar.length > 1;
      const pace = several ? Math.min(RUN_EACH, RUN_MOST / sofar.length) : 0;
      let land: Landing | null = null;
      if (several) land = landPrizes(all, stage.prizes, { tier, hold: true });
      const have = all.map(() => 0);
      sofar.forEach((got, k) => {
        const from = k * pace;
        if (k) {
          later(from, () => {
            const old = box.el;
            const gone = animate(old, [{ transform: 'none', opacity: 1 }, { transform: 'translate(-60%, 6%) scale(0.8)', opacity: 0 }], { duration: 150, fill: 'forwards' });
            if (gone) gone.onfinish = () => old.remove();
            else old.remove();
            box = chestActor({ grade: gradeOf(got), key: got.some((r) => r.kind === 'keys') });
            stage.show.append(box.el);
            box.drop(170);
            title.textContent = `Chest ${k + 1} of ${sofar.length}`;
          });
        }
        const lid = from + (several ? pace * 0.42 : 0);
        if (several) for (let i = 0; i < 3; i++) later(from + pace * (0.2 + i * 0.06), () => void (box.breakLock(300) && sound.ui('padlock')));
        // (a chest that is broken open by itself has turned already)
        later(Math.max(0, lid - 260), () => box.turn(gradeOf(got)));
        later(lid, () => {
          if (!k) n.classList.add('is-open');
          sound.ui('chestOpen');
          box.open(several ? 130 : 200);
          const grade = gradeOf(got);
          stage.light(grade);
          stage.toss(grade);
          stage.makeRoom();
          const at = centreIn(ui.root, stage.show);
          burst(fxLayer, at.x, at.y - 90, ['#FFD23F', '#FFF4DC', '#2FE6C8'], several ? 12 : 26, grade === 'gold' ? 190 : 150);
        });
        if (!land) return;
        const { tiles } = land;
        mergeRewards(got).forEach((r, j) => {
          const i = all.findIndex((x) => x.kind === r.kind);
          const tile = tiles[i];
          if (!tile) return;
          later(lid + 110 + j * 70, () => {
            const had = have[i]!;
            have[i] = had + r.amount;
            if (!had) leapOut(tile);
            else pop(tile.querySelector('.rs-obj')!, 1.2, 260);
            later(had ? 0 : reducedMotion() ? 0 : 340, () => {
              tile.classList.add('is-landed');
              countUp(tile, { ...r, amount: have[i]! }, tier, r.kind === 'coins' ? rewardCoins(had, tier) : had);
              sound.ui('reward');
            });
          });
        });
      });
      let done = sofar.length * pace + 260;
      if (!several) {
        land = landPrizes(all, stage.prizes, { tier, later, start: PRIZES_AFTER, onLand: landed(all, tier) });
        done = land.done;
      }
      later(done, () => {
        // hurried or not, what lies there now is the whole of it
        land!.tiles.forEach((t, i) => {
          t.classList.remove('is-waiting');
          t.classList.add('is-landed');
          if (!several) return;
          const [figure, word] = prizeWords(all[i]!, tier);
          t.querySelector('b')!.textContent = figure;
          t.querySelector('small')!.textContent = word;
        });
        title.textContent = several ? `${sofar.length} chests` : 'Geode chest';
        const left = engine.chest().ready;
        collectButton(n, actions, 'chest-claim', land!.tiles, all, bank, left ? {
          label: left > 1 ? `Open all, ${left}` : 'Next chest',
          go: () => (left > 1 ? again(left) : openChests(1)),
        } : undefined);
      });
      window.setTimeout(() => n.addEventListener('click', hurry), 0);
    };
    /** The rest of them, on a cleared table. */
    const again = (left: number): void => {
      openChests(left);
      startAll?.();
    };
    const title = f.head.querySelector<HTMLElement>('.rf-title')!;

    let locks = 3;
    let first: Reward[] | null = null;
    const spring = (): void => {
      if (going || locks <= 0) return;
      clearTimers();
      later(0, () => n.classList.add('is-covering'));
      locks--;
      box.breakLock();
      stage.warm();
      sound.ui('padlock');
      if (locks) {
        later(LOCK_EVERY, spring);
        return;
      }
      // the last one: what is inside is settled here, and the metal of the chest says so
      holding = true;
      first = openOne();
      if (!first) {
        close();
        return;
      }
      later(120, () => box.turn(gradeOf(first!)));
      // (its new metal is on by then: the lid that hops is the one that goes)
      later(330, () => {
        box.strain(HOLD_BREATH - 200);
        sound.ui('chestShake');
      });
      later(HOLD_BREATH + 120, () => run(1, [first!]));
    };
    const tapped = (): void => {
      if (going) return;
      if (locks) spring();
      else if (first) hurry();
    };
    startAll = () => {
      if (going) return;
      n.removeEventListener('click', tapped);
      run(waiting, first ? [first] : []);
    };
    const hint = el('p', 'rw-hint', 'Tap to break the locks');
    if (waiting > 1) {
      actions.append(button({ kind: 'claim', label: `Open all, ${waiting}`, testid: 'chest-all', onClick: (ev) => {
        ev.stopPropagation();
        startAll?.();
      } }));
    } else actions.append(hint);
    n.addEventListener('click', tapped);
    later(waiting > 1 ? FIRST_LOCK_SEVERAL : FIRST_LOCK, spring);
  };
  /** Opens everything on the chest screen that is up now. */
  let startAll: (() => void) | null = null;

  const granted = (title: string, got: Reward[]): void => {
    holding = true;
    const rewards = mergeRewards(got);
    const tier = engine.state().selectedTier;
    // one level: its number is struck on the badge, and what it opens is dealt as cards
    const level = Number(/^Level (\d+)/.exec(title)?.[1] ?? 0) || null;
    const opens = level ? opensNow(engine, level) : [];
    // the rewards are already in the purse: show it as it was before them
    const now = purseNow();
    const sum = (kind: Reward['kind']): number => rewards.reduce((s, r) => s + (r.kind === kind ? (kind === 'coins' ? rewardCoins(r.amount, tier) : r.amount) : 0), 0);
    const before = { coins: Math.max(0, now.coins - sum('coins')), gems: Math.max(0, now.gems - sum('gems')), keys: Math.max(0, now.keys - sum('keys')) };
    const bank = wallet(before, sum('keys') > 0);
    const { f, stage } = shell('granted-modal', 'reveal', title, bank.node, 'honour');
    const n = f.el;
    const { actions } = f;
    const cards = opens.map((u) => el('span', 'rw-unlock', `<i>${u.icon}</i><b>${u.text}</b>`));
    // what does not lie in the hand: an egg is in the nest, and a thing that is still being made comes by itself
    const eggs = got.filter((r) => r.kind === 'egg').length;
    const notes = [
      ...(eggs ? [eggs > 1 ? `${eggs} eggs are in your nest` : 'An egg is in your nest'] : []),
      ...(sum('keys') && !onBoard(engine.state(), 'vault') ? ['Keys open the Vault. It comes later.'] : []),
      ...got.flatMap((r) => (r.follows ? [`${r.follows} follows later, free`] : [])),
    ];
    if (cards.length) {
      const row = el('div', 'rw-unlocks');
      row.append(el('small', '', 'Now open'), ...cards);
      f.foot.insertBefore(row, actions);
    }
    if (notes.length) f.foot.insertBefore(el('p', 'rw-notes', notes.join('<br>')), actions);
    actions.appendChild(el('p', 'rw-hint'));
    f.fit();
    const badge = el('div', 'rs-badge');
    badge.append(level === null ? el('span', 'rs-badge-art', trophyIcon()) : spriteImg(rankSprite(level), 'rs-badge-art', trophyIcon()));
    badge.style.setProperty('--hue', rankAt(level ?? engine.state().artisanLevel).hue);
    const number = el('b', 'rs-level', level === null ? '' : String(level));
    if (level !== null) badge.append(number);
    stage.show.append(badge);
    animate(badge, [
      { transform: 'translateY(-60%)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'scale(1.06, 0.92)', opacity: 1, offset: 0.65 },
      { transform: 'translateY(-4px)', offset: 0.85 }, { transform: 'none' },
    ], { duration: 340 });
    sound.ui('chestShake');
    const grand = grandeur(rewards);
    later(STRUCK_AT, () => {
      n.classList.add('is-struck');
      sound.ui('chestOpen');
      stage.light();
      if (level !== null) slam(number);
      const at = centreIn(ui.root, stage.show);
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#2FE6C8'], 18 + grand * 8, 110 + grand * 20);
    });
    const land = landPrizes(rewards, stage.prizes, { tier, later, start: STRUCK_AT + 200, onLand: landed(rewards, tier) });
    cards.forEach((c, i) => later(land.done - 160 + i * 110, () => {
      c.classList.add('is-in');
      sound.ui('tick');
    }));
    n.addEventListener('click', hurry);
    later(land.done + cards.length * 110, () => collectButton(n, actions, 'reveal-continue', land.tiles, rewards, bank));
  };

  const daily = (): void => {
    const info = engine.daily();
    const tier = engine.state().selectedTier;
    const next = (info.day % 7) + 1;
    const bank = wallet(purseNow(), true);
    const { f, stage } = shell('daily-modal', 'daily-modal', info.claimable ? 'Daily gift' : 'Tomorrow', bank.node, 'gift');
    const n = f.el;
    if (info.claimable) f.head.append(el('p', 'rw-which', `Day ${info.day} of 7`));

    // on the table: today's parcel, or tomorrow's once today's is empty
    const parcel = parcelActor(info.claimable ? info.day : next);
    const tap = press('rs-tap', '', 'daily-claim', () => (info.claimable ? claim() : wait()));
    tap.setAttribute('aria-label', info.claimable ? `Open the gift of day ${info.day}` : `Opens tomorrow: ${dayWords(next, tier)}`);
    if (!info.claimable) tap.dataset.testid = 'daily-tomorrow';
    tap.append(parcel.el);
    stage.show.append(tap);
    parcel.drop();

    // the shelf: the past ones open and empty, today's large, the rest still shut
    const week = el('ol', 'rw-week');
    week.append(spriteImg('gift/shelf', 'rw-plank'));
    for (let day = 1; day <= 7; day++) {
      const got = day < info.day || (day === info.day && !info.claimable);
      const today = day === info.day;
      const li = el('li', `rw-day${got ? ' is-got' : ''}${today ? ' is-today' : ''}${day === 7 ? ' is-grand' : ''}`);
      li.append(parcelPicture(day, got ? 'open' : 'closed'), el('b', '', String(day)));
      li.setAttribute('aria-label', `Day ${day}: ${dayWords(day, tier)}${got ? ', collected' : ''}`);
      week.appendChild(li);
    }
    // today first, with pictures of what is in it; then one line of what comes
    const today = el('p', 'rw-today', '<b>Today:</b>');
    for (const [kind, words] of [
      ...dailyRewards(info.day, tier).map((r) => [r.kind, dayWord(r, tier)] as const),
      ...(KEY_REWARD.daily > 0 ? [['keys', KEY_REWARD.daily > 1 ? `${KEY_REWARD.daily} keys` : 'a key'] as const] : []),
    ]) {
      const one = el('span', '', `<em>${words}</em>`);
      one.prepend(prizeObject(kind));
      today.append(one);
    }
    const coming = el('p', 'rw-soon');
    const say = (day: number, when: string): void => {
      const words = dayWords(day, tier);
      const line = el('span', '', `${when}: <b></b>`);
      line.querySelector('b')!.textContent = words;
      coming.append(line);
    };
    say(next, info.claimable ? 'Tomorrow' : `Day ${next}`);
    if (!info.claimable && next !== 7 && info.day !== 7) say(7, 'Day 7');
    const never = el('p', 'rf-line rw-sub', 'Missing a day never resets it.');

    const open = button({ kind: 'claim', label: "Open today's gift", testid: 'daily-open', onClick: () => claim() });
    f.actions.append(info.claimable ? open : Object.assign(stateLine(`Day ${info.day} collected`), { className: 'kit-state rw-done' }));
    f.foot.prepend(week, ...(info.claimable ? [today, coming] : [coming, never]));
    n.append(closeButton('daily-close'));
    f.fit();

    const wait = (): void => {
      sound.ui('tap');
      parcel.rattle();
    };
    let taken = false;
    const claim = (): void => {
      if (taken) return;
      taken = true;
      holding = true;
      const keys = engine.state().vault.keys;
      const got = engine.claimDaily();
      if (!got) {
        holding = false;
        close();
        return;
      }
      const more = engine.state().vault.keys - keys;
      const rewards: Reward[] = more > 0 ? [...got, { kind: 'keys', amount: more }] : got;
      tap.disabled = true;
      f.actions.replaceChildren(el('p', 'rw-hint'));
      sound.ui('parcel');
      stage.warm();
      const strain = reducedMotion() ? 0 : GIFT_STRAIN;
      if (strain) {
        parcel.strain(strain);
        sound.ui('chestShake');
      }
      later(strain, () => void parcel.open());
      const snapped = strain && strain + SNAP_MS;
      later(snapped, () => {
        n.classList.add('is-burst');
        // the seventh day is the grand one
        const grade = info.day === 7 ? 'gold' : 'silver';
        stage.light(grade);
        stage.toss(grade);
        stage.makeRoom();
        const at = centreIn(ui.root, stage.show);
        burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#2FE6C8'], 24, 110);
        const li = week.querySelector<HTMLElement>('.is-today');
        li?.classList.add('is-got');
        li?.firstElementChild?.replaceWith(parcelPicture(info.day, 'open'));
      });
      const land = landPrizes(rewards, stage.prizes, { tier, later, start: snapped + 160, onLand: landed(rewards, tier) });
      later(land.done + GIFT_LIES, () => {
        sound.ui('claim');
        later(bank.take(land.tiles, rewards), close);
      });
      window.setTimeout(() => n.addEventListener('click', hurry), 0);
    };
    sound.ui('open');
  };

  return {
    chest,
    daily,
    granted,
    close,
    get active() {
      return node !== null;
    },
    get holding() {
      return holding;
    },
  };
}
