/**
 * Opening the vault: the roll says how rare the find is, the rarity's own scene shows it, and the stage names
 * it. Ten keys lay ten cards on a table and turn them from the plainest to the best, whose scene plays last.
 * Crafting forges the skin instead. The result is already decided and saved; nothing here can change it.
 */
import { animate, button, el, type UiContext } from '../ui/dom';
import { skinById } from './catalog';
import { createFx, PRISM } from './fx';
import { sceneFor } from './scenes';
import { forgeScene } from './scenes/_forge';
import { SEAM } from './scenes/roll';
import { createStage, easeOut, tierOf, type Choice, type Find } from './scenes/stage';
import { starsOf } from './stars';
import { cardNode, dustImg, keyImg, starPip } from './uiArt';
import { SKIN_RARITY, type OpenResult } from './types';
import './opening.css';

export type After = { kind: 'done' } | { kind: 'again'; count: 1 | 10 } | { kind: 'wear'; id: string };

export interface OpeningOptions {
  /** A crafted skin: forged on the plate instead of drawn from the vault. */
  forge?: boolean;
  /** A skin already owned, shown once more: its scene alone, without the roll, and nothing to choose. */
  replay?: boolean;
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

const CRACKS = 'M50 0L46 14 54 25 43 39 57 52 45 66 55 79 48 92 51 130M43 39L22 32 8 40M57 52L78 46 94 55M45 66L24 76 12 72M55 79L74 90 90 86M46 14L30 6M48 92L34 108';
const cracks = (): string => `<svg class="vo-cracks" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true"><path class="is-glow" d="${CRACKS}"/><path d="${CRACKS}"/></svg>`;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Finest first by rarity, and a new skin before one already owned. */
const worth = (f: OpenResult): number => tierOf(f.rarity) * 2 + (f.duplicate ? 0 : 1);

export function playOpening(host: HTMLElement, ui: UiContext, results: OpenResult[], opts: OpeningOptions): Opening {
  const { sound } = ui;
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
  const { clock, content } = stage;
  const scene = opts.forge ? forgeScene(best.rarity) : sceneFor(best.rarity)!;

  let choose: ((after: After) => void) | null = null;
  let goOn: (() => void) | null = null;
  let finished = false;

  function endButtons(done: (after: After) => void, won: Find | null): void {
    choose = done;
    const count: 1 | 10 = won ? 1 : 10;
    const again = !opts.forge && !opts.replay && opts.keys() >= count;
    const choices: Choice[] = [];
    if (won && !opts.replay && opts.worn() !== won.skin.id) {
      choices.push({ look: 'go', html: '<span>Use it</span>', id: 'vault-wear-won', pick: () => done({ kind: 'wear', id: won.skin.id }) });
    }
    if (again) choices.push({ look: 'wood', html: `${keyImg()}<span>Open ${count === 10 ? '10 more' : 'again'}</span>`, id: 'vault-again', pick: () => done({ kind: 'again', count }) });
    choices.push({ look: again ? 'corner' : choices.length ? 'wood' : 'go', html: again ? 'Done' : '<span>Done</span>', id: 'vault-done', pick: () => done({ kind: 'done' }) });
    stage.offer(choices);
  }

  // ---------------------------------------------------------------- ten at once
  /**
   * The whole table, made and laid out unseen while the door is still shut: at the moment the stone breaks
   * there is nothing left to do but show it.
   */
  function layTable() {
    const grid = el('div', 'vo-ten', '', 'vault-summary');
    const title = el('h2', 'vo-ten-title', 'Your ten finds');
    title.setAttribute('role', 'status');
    let naming = 0;
    const made = finds.map((find) => {
      const box = button(`vo-slot r-${find.rarity.toLowerCase()} is-down-face`, '', '', () => {
        if (!finished) return;
        sound.ui('tap');
        title.innerHTML = `<span></span><small class="r-${find.rarity.toLowerCase()}">${SKIN_RARITY[find.rarity].label}</small>`;
        title.firstElementChild!.textContent = find.skin.name;
        animate(title, [{ transform: 'scale(0.8)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 180 });
        window.clearTimeout(naming);
        naming = window.setTimeout(() => (title.textContent = 'Your ten finds'), 2600);
      });
      box.removeAttribute('data-testid');
      box.setAttribute('aria-label', `${find.skin.name}, ${SKIN_RARITY[find.rarity].label}, ${find.duplicate ? `${find.dust} dust` : 'new'}`);
      const turn = el('span', 'vo-turn');
      const back = el('span', 'vo-back', `${keyImg('vo-back-key')}<i class="vo-rim"></i>${cracks()}`);
      turn.append(cardNode(el('span'), find.skin, false, true), back);
      const label = el('span', `vo-slot-tag${find.duplicate ? '' : ' is-new'}`, find.duplicate ? `${dustImg()}+${find.dust}` : 'New');
      const star = starsOf(find.skin.id, find.copies);
      const up = star > starsOf(find.skin.id, find.copies - 1);
      if (up) turn.appendChild(el('span', 'vo-up', `${starPip(true)}${star}`));
      box.append(turn, label);
      return { box, turn, back, find, up };
    });
    for (const pic of made.flatMap((c) => [...c.box.querySelectorAll('img')])) void pic.decode().catch(() => undefined);
    const fx = createFx(stage.base.ctx);
    fx.warm([...new Set(finds.flatMap((f) => [SKIN_RARITY[f.rarity].color, SEAM[tierOf(f.rarity)]!])), '#fff4dc', '#ffd23f', ...PRISM]);
    const finest = made.find((c) => c.find === best)!;
    const shell = stage.shell(best.rarity);
    return { grid, title, finest, fx, shell, laid: layOut(), again: layOut };

    /** Sizes, places and order for the screen as it is now. */
    function layOut() {
      const { w: W, h: H } = stage.size();
      const wide = W > H * 1.15;
      // three, four, three on a phone and two rows of five when wide, as large as the screen allows
      const room = wide ? (H - 150) / 2 : (H - 212) / 3;
      const cardW = Math.floor(Math.min((room - 22) / 1.3, (W - (wide ? 44 : 38)) / (wide ? 5 : 4), 118));
      grid.style.setProperty('--card', `${cardW}px`);
      // plainest first and otherwise as they came, so a new skin lies before its own copy; the best kept back in the middle of the table
      const rest = made.filter((c) => c !== finest).sort((a, b) => tierOf(a.find.rarity) - tierOf(b.find.rarity));
      const cards = [...rest.slice(0, wide ? 2 : 4), finest, ...rest.slice(wide ? 2 : 4)];
      // the wide table is two even rows; the tall one is three, four, three
      let next = 0;
      grid.replaceChildren();
      for (const n of wide ? [5, 5] : [3, 4, 3]) {
        const row = el('div', 'vo-row');
        for (let i = 0; i < n; i++) row.appendChild(cards[next++]!.box);
        grid.appendChild(row);
      }
      content.classList.add('is-ten', 'is-waiting');
      content.replaceChildren(title, grid);
      const frame = stage.node.getBoundingClientRect();
      // read once: nothing on the table moves from its place while the cards turn
      const spots = new Map(cards.map((c) => {
        const at = c.turn.getBoundingClientRect();
        return [c, { x: at.left - frame.left + at.width / 2, y: at.top - frame.top + at.height / 2 }] as const;
      }));
      return { w: W, h: H, cardW, cards, spots };
    }
  }

  async function ten({ grid, title, finest, fx, shell, laid, again }: ReturnType<typeof layTable>): Promise<void> {
    const { base } = stage;
    const { w, h } = stage.size();
    // the screen was turned while the stone rolled
    const { cardW, cards, spots } = laid.w === w && laid.h === h ? laid : again();
    content.classList.remove('is-waiting');
    /** The finest card, turned back into the stone it lay in. */
    const stone = { shown: 0, x: 0, y: 0, s: 1, flat: 1 };
    stage.paint({
      frame(t, dt) {
        // the stone breaks and the cards are dealt out of it in the same breath
        if (!clock.skipped && t < 0.6) {
          shell.pieces.forEach((p, i) => shell.piece(i, p.x * t * 7 * base.u, (p.y * t * 5 + 700 * t * t) * base.u, (i % 2 ? 1 : -1) * t * 4, 1, clamp01((0.6 - t) * 4)));
        }
        if (stone.shown) shell.whole(1, stone.x - base.x, stone.y - base.y, stone.s * stone.flat, stone.s);
        fx.frame(dt);
      },
      finish: () => fx.clear(),
      dispose: () => fx.clear(),
    });
    cards.forEach((c, i) => {
      const at = spots.get(c)!;
      animate(c.box, [{ transform: `translate(${base.x - at.x}px, ${base.y - at.y}px) scale(0.2) rotate(${(i % 2 ? 1 : -1) * 50}deg)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }],
        { duration: 300, delay: clock.skipped ? 0 : i * 28, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    });
    stage.sound('cardFlip');
    await clock.tween(0.6, (k) => base.dim(0.6 * clamp01(k * 2)));

    const open = async (card: (typeof cards)[number]): Promise<void> => {
      const { box, turn, back, find, up } = card;
      const tier = tierOf(find.rarity);
      const { x, y } = spots.get(card)!;
      const rim = back.querySelector<HTMLElement>('.vo-rim')!;
      const lines = back.querySelector<SVGElement>('.vo-cracks')!;
      const quick = !clock.skipped;
      // the rim says it first, in its own colour
      await clock.tween([0.08, 0.13, 0.2, 0.28, 0.34, 0.4][tier]!, (k) => (rim.style.opacity = String(k)));
      if (tier >= 2) {
        stage.sound('reelStop');
        await clock.tween(0.34 + tier * 0.06, (k) => {
          lines.style.opacity = String(clamp01(k * 1.4));
          turn.style.transform = `translate(${Math.sin(k * 40) * 4 * k}px, ${Math.cos(k * 33) * 2 * k}px) rotate(${Math.sin(k * 28) * 3.5 * k}deg) scale(${1 + 0.1 * k})`;
        });
      }
      stage.sound('cardFlip');
      await clock.tween(0.09, (k) => (turn.style.transform = `perspective(420px) rotateY(${90 * k}deg) scale(${1 + 0.08 * k})`));
      box.classList.remove('is-down-face');
      await clock.tween(0.13, (k) => (turn.style.transform = k < 1 ? `perspective(420px) rotateY(${-90 * (1 - easeOut(k))}deg) scale(${1.08 - 0.08 * k})` : ''));
      if (!quick) return;
      if (tier >= 1) {
        const color = SKIN_RARITY[find.rarity].color;
        fx.burst(x, y, 6 + tier * 7, tier >= 4 ? PRISM : [color, '#fff4dc'], 140 + tier * 60, 'star');
        fx.ring(x, y, cardW * 0.4, cardW * (0.95 + tier * 0.25), 0.5, color, 5);
      }
      if (up) {
        stage.sound('starLand');
        fx.burst(x + cardW * 0.34, y - cardW * 0.5, 10, ['#ffd23f', '#fff4dc'], 170, 'star');
      }
      await clock.tween([0.03, 0.08, 0.26, 0.4, 0.5, 0.5][tier]!);
    };
    for (const card of cards.filter((c) => c !== finest).sort((a, b) => tierOf(a.find.rarity) - tierOf(b.find.rarity))) await open(card);

    // the last one never turns over on the table: it becomes the stone again and has its own scene
    if (!clock.skipped && !stage.calm) {
      const { x, y } = spots.get(finest)!;
      const rim = finest.back.querySelector<HTMLElement>('.vo-rim')!;
      stage.sound('sealStep');
      await clock.tween(0.24, (k) => {
        rim.style.opacity = String(k);
        finest.turn.style.transform = `scale(${1 + 0.12 * k})`;
      });
      await clock.tween(0.1, (k) => (finest.turn.style.transform = `scale(${1.12 * (1 - k)}, 1.12)`));
      finest.turn.style.visibility = 'hidden';
      Object.assign(stone, { shown: 1, x, y, s: (cardW * 1.1) / 200 });
      const from = stone.s;
      await clock.tween(0.5, (k) => {
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        stone.flat = clamp01(k * 5);
        stone.s = from + (1 - from) * e;
        stone.x = x + (base.x - x) * e;
        stone.y = y + (base.y - y) * e - Math.sin(k * Math.PI) * 26 * base.u;
        grid.style.opacity = title.style.opacity = String(1 - e);
        base.dim(0.6 * (1 - e));
      });
      content.classList.remove('is-ten');
      content.replaceChildren();
      await stage.play(scene, best);
      await stage.words(best);
      await new Promise<void>((resume) => {
        goOn = resume;
        stage.offer([{ look: 'go', html: '<span>See all ten</span>', id: 'vault-see-all', pick: resume }]);
      });
      goOn = null;
      stage.paint(null);
      base.camera(0);
      finest.turn.style.visibility = '';
      finest.turn.style.transform = '';
      grid.style.opacity = title.style.opacity = '';
      content.classList.add('is-ten');
      content.replaceChildren(title, grid);
      animate(grid, [{ transform: 'scale(0.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220 });
    }
    for (const { box, turn } of cards) {
      box.classList.remove('is-down-face');
      turn.style.transform = '';
    }
    finest.box.classList.add('is-finest');
    base.dim(0.66);
    const dust = finds.reduce((sum, f) => sum + f.dust, 0);
    const fresh = finds.filter((f) => !f.duplicate).length;
    const risen = cards.filter((c) => c.up).length;
    content.appendChild(el('p', 'vo-total', `<b>${fresh} new${risen ? `, ${risen} ${risen === 1 ? 'star' : 'stars'} earned` : ''}</b>${dust ? ` <span>${dustImg()} +${dust} dust</span>` : ''}`));
  }

  // ---------------------------------------------------------------- run
  const done = new Promise<After>((resolve) => {
    const settle = (after: After): void => {
      choose = null;
      resolve(after);
    };
    void (async () => {
      await stage.ready(scene, best);
      const table = finds.length > 1 ? layTable() : null;
      if (opts.forge || opts.replay) stage.openDoor();
      else await stage.roll(best.rarity);
      if (!table) {
        await stage.play(scene, best);
        opts.seen?.();
        // the buttons are there with the name; a star may still be landing behind them
        void stage.words(best);
      } else {
        await ten(table);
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
      if (goOn) goOn();
      else if (finished) choose?.({ kind: 'done' });
      else stage.skip();
    },
    close: () => stage.close(),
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
