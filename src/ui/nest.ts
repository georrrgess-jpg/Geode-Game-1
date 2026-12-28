/** The nest beside the rock: the next buddy warms in it while you crack, knocks as it wakes, and opens at a tap. */
import { CRACK_AT, nestEgg } from '../buddy/eggs';
import { getBuddy, type BuddyRarity } from '../buddy/roster';
import type { RenderView } from '../shared/types';
import { animate, burst, button, centreIn, el, pop, setClass, setText, type UiContext } from './dom';
import './bench.css';

/** Shell and shade by rarity. */
const SHELL: Record<BuddyRarity, readonly [light: string, mid: string, dark: string]> = {
  COMMON: ['#fff8e4', '#eccf9c', '#a9814c'],
  RARE: ['#d3f1ff', '#58b4ee', '#1d5fa8'],
  EPIC: ['#f3d8ff', '#b765ec', '#5f2497'],
  LEGENDARY: ['#fff3bd', '#ffb52e', '#a8560a'],
  CELESTIAL: ['#ffe3f3', '#ff8ccb', '#6a4ac4'],
};
const CRACKS = ['M50 14l-5 9 9 6-6 8', 'M30 34l9 3-3 8 9 4', 'M70 38l-9 2 5 8-9 6'];

const picture = (rarity: BuddyRarity): string => {
  const [light, mid, dark] = SHELL[rarity];
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="ne-g" cx=".36" cy=".28" r=".8">
    <stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${light}"/><stop offset=".64" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs>
    <path d="M9 64c4-10 78-10 82 0l-7 18c-14 12-54 12-68 0z" fill="#5c2f17" stroke="#2a130c" stroke-width="4" stroke-linejoin="round"/>
    <g class="ne-egg"><path d="M50 9c17 0 28 23 28 39 0 17-12 28-28 28S22 65 22 48C22 32 33 9 50 9z" fill="url(#ne-g)" stroke="#2a130c" stroke-width="4"/>
    <g fill="${dark}" opacity=".45"><circle cx="38" cy="56" r="4.500"/><circle cx="63" cy="30" r="3.500"/><circle cx="60" cy="60" r="3"/></g>
    <g class="ne-cracks" fill="none" stroke="#2a130c" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">${CRACKS.map((d) => `<path d="${d}"/>`).join('')}</g></g>
    <path d="M10 66c10 8 70 8 80 0l-6 18c-14 12-54 12-68 0z" fill="#c98a3c" stroke="#2a130c" stroke-width="4" stroke-linejoin="round"/>
    <g fill="none" stroke-linecap="round" stroke-width="3.500"><path stroke="#ffd98a" d="M20 74l22 5M52 78l24-6"/><path stroke="#7a4714" d="M22 84l26 4M56 88l20-7M34 71l12 13"/></g></svg>`;
};

export interface Nest {
  node: HTMLElement;
  /** The egg can be opened: on a low stage the nest then takes the place of a dish. */
  readonly ready: boolean;
  readonly full: boolean;
  update(view: RenderView): void;
}

export function createNest(ui: UiContext, fx: HTMLElement, say: (title: string, text: string) => void): Nest {
  const { engine, sound, root } = ui;
  const ico = el('span', 'nest-ico');
  const line = el('b', 'dish-count');
  line.hidden = true;
  let egg: RenderView['egg'] = null;
  let share = -1;
  let drawn = '';
  const node = button('nest', '', 'nest', () => {
    if (!egg) return;
    if (egg.share < 1) {
      const inside = nestEgg(engine.state().buddies);
      const left = inside ? Math.max(1, inside.need - inside.rocks) : 1;
      sound.ui('tap');
      pop(ico, 1.12, 300);
      say('Something is in the nest', left > 45 ? 'It warms while you crack' : `About ${left} more ${left === 1 ? 'crack' : 'cracks'}`);
      return;
    }
    const got = engine.hatch();
    if (!got) return;
    const at = centreIn(root, node);
    burst(fx, at.x, at.y, ['#FFD23F', '#FFF4DC', '#7CF2B0'], 24, 90);
    sound.ui('celebrate');
    say(got.repeat ? 'Your friend is back' : 'A new buddy!', getBuddy(got.id).name);
  });
  node.append(ico, line);
  node.hidden = true;

  return {
    node,
    get ready() {
      return !!egg && egg.share >= 1;
    },
    get full() {
      return !!egg;
    },
    update(view) {
      egg = view.egg ?? null;
      if (!egg) {
        share = -1;
        return;
      }
      if (egg.rarity !== drawn) {
        drawn = egg.rarity;
        ico.innerHTML = picture(egg.rarity);
      }
      const { line: waiting } = egg;
      line.hidden = waiting < 2;
      if (waiting > 1) setText(line, String(waiting));
      if (egg.share === share) return;
      const was = share;
      share = egg.share;
      node.style.setProperty('--p', Math.min(1, share).toFixed(3));
      const steps = CRACK_AT.filter((at) => share >= at - 1e-6).length;
      node.dataset.cracks = String(steps);
      setClass(node, 'is-ready', share >= 1);
      node.setAttribute('aria-label', share >= 1 ? 'The egg is ready. Open it.' : `Nest, the egg is ${Math.floor(share * 100)}% warm`);
      // it knocks from inside at every new crack, and once more when it is ready
      const knock = was >= 0 && (share >= 1 ? was < 1 : steps > CRACK_AT.filter((at) => was >= at - 1e-6).length);
      if (knock) {
        animate(ico, [
          { transform: 'none' }, { transform: 'rotate(-9deg)', offset: 0.2 }, { transform: 'rotate(8deg)', offset: 0.4 },
          { transform: 'rotate(-6deg)', offset: 0.6 }, { transform: 'rotate(3deg)', offset: 0.8 }, { transform: 'none' },
        ], { duration: 460, easing: 'ease-in-out' });
      }
    },
  };
}
