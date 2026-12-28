/** The nest beside the rock: the next buddy warms in it while you crack, knocks as it wakes, and opens at a tap. */
import { CRACK_AT, nestEgg } from '../buddy/eggs';
import { getBuddy } from '../buddy/roster';
import type { RenderView } from '../shared/types';
import { animate, burst, button, centreIn, el, pop, setClass, setText, type UiContext } from './dom';
import { eggPicture } from './egg';
import './bench.css';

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
        ico.innerHTML = eggPicture(egg.rarity);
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
