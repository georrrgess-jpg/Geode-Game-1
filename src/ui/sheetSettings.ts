/** Sound, feel, your record, how to play and the reset button. */
import { CRYSTALS } from '../data/catalog';
import { FEVER_EVERY } from '../game/balance';
import { savingToAccount } from '../save/cloud';
import { formatNum } from '../shared/theme';
import { button, el, shake } from './dom';
import type { SheetFactory } from './drawers';
import { hapticsSupported } from '../audio/haptics';
import {
  buddyIcon, chestIcon, coinIcon, crystalsIcon, flameIcon, gearIcon, geodeIcon, goalsIcon, hammerIcon, hapticIcon,
  masteryStarIcon, noteIcon, replayIcon, skillsIcon, soundOffIcon, soundOnIcon, traitIcon, trophyIcon, xpIcon,
} from './icons';
import { medal } from './kit';
import './goals.css';
import './settings.css';

const RESET_ARM_MS = 3000;

export const settingsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let armedUntil = 0;
  let topic = 0;

  const toggle = (testid: string, label: string, icon: string, on: boolean, flip: () => void): HTMLButtonElement => {
    const b = button(
      `st-switch${on ? ' is-on' : ''}`,
      `<i class="st-ico">${icon}</i><span>${label}</span><em><b></b>${on ? 'On' : 'Off'}</em>`,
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

  /** A titled wooden board that holds one group of things. */
  const group = (cls: string, title: string): HTMLElement =>
    el('section', `st-group ${cls}`, `<h4>${title}</h4>`);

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
      return [s.muted, s.music, s.haptics, s.totalCracks, s.lifetimeCoins, performance.now() < armedUntil, savingToAccount(), topic].join('|');
    },
    render(root) {
      const s = engine.state();

      // ---- sound and feel ----
      const sounds = group('is-sound', 'Sound and feel');
      const bars = el('div', `st-eq${s.muted || !s.music ? ' is-still' : ''}`, '<i></i>'.repeat(9));
      bars.setAttribute('aria-hidden', 'true');
      sounds.querySelector('h4')!.appendChild(bars);
      const list = el('div', 'st-rows');
      list.append(
        toggle('mute-toggle', 'All sound', s.muted ? soundOffIcon() : soundOnIcon(), !s.muted, () =>
          engine.setOption('muted', !engine.state().muted)),
        toggle('music-toggle', 'Soundtrack', noteIcon(), s.music, () => engine.setOption('music', !engine.state().music)),
      );
      if (hapticsSupported()) {
        list.appendChild(
          toggle('haptics-toggle', 'Vibration', hapticIcon(), s.haptics, () => engine.setOption('haptics', !engine.state().haptics)),
        );
      }
      list.append(slider('musicVol', 'Music volume', noteIcon()), slider('sfxVol', 'Effects volume', soundOnIcon()));
      sounds.appendChild(list);

      // ---- field guide: pick a subject, read about it ----
      const how: Array<[icon: string, title: string, text: string]> = [
        [goalsIcon(), 'Aim', 'Tap CRACK while the marker is near the middle. Amber is Good, the green window is Perfect and the gold bar inside it is the Jackpot.'],
        [flameIcon(), 'Streaks', 'Perfect hits in a row multiply your coins.'],
        [hammerIcon(), 'Upgrades', 'Spend coins on Power, Fortune and Buddy. Hold a price to buy many.'],
        [buddyIcon(), 'Buddies', 'They chip the waiting rock for bonus pay. Only your hit opens it.'],
        [crystalsIcon(), 'Crystals', 'The shell shows the rarity before you strike. Collect all six of a place.'],
        [traitIcon('studded'), 'Odd rocks', 'Gem-studded, volatile, armored and twin rocks pay in their own way.'],
        [chestIcon(), 'Chests', `Every ${engine.chest().need} cracks fills a chest. Every ${FEVER_EVERY} starts Gold Fever.`],
        [skillsIcon(), 'Levels', 'Levels pay on the Level Road, and the first ones each give a skill point.'],
      ];
      const guide = group('is-guide', 'How to play');
      const tiles = el('div', 'st-topics');
      how.forEach(([icon, title], i) => {
        const tile = button(`st-topic${i === topic ? ' is-on' : ''}`, `${icon}<span>${title}</span>`, `help-${i}`, () => {
          topic = i;
          sound.ui('tick');
          ctx.refresh();
        });
        tile.setAttribute('aria-pressed', String(i === topic));
        tiles.appendChild(tile);
      });
      const [icon, title, text] = how[topic]!;
      guide.append(tiles, el('div', 'st-answer', `<i>${icon}</i><p><b>${title}</b>${text}</p>`));

      // ---- record ----
      const found = Object.values(s.discovered).filter((n) => n > 0).length;
      const record = group('is-record', 'Your record');
      const ledger = el('dl', 'st-ledger');
      const entry = (ico: string, name: string, value: string): string =>
        `<div>${ico}<dd>${value}</dd><dt>${name}</dt></div>`;
      ledger.innerHTML =
        entry(geodeIcon(), 'Geodes', formatNum(s.totalCracks)) +
        entry(coinIcon(), 'Coins earned', formatNum(s.lifetimeCoins)) +
        entry(crystalsIcon(), 'Crystals', `${found}/${CRYSTALS.length}`) +
        entry(trophyIcon(), 'Coin bonus', `×${engine.coinMultiplier().toFixed(2)}`) +
        entry(xpIcon(), 'Level', String(s.artisanLevel)) +
        entry(masteryStarIcon(), 'Stars', formatNum(s.masteryStars ?? 0));
      record.appendChild(ledger);

      // ---- your save ----
      const save = group('is-save', 'Your save');
      save.appendChild(el('p', 'st-where', savingToAccount()
        ? 'Progress is saved to your account.'
        : 'Progress is saved in this browser only.', 'save-status'));
      save.appendChild(
        button('btn btn-plate replay-btn', `${replayIcon()}<span>Replay tutorial</span>`, 'replay-tutorial', () => {
          sound.ui('tap');
          ctx.close();
          engine.setTutorial(0);
        }),
      );
      save.appendChild(
        button('btn btn-plate replay-btn', '<span>Watch the opening</span>', 'watch-film', () => {
          sound.ui('tap');
          ctx.close();
          document.getElementById('shell')?.dispatchEvent(new CustomEvent('watch-film'));
        }),
      );
      const armed = performance.now() < armedUntil;
      const danger = el('div', 'st-danger', '<p><b>Start over</b>Erases every coin, crystal and level.</p>');
      const reset = button(
        `btn btn-red reset-btn${armed ? ' is-armed' : ''}`,
        armed ? 'Tap again to erase' : 'Reset save',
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
      save.appendChild(danger);

      const layout = el('div', 'st-layout');
      layout.append(sounds, guide, record, save);
      root.appendChild(layout);
    },
  };
};
