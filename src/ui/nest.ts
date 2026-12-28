/** The nest beside the rock: the next buddy warms in it while you crack, knocks as it wakes, and opens at a tap. */
import { CRACK_AT, nestEgg } from '../buddy/eggs';
import { warmHatch } from '../buddy/hatch';
import { eggPicture, wearHue } from '../buddy/portrait';
import type { RenderView } from '../shared/types';
import { animate, button, centreIn, el, pop, setClass, setText, type UiContext } from './dom';
import './bench.css';
import './buddies.css';

/** In the last few rocks it knocks from inside every now and then. */
const LAST_ROCKS = 5;
const KNOCK_EVERY = 6;

/** Where the egg last lay, in the shell: the hatching starts from there, even when the nest is empty again by then. */
let spot: { x: number; y: number; w: number } | null = null;
export const nestSpot = (): typeof spot => spot;

export interface Nest {
  node: HTMLElement;
  /** The egg can be opened: on a low stage the nest then takes the place of a dish. */
  readonly ready: boolean;
  readonly full: boolean;
  update(view: RenderView): void;
}

export function createNest(ui: UiContext, page: () => void, say: (title: string, text: string) => void): Nest {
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
      // once there is somebody, his page tells the rest
      if (engine.state().buddies.lead) return page();
      say('Something is in the nest', left > 45 ? 'It warms while you crack' : `About ${left} more ${left === 1 ? 'crack' : 'cracks'}`);
      return;
    }
    where();
    engine.hatch(); // the rest is the hatching's own (buddy/hatch.ts)
  });
  const where = (): void => {
    if (node.offsetWidth) spot = { ...centreIn(root, node), w: node.offsetWidth };
  };
  /** Left, right, left: somebody wants out. */
  const knock = (): void => {
    animate(ico.querySelector('.bd-egg-shell') ?? ico, [
      { transform: 'none' }, { transform: 'rotate(-9deg)', offset: 0.2 }, { transform: 'rotate(8deg)', offset: 0.4 },
      { transform: 'rotate(-6deg)', offset: 0.6 }, { transform: 'rotate(3deg)', offset: 0.8 }, { transform: 'none' },
    ], { duration: 460, easing: 'ease-in-out' });
  };
  let knockAt = 0;
  let warmed = '';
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
        ico.replaceChildren(eggPicture(egg.rarity));
        wearHue(node, egg.rarity);
      }
      const { line: waiting } = egg;
      line.hidden = waiting < 2;
      if (waiting > 1) setText(line, String(waiting));
      const inside = nestEgg(engine.state().buddies);
      if (inside && share < 1 && inside.need - inside.rocks <= LAST_ROCKS && view.time > knockAt && view.phase === 'IDLE') {
        knockAt = view.time + KNOCK_EVERY;
        knock();
      }
      if (egg.share === share) return;
      if (inside?.holds && inside.need - inside.rocks <= LAST_ROCKS && warmed !== inside.holds) {
        warmed = inside.holds;
        void warmHatch(inside.holds); // decoded before anybody taps
      }
      const was = share;
      share = egg.share;
      node.style.setProperty('--p', Math.min(1, share).toFixed(3));
      const steps = CRACK_AT.filter((at) => share >= at - 1e-6).length;
      node.dataset.cracks = String(steps);
      setClass(node, 'is-ready', share >= 1);
      node.setAttribute('aria-label', share >= 1 ? 'The egg is ready. Open it.' : `Nest, the egg is ${Math.floor(share * 100)}% warm`);
      // it knocks from inside at every new crack, and once more when it is ready
      if (was >= 0 && (share >= 1 ? was < 1 : steps > CRACK_AT.filter((at) => was >= at - 1e-6).length)) {
        knock();
        knockAt = view.time + KNOCK_EVERY;
      }
      if (share >= 1) where();
    },
  };
}
