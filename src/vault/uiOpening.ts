/**
 * Opening the vault: the roll says how rare the find is, the rarity's own scene shows it, and the stage names
 * it. Ten keys roll ten stones into a tray (scenes/_ten.ts), a copy plays a short form (scenes/_copy.ts).
 * Crafting forges the skin instead. The result is already decided and saved; nothing here can change it.
 */
import type { UiContext } from '../ui/dom';
import { skinById } from './catalog';
import { sceneFor } from './scenes';
import { forgeScene } from './scenes/_forge';
import { copyScene } from './scenes/_copy';
import { createTen, greatOf, worth } from './scenes/_ten';
import { createStage, type Choice, type Find } from './scenes/stage';
import type { VaultScene } from './scenes/types';
import { keyImg } from './uiArt';
import type { OpenResult } from './types';
import './opening.css';

export type After = { kind: 'done' } | { kind: 'again'; count: 1 | 10 } | { kind: 'wear'; id: string };

export interface OpeningOptions {
  /** A crafted skin: forged on the plate instead of drawn from the vault. */
  forge?: boolean;
  /** A skin already owned, shown once more: its scene alone, without the roll, and nothing to choose. */
  replay?: boolean;
  /** With `replay`: only the last picture of the scene. */
  still?: boolean;
  /** The finds are on screen. */
  seen?(): void;
  keys(): number;
  worn(): string | null;
  /** Copies of a skin in hand, this opening included. */
  owned(id: string): number;
}

export interface Opening {
  node: HTMLElement;
  done: Promise<After>;
  /** Escape: skip the show, or leave once it is over. */
  escape(): void;
  close(): void;
}

export function playOpening(host: HTMLElement, ui: UiContext, results: OpenResult[], opts: OpeningOptions): Opening {
  const finds: Find[] = results.map((r) => ({ ...r, skin: skinById(r.skinId)!, copies: 1 }));
  // the copies in hand as each one came out: a skin found twice in ten keys counts up twice
  const later = new Map<string, number>();
  for (const find of finds.slice().reverse()) {
    const after = later.get(find.skinId) ?? 0;
    find.copies = Math.max(1, opts.owned(find.skinId) - after);
    later.set(find.skinId, after + 1);
  }
  const best = finds.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const stage = createStage(host, ui, {
    label: opts.forge ? 'Forging the skin' : opts.replay ? best.skin.name : 'Opening the vault', rarity: best.rarity, replay: opts.replay,
  });
  const { clock } = stage;
  const sceneOf = (find: Find): VaultScene => {
    if (opts.forge) return forgeScene(find.rarity);
    const own = sceneFor(find.rarity)!;
    // a copy plays the short form of its scene, or melts into the one already owned
    return !find.duplicate || opts.replay || 'shortSeconds' in own ? own : copyScene(find.rarity);
  };
  const scene = sceneOf(best);

  let choose: ((after: After) => void) | null = null;
  let goOn: (() => void) | null = null;
  let finished = false;
  /** A skin of the finished tray, looked at once more. */
  let inner: Opening | null = null;

  function endButtons(done: (after: After) => void, won: Find | null): void {
    choose = done;
    const count: 1 | 10 = won ? 1 : 10;
    const again = !opts.forge && !opts.replay && opts.keys() >= count;
    const choices: Choice[] = [];
    if (won && !opts.replay && opts.worn() !== won.skin.id) {
      choices.push({ look: 'go', html: '<span>Use it</span>', id: 'vault-wear-won', pick: () => done({ kind: 'wear', id: won.skin.id }) });
    }
    if (again) choices.push({ look: 'wood', html: `${keyImg()}<span>Open ${count === 10 ? '10 again' : 'again'}</span>`, id: 'vault-again', pick: () => done({ kind: 'again', count }) });
    choices.push({ look: again ? 'corner' : choices.length ? 'wood' : 'go', html: again ? 'Done' : '<span>Done</span>', id: 'vault-done', pick: () => done({ kind: 'done' }) });
    stage.offer(choices);
  }

  /** The stage of a skin in the finished tray, without the show. */
  function look(find: Find): void {
    if (inner) return;
    const show = playOpening(host, ui, [{ ...find, duplicate: false, dust: 0 }], { ...opts, replay: true, still: true, seen: undefined });
    inner = show;
    void show.done.then(() => {
      show.close();
      inner = null;
    });
  }

  // ---------------------------------------------------------------- run
  const done = new Promise<After>((resolve) => {
    const settle = (after: After): void => {
      choose = null;
      resolve(after);
    };
    void (async () => {
      const many = finds.length > 1;
      await stage.ready((many ? greatOf(finds, best) : [best]).map((find) => [sceneOf(find), find] as const));
      const table = many ? createTen({
        stage, ui, finds, best, sceneOf, look,
        pause: (label) => new Promise<void>((resume) => {
          goOn = () => {
            goOn = null;
            resume();
          };
          stage.offer([{ look: 'go', html: `<span>${label}</span>`, id: 'vault-see-all', pick: () => goOn?.() }]);
        }),
      }) : null;
      if (opts.still) clock.skip();
      if (opts.forge || opts.replay) stage.openDoor(best.rarity);
      else if (!table) await stage.roll(best.rarity);
      if (!table) {
        await stage.play(scene, best);
        opts.seen?.();
        // the buttons are there with the name; a star may still be landing behind them
        void stage.words(best);
      } else {
        await table.play();
        opts.seen?.();
      }
      finished = true;
      endButtons(settle, finds.length === 1 ? best : null);
    })();
  });

  return {
    node: stage.node,
    done,
    escape() {
      if (inner) inner.escape();
      else if (goOn) goOn();
      else if (finished) choose?.({ kind: 'done' });
      else stage.skip();
    },
    close: () => {
      inner?.close();
      stage.close();
    },
  };
}

let screenOf: { host: HTMLElement; ui: UiContext } | null = null;
/** Where an opening is shown when nobody says it: the vault's own screen while that is up. */
export function openingsIn(host: HTMLElement | null, ui?: UiContext): void {
  screenOf = host && ui ? { host, ui } : null;
}

/** The scene of a skin already owned, once more: no roll, no key, nothing saved. Null while the vault is shut or the skin unknown. */
export function replayOpening(skinId: string): Opening | null {
  const skin = skinById(skinId);
  const at = screenOf;
  if (!skin || !at) return null;
  const view = (): ReturnType<UiContext['engine']['vault']['view']> => at.ui.engine.vault.view();
  const show = playOpening(at.host, at.ui, [{ skinId, rarity: skin.rarity, duplicate: false, dust: 0 }], {
    replay: true, keys: () => 0, worn: () => view().worn, owned: (id) => view().owned[id] ?? 1,
  });
  void show.done.then(() => show.close());
  return show;
}
