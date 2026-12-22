/** Sound, feel, your record, how to play and the reset button. */
import { CRYSTALS } from '../data/catalog';
import { FEVER_EVERY } from '../game/balance';
import { savingToAccount } from '../save/cloud';
import { formatNum } from '../shared/theme';
import { button, el, shake } from './dom';
import type { SheetFactory } from './drawers';
import {
  buddyIcon, chestIcon, coinIcon, crystalsIcon, flameIcon, gearIcon, geodeIcon, goalsIcon, hammerIcon, hapticIcon,
  masteryStarIcon, noteIcon, replayIcon, skillsIcon, soundOffIcon, soundOnIcon, traitIcon, trophyIcon, xpIcon,
} from './icons';
import { divider, medal, panel, stat } from './kit';
import './goals.css';

const RESET_ARM_MS = 3000;

export const settingsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let armedUntil = 0;

  const toggle = (testid: string, label: string, icon: string, on: boolean, flip: () => void): HTMLButtonElement => {
    const b = button(
      `st-key${on ? ' is-on' : ''}`,
      `${icon}<span>${label}</span><em>${on ? 'On' : 'Off'}</em>`,
      testid,
      () => {
        flip();
        sound.ui('tap');
        ctx.refresh();
      },
    );
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(on));
    return b;
  };

  const slider = (key: 'musicVol' | 'sfxVol', label: string, icon: string): HTMLElement => {
    const value = Math.round((engine.state()[key] ?? 1) * 100);
    const row = el('label', 'st-slider', `<span class="st-slider-label">${label}</span><b>${value}%</b>`);
    row.prepend(medal(icon, 'sm'));
    const input = el('input', '', '', key === 'musicVol' ? 'music-volume' : 'sfx-volume');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.value = String(value);
    input.setAttribute('aria-label', label);
    input.style.setProperty('--v', `${value}%`);
    const out = row.querySelector('b')!;
    input.addEventListener('input', () => {
      const v = Number(input.value);
      out.textContent = `${v}%`;
      input.style.setProperty('--v', `${v}%`);
      engine.setVolume(key, v / 100);
    });
    input.addEventListener('change', () => sound.ui('tick'));
    row.appendChild(input);
    return row;
  };

  return {
    title: 'Settings',
    icon: gearIcon(),
    signature() {
      const s = engine.state();
      return [s.muted, s.music, s.haptics, s.totalCracks, s.lifetimeCoins, performance.now() < armedUntil, savingToAccount()].join('|');
    },
    render(root) {
      const s = engine.state();

      // ---- sound and feel ----
      const deck = panel('kit-framed st-deck');
      const bars = el('div', `st-eq${s.muted || !s.music ? ' is-still' : ''}`, '<i></i>'.repeat(21));
      bars.setAttribute('aria-hidden', 'true');
      deck.append(
        bars,
        slider('musicVol', 'Music volume', noteIcon()),
        slider('sfxVol', 'Effects volume', soundOnIcon()),
      );
      const keys = el('div', 'st-keys');
      keys.append(
        toggle('mute-toggle', 'All sound', s.muted ? soundOffIcon() : soundOnIcon(), !s.muted, () =>
          engine.setOption('muted', !engine.state().muted)),
        toggle('music-toggle', 'Soundtrack', noteIcon(), s.music, () => engine.setOption('music', !engine.state().music)),
      );
      if (typeof navigator.vibrate === 'function') {
        keys.appendChild(
          toggle('haptics-toggle', 'Vibration', hapticIcon(), s.haptics, () => engine.setOption('haptics', !engine.state().haptics)),
        );
      }
      keys.style.setProperty('--cols', String(keys.childElementCount));
      deck.appendChild(keys);
      root.appendChild(deck);

      // ---- record ----
      const found = Object.values(s.discovered).filter((n) => n > 0).length;
      root.appendChild(divider('Your record'));
      const stats = el('div', 'kit-stats st-record');
      stats.append(
        stat(geodeIcon(), 'Geodes cracked', formatNum(s.totalCracks)),
        stat(coinIcon(), 'Coins earned', formatNum(s.lifetimeCoins)),
        stat(crystalsIcon(), 'Crystals found', `${found} / ${CRYSTALS.length}`),
        stat(trophyIcon(), 'Coin bonus', `×${engine.coinMultiplier().toFixed(2)}`),
        stat(xpIcon(), 'Artisan level', String(s.artisanLevel)),
        stat(masteryStarIcon(), 'Mastery Stars', formatNum(s.masteryStars ?? 0)),
      );
      root.appendChild(stats);

      // ---- guide ----
      const how: Array<[icon: string, title: string, text: string]> = [
        [goalsIcon(), 'Aim', 'Tap CRACK when the marker is in the green. The gold centre pays most.'],
        [flameIcon(), 'Streaks', 'Perfect hits in a row multiply your coins.'],
        [hammerIcon(), 'Upgrades', 'Spend coins on Power, Fortune and Buddy. Hold a price to buy many.'],
        [buddyIcon(), 'Buddies', 'They chip the waiting rock for bonus pay. Only your hit opens it.'],
        [crystalsIcon(), 'Crystals', 'The shell shows the rarity before you strike. Collect all six of a place.'],
        [traitIcon('studded'), 'Special rocks', 'Gem-studded, volatile, armored and twin rocks pay in their own way.'],
        [chestIcon(), 'Chests', `Every ${engine.chest().need} cracks fills a chest. Every ${FEVER_EVERY} starts Gold Fever.`],
        [skillsIcon(), 'Levels', 'Levels pay on the Level Road, and the first ones each give a skill point.'],
      ];
      root.appendChild(divider('How to play'));
      root.appendChild(el('ul', 'st-guide', how
        .map(([icon, title, text]) => `<li><span class="kit-medal is-sm">${icon}</span><b>${title}</b><small>${text}</small></li>`)
        .join('')));
      root.appendChild(
        button('btn btn-violet btn-big replay-btn', `${replayIcon()}<span>Replay tutorial</span>`, 'replay-tutorial', () => {
          sound.ui('tap');
          ctx.close();
          engine.setTutorial(0);
        }),
      );

      // ---- where progress is kept ----
      const where = el('p', '', savingToAccount()
        ? 'Progress is saved to your account.'
        : 'Progress is saved in this browser only.', 'save-status');
      where.style.cssText = 'margin:0;text-align:center;font-size:13px';
      root.appendChild(where);

      // ---- start over ----
      const armed = performance.now() < armedUntil;
      const danger = el('div', 'st-danger', '<h4>Start over</h4><p>Erases every coin, crystal and level.</p>');
      const reset = button(
        `btn btn-red reset-btn${armed ? ' is-armed' : ''}`,
        armed ? 'Tap again to erase everything' : 'Reset save',
        'reset-btn',
        () => {
          if (performance.now() < armedUntil) {
            armedUntil = 0;
            engine.resetSave();
            ctx.close();
            return;
          }
          armedUntil = performance.now() + RESET_ARM_MS;
          sound.ui('denied');
          ctx.refresh();
          const again = ctx.find('reset-btn');
          if (again) shake(again);
        },
      );
      danger.appendChild(reset);
      root.appendChild(danger);
    },
  };
};
