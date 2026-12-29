/**
 * The hatching: a stage over the dimmed bench. The egg comes over from the nest while everything the scene draws
 * is decoded, the buddy's own scene plays (module.hatch), and then he stands on his card and looks at your finger.
 * Whoever has no module, or whose pictures never came, gets the general scene below: his egg in the colours of his
 * rarity, and a quiet bow of light. A copy of a friend gets a short one, and his mastery bar fills.
 *
 * The scene's canvas covers the whole shell, so nothing in it can be cut. For the card that canvas is moved, not
 * drawn again, and the living figure takes over on a second one.
 */
import { vibrate } from '../audio/haptics';
import { easeOut } from '../ui/art';
import { animate, el, reducedMotion, type UiContext } from '../ui/dom';
import { rewardFrame } from '../ui/frame';
import { starIcon } from '../ui/icons';
import { button, meter, stateLine } from '../ui/kit';
import { nestSpot } from '../ui/nest';
import { preloadSprites, sprite, spriteArrived } from '../render/sprites';
import { safeLight } from '../vault/scenes';
import type { ScenePlayer } from '../vault/scenes/types';
import { CUSHION, easeInOut, easeOutBack, play, SEAT, span, type Hatch } from './cast/_hatch';
import { moduleOf } from './cast';
import { buddyReady } from './draw';
import { MASTERY_AT, masteryProgress, masteryStep } from './mastery';
import { buddySkin } from './skins';
import { createFigure, drawStill, eggPicture, fitCard, fitFigure, HUE, partsReady, perkIcon, RARITY_WORD, wearHue, type Figure, type Look } from './portrait';
import { getBuddy, type BuddyId, type FeatId } from './roster';
import { borrow, masteryLook } from './stage';
import type { BuddyModule, HatchStage } from './types';
import '../ui/buddies.css';

export interface HatchOrder {
  id: BuddyId;
  /** A copy: it taught him `mastery`. */
  repeat: boolean;
  mastery: number;
  /** Only the scene once more, from his page: no card. */
  again?: boolean;
  /** The unlock scene of this look of his, instead of a hatching. */
  skin?: string;
}

export interface HatchShow {
  node: HTMLElement;
  /** Skips the scene if that is allowed yet, or closes the card. */
  dismiss(): void;
  /** Gone at once, whatever it is doing. */
  end(): void;
}

/** From the nest to the middle, and how long the pictures may take before the general scene has to do. */
const GATHER = 0.4;
const PATIENCE = 3;
const SKIP_AFTER = 0.6;
/** A tap this soon is the second half of the tap on the nest. Any later one counts, even before the button is there. */
const STRAY = 0.3;
/** The card takes no tap this long, so that one meant for the scene does not close it. */
const IGNORE = 0.45;
const REPEAT_SECONDS = 1.6;
/** A legendary buddy's scene is played at home. */
const HOME: Partial<Record<FeatId, number>> = { furnace: 6, deep15: 2, prism3: 4 };

/** Asks for everything his hatching draws, so that a tap on the nest finds it decoded. */
export function warmHatch(id: BuddyId, look: Look = null): Promise<void> {
  const module = moduleOf(id, look);
  return Promise.all([partsReady(id, look), preloadSprites(CUSHION, `nest/egg_${getBuddy(id).rarity.toLowerCase()}`, ...(module?.hatch.assets ?? []))])
    .then(() => undefined);
}

/** A stand-in without parts: the shared stage wants somebody to belong to. */
const nobody = (id: BuddyId): BuddyModule => ({
  id, pack: '', size: 1, parts: [], poses: { idle: {}, blink: {}, windup: {}, hit: {}, cheer: {} }, tip: [0, 0], live: () => undefined,
  hatch: { seconds: 0, assets: [], build: () => ({ frame: () => undefined, finish: () => undefined, dispose: () => undefined }) },
});

/** For everybody: the egg knocks, cracks and opens in light, and he hops down from the cushion. Short for a copy. */
function generalScene(s: HatchStage, id: BuddyId, short: boolean, look: Look): ScenePlayer {
  const rarity = (look && buddySkin(look)?.rarity) || getBuddy(id).rarity;
  const [dark, main] = HUE[rarity];
  const light = HUE[rarity][2];
  const T = short ? REPEAT_SECONDS : 3.2;
  const open = short ? 0.62 : 1.7;
  const land = open + 0.5;
  const own = moduleOf(id, look);
  const ready = !!own && buddyReady(own);
  // whoever has long arms stands a little smaller, so that they do not leave the screen on their way up
  const fit = Math.min(1, fitFigure(id, 184, 400, 100, false, look) / 100);
  const knock = (t: number, at: number): number => (t < at || t > at + 0.34 ? 0 : Math.sin(((t - at) / 0.34) * Math.PI * 4) * (1 - (t - at) / 0.34));
  const knocks = short ? [0.1] : [0.3, 0.85, 1.25];
  const egg = `nest/egg_${rarity.toLowerCase()}`;
  return play(s, {
    seconds: T,
    moments: [open * 0.5, land, T],
    glow: main,
    colours: [light, main, '#FFFDF2'],
    cues: [
      [0.02, (h) => h.stage.sound('eggLand')],
      ...knocks.map((at) => [at, (h: Hatch) => (h.stage.sound('eggCrack'), h.stage.buzz(8), h.burst('chip', 3, 0, -SEAT - 50, 60, 60, 2.6, 0.6, 1, 24))] as const),
      [open, (h) => {
        h.stage.sound('buddyHatch');
        h.stage.buzz(20);
        h.burst('chip', 16, 0, -SEAT - 44, 110, 150, 4.2, 1, 1, 30);
        h.burst('spark', 20, 0, -SEAT - 44, 130, 110, 5, 0.8, 0, 26);
        h.burst('ring', 1, 0, -SEAT - 44, 0, 0, 84, 0.7, 0);
      }],
      [land, (h) => (h.burst('dust', 12, 0, 0, 80, 26, 9, 0.6, 0, 40), h.stage.buzz(12))],
      [land + 0.12, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 12, 0, -70, 90, 70, 5, 0.8, 1, 60))],
    ],
    draw(h, t) {
      h.cushion(t < open ? 1 : 0);
      const { ctx } = h;
      if (t < open + 0.16) {
        let sway = 0;
        for (const at of knocks) sway += knock(t, at) * 0.13;
        const swell = 1 + 0.1 * span(t, open - 0.25, open + 0.1);
        h.shine(0, -SEAT - 44, 70, 0.7 * span(t, open - 0.6, open), 0);
        const gone = 1 - span(t, open, open + 0.16);
        const pic = h.stage.sprite(egg);
        h.shade(0, -SEAT, 34);
        if (pic) {
          ctx.save();
          ctx.globalAlpha = gone;
          ctx.translate(0, -SEAT + 4);
          ctx.rotate(sway);
          ctx.scale(swell, swell);
          ctx.drawImage(pic, -53, -98, 106, 106);
          ctx.restore();
        } else h.egg(0, -SEAT + 2, sway, main, dark, gone);
      }
      if (t < open) return;
      const out = span(t, open, land);
      const y = -SEAT * 1.4 * (1 - easeInOut(out)) - Math.sin(out * Math.PI) * 46;
      const size = fit * (0.35 + 0.65 * easeOutBack(Math.min(1, out * 1.3), 1.3));
      h.shine(0, y - 46, 95, 0.75 * (1 - span(t, open + 0.1, open + 0.7)), 0);
      h.shade(0, 0, 34, -y);
      const cheer = span(t, land + 0.06, land + 0.2);
      if (ready) h.buddy(own, 0, y, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer, t, size);
      else {
        ctx.save();
        ctx.translate(0, y - Math.sin(cheer * Math.PI) * 8);
        ctx.scale(size, size);
        drawStill(ctx, id, 100, look);
        ctx.restore();
      }
    },
  });
}

/** Everything on the reward frame that is about him. */
function words(o: HatchOrder, ui: UiContext): { kicker: string; title: string; lines: Node[]; fill: (() => void) | null } {
  const def = getBuddy(o.id);
  const skin = buddySkin(o.skin ?? '');
  if (skin) {
    const plate = el('span', 'bd-plate', RARITY_WORD[skin.rarity]);
    const line = el('p', 'ht-perk ht-line', '<span></span>');
    line.firstElementChild!.textContent = skin.blurb;
    const whose = el('span', 'ht-chip');
    whose.textContent = `A new look for ${def.name.replace(/,? (the|of) .*|,.*/, '')}`;
    return { kicker: skin.feat ? 'You earned it' : 'A new look', title: skin.name, lines: [plate, line, whose], fill: null };
  }
  const mine = ui.engine.state().buddies.owned[o.id];
  if (o.repeat) {
    const have = mine?.rocks ?? o.mastery;
    const before = masteryProgress(Math.max(0, have - o.mastery));
    const now = masteryProgress(have);
    const said = el('p', 'ht-perk', `<i>${starIcon()}</i><b>Mastery +${o.mastery}</b>`);
    const short = def.name.replace(/,? (the|of) .*|,.*/, '');
    // nothing is left to learn: no bar that says 12.2K of 4,500
    if (before.next === null) return { kicker: 'An old friend again', title: `${short} is glad to see you`, lines: [said, el('span', 'ht-chip', 'Every mastery learned')], fill: null };
    const top = before.next;
    const bar = meter(before.have, top, 'rocks');
    bar.el.classList.add('ht-bar');
    return {
      kicker: 'An old friend again', title: `${short} learned something`, lines: [said, bar.el],
      fill: () => {
        if (now.step === before.step) return bar.set(have, top);
        bar.set(top, top);
        window.setTimeout(() => bar.set(have, now.next ?? have), 520);
      },
    };
  }
  const plate = el('span', 'bd-plate', RARITY_WORD[def.rarity]);
  const perk = el('p', 'ht-perk', `<i>${perkIcon(o.id)}</i><span><b>${def.perk.line}</b></span>`);
  const chip = el('span', 'ht-chip', `${Math.min(mine?.rocks ?? 0, MASTERY_AT[0])} of ${MASTERY_AT[0]} rocks together, then it starts`);
  return { kicker: 'A new buddy', title: def.name, lines: [plate, perk, chip], fill: null };
}

export function openHatch(host: HTMLElement, ui: UiContext, o: HatchOrder, closed: () => void): HatchShow {
  const def = getBuddy(o.id);
  const skin = buddySkin(o.skin ?? '');
  const rarity = skin?.rarity ?? def.rarity;
  /** An old friend comes in what he wears; whoever hatches comes as he is. */
  const look: Look = skin ? skin.id : o.repeat ? undefined : null;
  const module = moduleOf(o.id, look);
  const calm = reducedMotion();
  const said = words(o, ui);
  const frame = rewardFrame({ kicker: said.kicker, title: said.title, lines: said.lines, cls: 'reveal k-hatch is-scene', testid: 'reveal' });
  const { el: node } = frame;
  wearHue(node, rarity);

  // ---------- the room ----------
  const room = el('div', 'ht-room', '<i></i>');
  const pool = el('div', 'ht-pool');
  const rays = el('div', 'ht-rays');
  const table = el('div', 'ht-table');
  const scene = el('canvas', 'ht-canvas');
  const props = el('div', 'ht-props');
  const flash = el('div', 'ht-flash');
  const stand = el('canvas', 'ht-canvas is-figure');
  const travel = el('div', 'ht-travel');
  const puff = el('i', 'ht-puff');
  // a look has no egg: its scene begins in the light
  if (!skin) travel.append(eggPicture(def.rarity, false));
  travel.append(puff);
  node.prepend(room, rays, pool, table, scene, props, travel, stand, flash);
  // the place you are working in, far back in the dark; somebody legendary is met at home
  const home = (!skin && def.feat && HOME[def.feat]) || ui.engine.state().selectedTier;
  void spriteArrived(`place/${home}-back`).then((url) => {
    if (url) room.insertAdjacentHTML('afterbegin', `<img alt="" src="${url}">`);
  });
  const skip = el('button', 'reveal-skip ht-skip', 'Skip', 'hatch-skip');
  skip.type = 'button';
  skip.hidden = true;
  node.append(skip);

  // ---------- the buttons of the card ----------
  const leads = (): boolean => ui.engine.state().buddies.lead === o.id;
  const buttons: HTMLButtonElement[] = [];
  const answer = (then?: () => void) => (): void => {
    if (cardAge < IGNORE || over) return;
    then?.();
    leave();
  };
  if (skin) {
    const his = ui.engine.state().buddies.owned[o.id];
    if (his) buttons.push(button({ kind: 'go', label: 'Wear it now', testid: 'debut-wear', onClick: answer(() => ui.engine.wardrobe.wear(o.id, skin.id)) }));
    else frame.foot.insertBefore(stateLine(`Waits for ${def.name.replace(/,? (the|of) .*|,.*/, '')}`), frame.actions);
    buttons.push(button({ kind: his ? 'quiet' : 'go', label: his ? 'Later' : 'Continue', testid: 'reveal-continue', onClick: answer() }));
  } else if (o.repeat || leads()) {
    if (!o.repeat) frame.foot.insertBefore(stateLine('At your bench'), frame.actions);
    buttons.push(button({ kind: 'go', label: 'Continue', testid: 'reveal-continue', onClick: answer() }));
  } else {
    buttons.push(
      button({ kind: 'go', label: 'Bring to the bench', testid: 'hatch-bring', onClick: answer(() => ui.engine.bring(o.id, 0)) }),
      button({ kind: 'quiet', label: 'Later', testid: 'reveal-continue', onClick: answer() }),
    );
  }
  for (const b of buttons) b.disabled = true;
  frame.actions.append(...buttons);

  // ---------- time ----------
  let ready = false;
  let over = false;
  let age = 0;
  let last = 0;
  let sceneAge = -1;
  let seconds = 0;
  let cardAge = -1;
  /** Tapped before the button came: it is pressed as soon as it does. */
  let wish = false;
  let player: ScenePlayer | null = null;
  let figure: Figure | null = null;
  let stops: Array<() => void> = [];
  /** Where the feet of the scene are, and px of a unit, on the scene's canvas. */
  const feet = { x: 0, y: 0, k: 1, w: 1, h: 1 };
  const spot = { x: 0, y: 0, size: 200 };
  const light = safeLight();
  let shone = 0;

  const giveBack = [`buddy/${module?.id ?? o.id}_`, 'buddyhatch/'].map((group) => borrow(group, 30));
  void warmHatch(o.id, look).then(() => (ready = true));

  const measure = (w: number, h: number): void => {
    // 184 units across and 178 up, as the scenes have it (cast/_hatch.ts)
    feet.k = Math.min(w / 184, (h * 0.94) / 178);
    feet.x = w / 2;
    feet.y = h * 0.5 + 72 * feet.k;
    node.style.setProperty('--fx', `${feet.x}px`);
    node.style.setProperty('--fy', `${feet.y}px`);
    node.style.setProperty('--k', String(feet.k));
  };

  const send = (): void => {
    // the egg leaves the nest and grows on its way to the cushion
    const w = node.clientWidth;
    const h = node.clientHeight;
    measure(w, h);
    const from = o.again || skin ? null : nestSpot();
    const size = 106 * feet.k;
    travel.style.width = travel.style.height = `${size}px`;
    travel.style.left = `${feet.x - size / 2}px`;
    travel.style.top = `${feet.y - (SEAT - 4 + 98) * feet.k}px`;
    const cx = feet.x;
    const cy = feet.y - (SEAT + 45) * feet.k;
    animate(travel, from
      ? [
        { transform: `translate(${from.x - cx}px, ${from.y - cy}px) scale(${from.w / size})` },
        { transform: `translate(${(from.x - cx) * 0.4}px, ${(from.y - cy) * 0.4 - 46}px) scale(0.8)`, offset: 0.6 },
        { transform: 'none' },
      ]
      : [{ transform: 'scale(0.7)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: GATHER * 1000, easing: 'cubic-bezier(.3,.1,.3,1)' });
    animate(room, [{ opacity: 0 }, { opacity: 1 }], { duration: GATHER * 1000 });
    for (const n of [table, pool]) animate(n, [{ opacity: 0 }, { opacity: 1 }], { duration: GATHER * 900, fill: 'backwards', delay: 60 });
    if ((rarity === 'CELESTIAL' || rarity === 'PRIMORDIAL') && !calm) {
      const bench = document.getElementById('stage-canvas');
      if (bench) animate(bench, [0, 5, -6, 5, -4, 3, -2, 0].map((x) => ({ transform: `translate(${x}px, ${Math.abs(x) / 2}px)` })), { duration: 400 });
    }
  };

  const begin = (ctx: CanvasRenderingContext2D, w: number, h: number): void => {
    sceneAge = 0;
    feet.w = w;
    feet.h = h;
    const own = !o.repeat && !!module && buddyReady(module);
    const stage: HatchStage = {
      ctx, w, h, dom: props, reduced: calm, lean: (navigator.hardwareConcurrency || 8) < 4,
      sprite: (name) => sprite(name),
      light: (alpha) => light.set(alpha),
      sound: (kind) => ui.sound.ui(kind),
      buzz: (ms) => (ui.engine.state().haptics === false ? undefined : vibrate(ms)),
      buddy: { id: o.id, module: module ?? nobody(o.id), draw: () => undefined },
    };
    seconds = own ? module.hatch.seconds : o.repeat ? REPEAT_SECONDS : 3.2;
    try {
      player = own ? module.hatch.build(stage) : generalScene(stage, o.id, o.repeat, look);
    } catch (err) {
      console.warn('hatching scene failed', err);
      player = null;
      seconds = 0.2;
    }
    node.classList.add('is-playing');
    // the egg of his kind turns into his own in a breath of light; it is gone even where nothing may move
    travel.style.opacity = '0';
    if (own && module.hatch.ownEgg) return;
    const gone = { duration: 300, easing: 'ease-out' } as const;
    animate(travel, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.1)', opacity: 0 }], gone);
    if (!calm) animate(puff, [{ transform: 'scale(0.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.35 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 480 });
  };

  /** Where he stands on the card: in the picture row, his feet clear of its lower edge. */
  const seat = (): void => {
    const box = frame.picture;
    // what he wears by now, he wears on the card
    const { outfit: worn } = masteryLook(masteryStep(ui.engine.state().buddies.owned[o.id]?.rocks ?? 0), {});
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    spot.size = fitCard(o.id, w, h - 24, box.offsetTop * 0.8, worn, look, rarity);
    if (figure) figure.room = node.clientWidth / 2 - 4 - spot.size * 0.05;
    spot.x = box.offsetLeft + w / 2;
    // a tall room leaves the air above him, not under him
    spot.y = box.offsetTop + Math.min(h - 20, h / 2 + spot.size * 0.62);
    const to = `translate(${spot.x - feet.x}px, ${spot.y - feet.y}px)`;
    const k = spot.size / 100 / feet.k;
    table.style.transform = to;
    pool.style.transform = rays.style.transform = `${to} scale(${Math.max(0.6, k)})`;
    scene.style.transform = `translate(${spot.x - feet.x}px, ${spot.y - feet.y}px) scale(${k})`;
  };

  const card = (): void => {
    if (cardAge >= 0) return;
    cardAge = 0;
    player?.finish();
    skip.remove();
    if (o.again) return;
    node.classList.remove('is-scene');
    node.classList.add('is-card');
    frame.fit();
    const reach = fitFigure(o.id, node.clientWidth, node.clientHeight, 400, false, look);
    figure = createFigure(o.id, ui.engine.state().buddies.owned[o.id]?.rocks ?? 0, calm, look);
    seat();
    figure.greet();
    stops.push(ui.art.add(stand, (ctx, _t, _w, _h, a) => {
      const was = standAge;
      standAge = a;
      const u = calm ? 1 : easeOut(Math.min(1, a / 0.4));
      const x = feet.x + (spot.x - feet.x) * u;
      const y = feet.y + (spot.y - feet.y) * u;
      // never bigger than his arms have room for on their way up
      const first = Math.min(feet.k * 100, Math.max(spot.size, reach));
      const size = first + (spot.size - first) * u;
      drawCushion(ctx, x, y, size / 100);
      figure!.draw(ctx, x, y, size, Math.min(0.05, Math.max(0, a - was)));
    }));
    if (!calm) {
      window.setTimeout(() => {
        // from both edges, on the layer behind him: nothing ever lies over the prize
        const colours = [HUE[rarity][1], HUE[rarity][2], '#FFD23F'];
        confetti(props, node.clientWidth, spot.y - spot.size * 0.5, spot.size, colours, rarity === 'COMMON' ? 9 : 16);
      }, 240);
    }
    if (said.fill) window.setTimeout(said.fill, 620);
  };
  let standAge = 0;

  stops.push(ui.art.add(scene, (ctx, _time, w, h, a) => {
    const dt = Math.min(0.05, Math.max(0, a - last));
    last = a;
    age += dt;
    if (sceneAge < 0) {
      if (age < GATHER || (!ready && age < PATIENCE)) return;
      begin(ctx, w, h);
    } else sceneAge += dt;
    if (cardAge < 0.4 || o.again) {
      ctx.save();
      if (w !== feet.w || h !== feet.h) {
        // the phone was turned: the scene goes on in the room it was built for, scaled into the new one
        const fit = Math.min(w / feet.w, h / feet.h);
        ctx.translate(w / 2, h / 2);
        ctx.scale(fit, fit);
        ctx.translate(-feet.w / 2, -feet.h / 2);
      }
      player?.frame(cardAge < 0 || o.again ? sceneAge : seconds, dt);
      ctx.restore();
    }
    const glow = light.step(dt);
    if (glow !== shone) flash.style.opacity = String((shone = glow));
    if (cardAge < 0) {
      if (skip.hidden && age > (o.again || o.repeat ? 0 : SKIP_AFTER)) skip.hidden = false;
      if (wish && !skip.hidden) skip.click();
      else if (sceneAge >= seconds) card();
      return;
    }
    cardAge += dt;
    if (o.again) {
      if (cardAge > 0.9) leave();
      return;
    }
    if (cardAge >= IGNORE && buttons[0]!.disabled) {
      for (const b of buttons) b.disabled = false;
      if (node.isConnected && !node.classList.contains('leaving')) buttons[0]!.focus({ preventScroll: true });
    }
  }));

  const onResize = (): void => {
    measure(node.clientWidth, node.clientHeight);
    if (cardAge >= 0 && !o.again) {
      frame.fit();
      seat();
    }
  };
  window.addEventListener('resize', onResize);

  function clean(): void {
    window.removeEventListener('resize', onResize);
    for (const stop of stops) stop();
    stops = [];
    player?.dispose();
    for (const back of giveBack) back();
  }
  function leave(): void {
    if (over) return;
    over = true;
    ui.sound.ui('close');
    void frame.close().then(clean);
    closed();
  }

  skip.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (o.again) leave();
    else if (sceneAge < 0) {
      // nothing has played yet: the card needs nothing from the scene
      seconds = 0;
      player = null;
      sceneAge = 0;
      card();
    } else card();
  });
  /** Skips the scene, now or as soon as the button is there. */
  const hurry = (): void => {
    if (!skip.hidden) skip.click();
    else if (age > STRAY) wish = true;
  };
  // a tap anywhere on the picture does what the button does; the card has buttons of its own
  node.addEventListener('click', () => {
    if (cardAge < 0 && age > STRAY) hurry();
  });
  // he turns to the finger, and is glad to be touched
  const watch = (ev: PointerEvent): void => {
    if (!figure) return;
    const box = node.getBoundingClientRect();
    figure.look((ev.clientX - box.left - spot.x) / Math.max(80, box.width * 0.4));
    if (ev.type !== 'pointerdown' || (ev.target as Element).closest('button')) return;
    const dx = Math.abs(ev.clientX - box.left - spot.x);
    const dy = ev.clientY - box.top - spot.y;
    if (dx < spot.size * 0.6 && dy < 12 && dy > -spot.size * 1.2) {
      figure.greet();
      ui.sound.ui('buddyCall');
    }
  };
  node.addEventListener('pointermove', watch);
  node.addEventListener('pointerdown', watch);

  host.appendChild(node);
  send();
  return {
    node,
    dismiss() {
      if (cardAge >= 0) {
        if (cardAge >= IGNORE) leave();
      } else hurry();
    },
    end: leave,
  };
}

/** Paper thrown in from both edges, up and over, and down behind him. */
function confetti(layer: HTMLElement, w: number, y: number, high: number, colours: string[], each: number): void {
  for (let i = 0; i < each * 2; i++) {
    const side = i % 2 ? 1 : -1;
    const bit = el('i', 'ht-bit');
    bit.style.background = colours[i % colours.length]!;
    const x0 = side < 0 ? -12 : w + 12;
    const x = x0 - side * w * (0.08 + Math.random() * 0.3);
    const top = y - high * (0.5 + Math.random() * 0.9);
    const turn = 200 + Math.random() * 500;
    animate(bit, [
      { transform: `translate(${x0}px, ${y}px) rotate(0deg)`, opacity: 1, easing: 'cubic-bezier(.1,.7,.5,1)' },
      { transform: `translate(${x}px, ${top}px) rotate(${turn / 2}deg) scaleY(0.4)`, opacity: 1, offset: 0.35, easing: 'cubic-bezier(.4,0,.8,.8)' },
      { transform: `translate(${x - side * 14}px, ${y + high * 0.9}px) rotate(${turn}deg)`, opacity: 0 },
    ], { duration: 1300 + Math.random() * 900, fill: 'both', delay: Math.random() * 160 });
    layer.append(bit);
  }
}

const CUSHION_BOX = [-67.25, -31.24, 134.5, 38.5] as const;
/** The felt he hatched on stays behind him. */
export function drawCushion(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  const pic = sprite(CUSHION);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(38,18,10,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 74, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pic) ctx.drawImage(pic, ...CUSHION_BOX);
  ctx.restore();
}

