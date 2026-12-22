/** Sound, feel, help and the reset button. */
import { CRYSTALS } from '../data/catalog';
import { CHEST_EVERY, FEVER_EVERY } from '../game/balance';
import { formatNum } from '../shared/theme';
import { button, el, shake } from './dom';
import type { SheetFactory } from './drawers';
import {
  buddyIcon, chestIcon, crystalsIcon, flameIcon, gearIcon, goalsIcon, hammerIcon, hapticIcon, noteIcon, replayIcon, soundOffIcon,
  soundOnIcon, trophyIcon,
} from './icons';

const RESET_ARM_MS = 3000;

export const settingsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let armedUntil = 0;

  const toggle = (testid: string, label: string, icon: string, on: boolean, flip: () => void): HTMLButtonElement => {
    const b = button(
      `toggle${on ? ' is-on' : ''}`,
      `<span class="toggle-ico">${icon}</span><span class="toggle-label">${label}</span><span class="switch"><i></i><em>${on ? 'On' : 'Off'}</em></span>`,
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
    const row = el('label', 'slider', `<span class="toggle-ico">${icon}</span><span class="slider-label">${label}</span><b>${value}%</b>`);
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
      return [s.muted, s.music, s.haptics, s.totalCracks, s.lifetimeCoins, performance.now() < armedUntil].join('|');
    },
    render(root) {
      const s = engine.state();
      root.append(
        slider('musicVol', 'Music volume', noteIcon()),
        slider('sfxVol', 'Effects volume', soundOnIcon()),
        toggle('mute-toggle', 'All sound', s.muted ? soundOffIcon() : soundOnIcon(), !s.muted, () =>
          engine.setOption('muted', !engine.state().muted)),
        toggle('music-toggle', 'Soundtrack', noteIcon(), s.music, () => engine.setOption('music', !engine.state().music)),
      );
      if (typeof navigator.vibrate === 'function') {
        root.appendChild(
          toggle('haptics-toggle', 'Vibration', hapticIcon(), s.haptics, () => engine.setOption('haptics', !engine.state().haptics)),
        );
      }

      root.appendChild(
        button('btn btn-green btn-big replay-btn', `${replayIcon()}<span>Replay tutorial</span>`, 'replay-tutorial', () => {
          sound.ui('tap');
          ctx.close();
          engine.setTutorial(0);
        }),
      );

      const how: Array<[string, string]> = [
        [goalsIcon(), 'Tap CRACK when the white marker is in the green. The gold centre pays most.'],
        [flameIcon(), 'Perfect hits in a row build a streak that multiplies your coins.'],
        [hammerIcon(), 'Spend coins on Power, Fortune and Buddy. Hold a price to buy many.'],
        [buddyIcon(), 'Buddies chip the waiting rock for bonus pay. Only your hit opens it.'],
        [crystalsIcon(), 'The shell shows the rarity before you strike. Collect all six of a place.'],
        [chestIcon(), `Every ${CHEST_EVERY} cracks fills a chest. Every ${FEVER_EVERY} starts Gold Fever.`],
        [trophyIcon(), 'Each level has its own reward on the Level Road.'],
      ];
      root.appendChild(el('h4', 'section-title', '<span>How to play</span>'));
      root.appendChild(el('ul', 'howto', how.map(([i, t]) => `<li>${i}<span>${t}</span></li>`).join('')));

      const found = Object.values(s.discovered).filter((n) => n > 0).length;
      const stats: Array<[string, string]> = [
        ['Geodes cracked', formatNum(s.totalCracks)],
        ['Coins earned', formatNum(s.lifetimeCoins)],
        ['Crystals found', `${found} / ${CRYSTALS.length}`],
        ['Coin bonus', `×${engine.coinMultiplier().toFixed(2)}`],
      ];
      root.appendChild(el('h4', 'section-title', '<span>Your record</span>'));
      root.appendChild(el('dl', 'stats', stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')));

      const armed = performance.now() < armedUntil;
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
      root.appendChild(reset);
    },
  };
};
