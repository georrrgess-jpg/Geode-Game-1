/**
 * Settings: sound, help, save, all on one screen. Three lines lead to pages of their own (how to play, your record,
 * your save); the arrow in the header leads back. Nothing here scrolls on a phone held upright.
 */
import { CRYSTALS, getCrystal, MAX_TIER } from '../data/catalog';
import { ARTISAN_MAX } from '../game/balance';
import { hapticsSupported } from '../audio/haptics';
import { savingToAccount } from '../save/cloud';
import { saveToText, textToSave } from '../save/transfer';
import { formatNum } from '../shared/theme';
import type { SaveState } from '../shared/types';
import { button as press, el, setText } from './dom';
import type { SheetFactory } from './drawers';
import { spriteImg } from './art';
import {
  coinIcon, flameIcon, gearIcon, gemIcon, hapticIcon, keyIcon, noteIcon, noteOffIcon, soundOffIcon, soundOnIcon, toIcon,
} from './icons';
import { button, meter } from './kit';
import './settings.css';

type View = 'main' | 'how' | 'record' | 'save';
type Volume = 'musicVol' | 'sfxVol';

const TITLES: Record<View, string> = { main: 'Settings', how: 'How to play', record: 'Your record', save: 'Your save' };
/** How long "Start over" has to be held. */
const HOLD_MS = 1500;

/** Whether the game is still here tomorrow: with storage blocked it lives only as long as the page. */
const keeps = (): boolean => {
  try {
    return window.localStorage !== null;
  } catch {
    return false;
  }
};

/** An iPhone or an iPad; the latter calls itself a Mac, but a Mac has no touch screen. */
const hasSilentSwitch = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const settingsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let view: View = 'main';
  let step = 0;
  let erasing = false;
  /** What a tap on the icon brings back. */
  const loud: Record<Volume, number> = { musicVol: engine.state().musicVol || 0.8, sfxVol: engine.state().sfxVol || 1 };

  const go = (to: View): void => {
    view = to;
    step = 0;
    erasing = false;
    sound.ui('pageTurn');
    ctx.refresh(true);
    ctx.page.body.scrollTop = 0;
  };

  // ---------------------------------------------------------------- two sliders and a switch
  /** What is heard now, whichever way it was turned off (the title screen mutes everything at once). */
  const level = (key: Volume): number => {
    const s = engine.state();
    return s.muted || (key === 'musicVol' && !s.music) ? 0 : s[key];
  };

  const setLevel = (key: Volume, v: number): void => {
    const s = engine.state();
    if (v > 0) {
      loud[key] = v;
      if (s.muted) {
        // only the one that was asked for wakes up
        if (key === 'musicVol') engine.setVolume('sfxVol', 0);
        else engine.setOption('music', false);
        engine.setOption('muted', false);
      }
      if (key === 'musicVol' && !engine.state().music) engine.setOption('music', true);
    } else if (key === 'musicVol') engine.setOption('music', false);
    if (v > 0 || key === 'sfxVol') engine.setVolume(key, v);
  };

  const slider = (key: Volume, label: string, on: () => string, off: () => string): HTMLElement => {
    const music = key === 'musicVol';
    const row = el('div', 'se-row');
    const icon = press('se-icon', '', music ? 'music-toggle' : 'sfx-toggle', () => {
      setLevel(key, level(key) > 0 ? 0 : loud[key]);
      sound.ui('tap');
      // waking one may have settled the other
      for (const line of row.parentElement!.children) line.dispatchEvent(new CustomEvent('levels'));
    });
    icon.setAttribute('role', 'switch');
    icon.setAttribute('aria-label', label);
    const input = el('input', 'se-range', '', music ? 'music-volume' : 'sfx-volume');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.setAttribute('aria-label', `${label} volume`);
    const show = (v: number): void => {
      input.style.setProperty('--v', String(v / 100));
      const heard = v > 0;
      if (icon.getAttribute('aria-checked') === String(heard)) return;
      icon.innerHTML = heard ? on() : off();
      icon.setAttribute('aria-checked', String(heard));
      row.classList.toggle('is-off', !heard);
    };
    const now = Math.round(level(key) * 100);
    input.value = String(now);
    show(now);
    let notch = Math.round(now / 10);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      setLevel(key, v / 100);
      show(v);
      const at = Math.round(v / 10);
      if (at !== notch) sound.ui('tick');
      notch = at;
    });
    row.addEventListener('levels', () => {
      const v = Math.round(level(key) * 100);
      input.value = String(v);
      show(v);
    });
    row.append(icon, el('span', 'se-label', label), input);
    // The switch on its side silences the game and no page can see that: the sliders would look full and lie.
    if (!music && hasSilentSwitch()) row.append(el('small', 'se-hush', 'No sound? Check the silent switch.', 'silent-hint'));
    return row;
  };

  const vibration = (): HTMLElement => {
    const on = engine.state().haptics;
    const row = press('se-row', `<i class="se-icon">${hapticIcon()}</i><span class="se-label">Vibration</span><i class="se-switch"><b></b></i>`, 'haptics-toggle', () => {
      engine.setOption('haptics', !engine.state().haptics);
      sound.ui('tap');
      ctx.refresh();
    });
    row.classList.toggle('is-off', !on);
    row.setAttribute('role', 'switch');
    row.setAttribute('aria-checked', String(on));
    return row;
  };

  const link = (to: View): HTMLElement =>
    press('se-row', `<i class="se-icon"></i><span class="se-label">${TITLES[to]}</span>${toIcon('se-to')}`, `settings-${to}`, () => go(to));

  const main = (root: HTMLElement): void => {
    const list = el('div', 'se-list');
    list.append(
      slider('musicVol', 'Music', noteIcon, noteOffIcon),
      slider('sfxVol', 'Effects', soundOnIcon, soundOffIcon),
    );
    if (hapticsSupported()) list.appendChild(vibration());
    for (const [to, picture] of [['how', 'icon/help'], ['record', 'icon/trophy'], ['save', 'chest/closed']] as const) {
      const row = link(to);
      row.querySelector('.se-icon')!.appendChild(spriteImg(picture, 'se-pic'));
      list.appendChild(row);
    }
    root.append(list, el('p', 'se-where', savingToAccount()
      ? 'Your progress is saved to your account.'
      : keeps() ? 'Your progress is saved in this browser.'
        : 'This browser keeps nothing. Copy your save before you leave.', 'save-status'));
  };

  // ---------------------------------------------------------------- how to play: six cards
  const CARDS: Array<[title: string, text: string, picture: () => HTMLElement]> = [
    ['Strike', 'Tap Crack when the marker is in the green. The gold line is a Jackpot.', () => {
      const node = el('div', 'se-aim', '<i class="se-aim-bar"><b></b><u></u></i><i class="se-aim-mark"><b></b></i>');
      node.prepend(spriteImg('icon/crack', 'se-shot'));
      return node;
    }],
    ['Streaks', 'Perfect hits in a row pay more and more coins.', () => el('div', 'se-three', `${flameIcon()}<b>x2</b>`)],
    ['Three purses', 'Coins buy upgrades and places, gems buy hammers, keys open skins.', () => el('div', 'se-three', coinIcon() + gemIcon() + keyIcon())],
    ['Crystals', 'Find all six crystals of a place for more coins, for good.', () => spriteImg('crystal/hero/oasis-heart', 'se-shot')],
    ['Buddies', 'They chip at the waiting rock. Only your hit opens it.', () => spriteImg('icon/buddy', 'se-shot')],
    ['Journey', 'Save coins, travel to the next place, reach the Great Geode.', () => spriteImg('map/3', 'se-shot')],
  ];

  const how = (root: HTMLElement): void => {
    const [title, text, picture] = CARDS[step]!;
    const card = el('div', 'se-card', '', `help-${step}`);
    const top = el('div', 'se-card-top');
    top.appendChild(picture());
    card.append(top, el('h3', '', title), el('p', '', text));
    const dots = el('div', 'se-dots', CARDS.map((_, i) => `<i${i === step ? ' class="is-on"' : ''}></i>`).join(''));
    dots.setAttribute('aria-label', `Card ${step + 1} of ${CARDS.length}`);
    const last = step === CARDS.length - 1;
    const turn = (d: number): void => {
      step += d;
      sound.ui('pageTurn');
      ctx.refresh(true);
    };
    const acts = el('div', 'se-acts');
    const back = button({ kind: 'later', label: 'Back', testid: 'help-back', onClick: () => turn(-1) });
    back.disabled = step === 0;
    acts.append(back, button({ kind: 'go', label: last ? 'Got it' : 'Next', testid: 'help-next', onClick: () => (last ? go('main') : turn(1)) }));
    root.append(card, dots, acts, button({
      kind: 'quiet', label: 'Play the first lesson again', testid: 'replay-tutorial',
      onClick: () => {
        sound.ui('tap');
        ctx.close();
        engine.setTutorial(0);
      },
    }));
  };

  // ---------------------------------------------------------------- your record: ten lines
  const record = (root: HTMLElement): void => {
    const s = engine.state();
    const found = CRYSTALS.filter((c) => (s.discovered[c.id] ?? 0) > 0).length;
    const [heavy, grams] = Object.entries(s.records.bestSize).reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
    const stars = s.masteryStars ?? 0;
    const lines: Array<[string, string]> = [
      stars > 0 ? ['Master level', String(ARTISAN_MAX + stars)] : ['Level', String(s.artisanLevel)],
      ['Rocks cracked', formatNum(s.totalCracks)],
      ['Best streak', formatNum(s.records.bestStreak)],
      ['Heaviest crystal', grams ? `${getCrystal(heavy).name}, ${formatNum(grams)} g` : 'None yet'],
      ['Crystals', `${found} of ${CRYSTALS.length}`],
      ['Places', `${s.unlockedTier} of ${MAX_TIER}`],
      ['Best Gold Fever', formatNum(s.records.bestFever)],
      ['Coins earned', formatNum(s.lifetimeCoins)],
      ['Coin bonus', `x${engine.coinMultiplier().toFixed(2)}`],
      ['Star Shards', formatNum(s.totalShards)],
    ];
    root.appendChild(el('dl', 'se-ledger', lines.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')));
  };

  // ---------------------------------------------------------------- your save
  const save = (root: HTMLElement): void => {
    const box = el('div', 'se-box');
    const say = el('p', 'se-say', '');
    say.setAttribute('role', 'status');
    const area = el('textarea', 'se-text', '', 'save-text');
    area.placeholder = 'Paste a save here to load it';
    area.setAttribute('aria-label', 'Save as text');
    area.spellcheck = false;
    // the game below listens to the space bar and to taps
    for (const type of ['keydown', 'keyup', 'pointerdown'] as const) area.addEventListener(type, (ev) => ev.stopPropagation());

    const copy = button({
      kind: 'later', label: 'Copy as text', testid: 'save-copy',
      onClick: () => {
        const text = saveToText(engine.state());
        area.value = text;
        const byHand = (): void => {
          area.focus({ preventScroll: true });
          area.select();
          setText(say, document.execCommand('copy') ? 'Copied. Keep it somewhere safe.' : 'Select the text and copy it.');
        };
        sound.ui('tap');
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).then(() => setText(say, 'Copied. Keep it somewhere safe.'), byHand);
        } else byHand();
      },
    });
    const load = button({
      kind: 'later', label: 'Load from text', testid: 'save-load',
      onClick: () => {
        const next = textToSave(area.value);
        if (!next) {
          setText(say, area.value.trim() ? 'That is not a whole save. Copy it again.' : 'Paste a save in the field first.');
          ctx.denied(area);
          return;
        }
        ask(next);
      },
    });
    const pair = el('div', 'se-acts');
    pair.append(copy, load);

    /** Loading replaces what is here, so it says what is coming before it does. */
    const ask = (next: SaveState): void => {
      sound.ui('tap');
      setText(say, `Level ${next.artisanLevel}, ${formatNum(next.totalCracks)} rocks. It takes the place of the game you have here.`);
      pair.replaceChildren(
        button({ kind: 'later', label: 'Keep mine', testid: 'save-keep', onClick: () => go('save') }),
        button({ kind: 'go', label: 'Load it', testid: 'save-yes', onClick: () => take(next) }),
      );
    };
    /** The game goes on from the other save at once. */
    const take = (next: SaveState): void => {
      engine.loadSave(next);
      ctx.close();
    };
    box.append(area, pair, say);

    if (erasing) {
      const s = engine.state();
      const found = Object.values(s.discovered).filter((n) => n > 0).length;
      const danger = el('div', 'se-danger',
        `<p><b>This erases your game:</b> level ${s.artisanLevel}, ${formatNum(s.totalCracks)} rocks, ${found} crystals and all skins. It cannot be undone.</p>`);
      const far = meter(0, 1);
      far.el.querySelector('small')!.textContent = 'Hold for a moment';
      const fill = far.el.querySelector('i')!;
      let timer = 0;
      const stop = (): void => {
        window.clearTimeout(timer);
        timer = 0;
        fill.style.transitionDuration = '';
        fill.style.transform = 'translateX(-100%)';
      };
      const start = (): void => {
        if (timer) return;
        sound.ui('denied');
        fill.style.transitionDuration = `${HOLD_MS}ms`;
        fill.style.transform = 'translateX(0)';
        timer = window.setTimeout(() => {
          engine.resetSave();
          ctx.close();
        }, HOLD_MS);
      };
      const hold = button({ kind: 'later', label: 'Hold to erase', testid: 'reset-hold' });
      hold.classList.add('se-erase');
      hold.addEventListener('pointerdown', start);
      for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'] as const) hold.addEventListener(type, stop);
      hold.addEventListener('contextmenu', (ev) => ev.preventDefault());
      hold.addEventListener('keydown', (ev) => {
        if (ev.key === ' ' || ev.key === 'Enter') start();
      });
      ctx.onDrop(stop);
      const acts = el('div', 'se-acts');
      acts.append(button({ kind: 'go', label: 'Keep playing', testid: 'reset-no', onClick: () => go('save') }), hold);
      danger.append(acts, far.el);
      root.append(danger);
      return;
    }
    const more = el('div', 'se-list');
    more.append(
      press('se-row', `<i class="se-icon"></i><span class="se-label">See the film again</span>${toIcon('se-to')}`, 'watch-film', () => {
        sound.ui('tap');
        ctx.close();
        document.getElementById('shell')?.dispatchEvent(new CustomEvent('watch-film'));
      }),
      press('se-row', `<i class="se-icon"></i><span class="se-label">Start over</span>${toIcon('se-to')}`, 'reset-btn', () => {
        erasing = true;
        sound.ui('tap');
        ctx.refresh(true);
      }),
    );
    more.children[0]!.querySelector('.se-icon')!.appendChild(spriteImg('icon/play', 'se-pic'));
    more.children[1]!.querySelector('.se-icon')!.appendChild(spriteImg('icon/replay', 'se-pic'));
    root.append(box, more);
  };

  /** The page's own header, with a way back in front of the title. */
  const header = (): void => {
    const head = ctx.page.el.querySelector('.sheet-head')!;
    const title = head.querySelector('h2')!;
    setText(title, TITLES[view]);
    head.querySelector('.se-back')?.remove();
    if (view === 'main') return;
    const b = press('se-back', toIcon(), 'settings-back', () => go('main'));
    b.setAttribute('aria-label', 'Back to settings');
    head.prepend(b);
  };

  return {
    title: TITLES.main,
    icon: gearIcon(),
    signature() {
      const s = engine.state();
      // not the volumes: a knob under the finger must not be built anew
      return [s.haptics, savingToAccount(), view, step, erasing].join('|');
    },
    render(root) {
      header();
      root.classList.add(`se-${view}`);
      ({ main, how, record, save })[view](root);
    },
  };
};
