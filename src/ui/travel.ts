/**
 * Getting there. The first time a place that was just bought is entered the interface lifts away, the camera flies through
 * the clouds into the island, the scenery slides in, the place's name is stamped in its own colours and
 * the first rock drops; then three tiles say what the place brings. A tap jumps to the tiles, the next one goes on.
 * Every later trip is one quick swoosh of cloud.
 * Everything here moves by transform and opacity in CSS; the script only keeps the time.
 */
import { getTier, TIERS } from '../data/catalog';
import { placeLook } from '../render/bgPlace';
import { addLayer } from '../render/layers';
import { spriteUrl } from '../render/sprites';
import { dressFlight, fetchClouds, flyingIsle } from './clouds';
import { el, reducedMotion, type UiContext } from './dom';
import { placeFacts } from './placeFacts';
import './travel.css';

/** The sky over each place (the data accents are meant for rocks; some are too pale for a sky). */
const SKIES = ['#4fbf7a', '#e8920c', '#ef7a3c', '#c04be8', '#28b4ee', '#f4551f', '#e9b414', '#7c55f0', '#12b0b4'];
export const placeSky = (tier: number): string => SKIES[tier - 1] ?? getTier(tier).accent;

/** One cloud picture for the Map and the flight: a drawing, so it is sharp at every size. */
const CLOUD = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><defs>
<linearGradient id="a" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="112"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f3fbff"/><stop offset="1" stop-color="#b9dcf0"/></linearGradient>
<radialGradient id="b"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<g fill="url(#a)"><circle cx="48" cy="80" r="28"/><circle cx="84" cy="56" r="36"/><circle cx="130" cy="46" r="40"/><circle cx="172" cy="66" r="32"/><circle cx="202" cy="84" r="24"/><rect x="24" y="66" width="198" height="44" rx="22"/></g>
<g fill="url(#b)"><circle cx="120" cy="30" r="30"/><circle cx="76" cy="44" r="24"/><circle cx="168" cy="52" r="20"/></g></svg>`,
)}")`;
if (typeof document !== 'undefined') document.documentElement.style.setProperty('--cloud', CLOUD);

/** This place was reached and its facts were told to the end. */
const arrivalTip = (tier: number): string => `arrive-${tier}`;
/** This place was bought and is new: until `arrivalTip` follows, its arrival is still owed, also after the app was closed. */
const owedTip = (tier: number): string => `bought-${tier}`;

/** The beats of an arrival in ms; travel.css counts on the same ones. */
const BEAT = { cover: 710, name: 955, drop: 1330, land: 1580, tell: 1700 };
/** From the first tile on: the last one has landed after 0.4 s, then there is time to read. */
const READ = 4400;
/** The name and the tiles are gone before the interface comes back over their place. */
const LEAVE = { back: 170, end: 470 };
/** A second tap of the same impatience does not wipe the tiles away unread. */
const TAP_REST = 350;
/** How askew the name comes in: 7 degrees, as in tv-stamp. */
const TILT = (7 * Math.PI) / 180;
const SWOOSH = { cover: 230, end: 620 };
const CALM = { cover: 30, back: 400, read: 3200, end: 400 };

interface Hooks {
  /** Something bigger has the screen, or is about to: the trip waits for it. */
  busy(): boolean;
  closeSheets(): void;
  rock(): { x: number; y: number; r: number };
  insets(): { safeTop: number; safeBottom: number };
}

export interface Travel {
  /** A place was chosen: set off as soon as the screen is free. */
  go(tier: number): void;
  /** A place was bought. Its arrival is owed until it has been shown to the end. */
  bought(tier: number): void;
  /** After loading a save: shows an arrival that was cut short. */
  resume(): void;
  update(): void;
  cancel(): void;
  readonly active: boolean;
}

export function createTravel(ui: UiContext, hooks: Hooks): Travel {
  const { engine, sound, root } = ui;
  let waiting: number | null = null;
  let node: HTMLElement | null = null;
  let timers: number[] = [];
  /** The rock waits above the clouds until its beat. */
  let rockAloft = false;
  addLayer({ takesStage: () => rockAloft });
  window.setTimeout(fetchClouds, 9000);

  const at = (ms: number, fn: () => void): void => {
    timers.push(window.setTimeout(fn, ms));
  };

  /** Lets the rock on the bench fall in from the top once more. */
  const drop = (): void => {
    if (!rockAloft) return;
    rockAloft = false;
    const view = engine.view();
    if (view.phase === 'IDLE' && !view.split) view.geode.spawnedAt = view.time;
  };

  const stopTimers = (): void => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };

  const finish = (): void => {
    stopTimers();
    drop();
    root.classList.remove('tv-away');
    ui.lock('travel', false);
    window.removeEventListener('keydown', onKey, true);
    node?.remove();
    node = null;
  };

  const clouds = (n: number): string => Array.from({ length: n }, (_, i) => `<i class="tv-cloud c${i}"></i>`).join('');

  const show = (cls: string, html: string, tier: number): HTMLElement => {
    const box = el('div', `tv ${cls}`, html, 'arrival');
    const look = placeLook(tier);
    box.style.setProperty('--sky', placeSky(tier));
    box.style.setProperty('--top', look.fallback[0]);
    box.style.setProperty('--mid', look.fallback[1]);
    box.style.setProperty('--glow', `rgb(${look.light})`);
    dressFlight(box, tier);
    // under the header and the dock, over the stage: they lift off it and come back over it
    root.prepend(box);
    node = box;
    return box;
  };

  const title = (tier: number): string => {
    const t = getTier(tier);
    return `<div class="tv-name"><small>Stop ${tier} of ${TIERS.length}</small><h2 data-name="${t.place}"><span>${t.place}</span></h2><p>Home of the ${t.name}</p></div>`;
  };

  const facts = (tier: number): string =>
    `<div class="tv-facts rf-chips">${placeFacts(engine, tier).map((c) => `<span class="rf-chip"><i>${c.icon}</i><b>${c.word}</b></span>`).join('')}</div>`;

  /** A tap on an arrival: first to the tiles, then on to the bench. */
  let onTap: (() => void) | null = null;
  const onKey = (ev: KeyboardEvent): void => {
    if (!['Space', 'Enter', 'Escape'].includes(ev.code)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (!ev.repeat) onTap?.();
  };
  const listen = (box: HTMLElement): void => {
    box.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      onTap?.();
    });
    window.addEventListener('keydown', onKey, true);
  };

  /** The arrival was seen to its end: only now it is no longer owed. */
  const leave = (tier: number, back: number, end: number): void => {
    stopTimers();
    onTap = null;
    engine.markTip(arrivalTip(tier));
    node?.classList.add('is-over');
    at(back, () => {
      root.classList.remove('tv-away');
      ui.lock('travel', false);
    });
    at(end, finish);
  };

  const swoosh = (tier: number): void => {
    ui.lock('travel', true);
    show('is-swoosh', `<i class="tv-veil"></i>${clouds(6)}`, tier);
    root.append(node!); // a quick trip passes in front of everything
    hooks.closeSheets();
    at(SWOOSH.cover, () => ui.lock('travel', false));
    at(SWOOSH.end, finish);
  };

  const calm = (tier: number): void => {
    ui.lock('travel', true);
    show('is-calm', '<i class="tv-veil"></i>', tier);
    hooks.closeSheets();
    at(CALM.cover, () => {
      ui.lock('travel', false);
      node?.classList.add('is-over');
    });
    at(CALM.back, finish);
  };

  /** The arrival without motion: one still page with the island, the name and the tiles, which fades to the bench. */
  const calmArrive = (tier: number): void => {
    ui.lock('travel', true);
    const isle = spriteUrl(`map/${tier}`);
    const box = show(
      'is-calm is-first',
      `<i class="tv-veil"></i>${isle ? `<img class="tv-isle" alt="" src="${isle}">` : ''}${title(tier)}${facts(tier)}<span class="tv-skip">Tap to go on</span>`,
      tier,
    );
    placeName();
    hooks.closeSheets();
    const go = (): void => leave(tier, 0, CALM.end);
    at(TAP_REST, () => { onTap = go; });
    at(CALM.read, go);
    listen(box);
  };

  /** The name stands between the top edge and the rock, or in the middle where there is no such room. */
  function placeName(): void {
    if (!node) return;
    const rock = hooks.rock();
    const { safeTop, safeBottom } = hooks.insets();
    const roof = rock.y - rock.r;
    node.style.setProperty('--roof', `${Math.round(roof)}px`);
    node.style.setProperty('--rock-x', `${Math.round(rock.x)}px`);
    node.style.setProperty('--floor', `${Math.round(rock.y + rock.r * 0.86)}px`);
    node.style.setProperty('--rock-r', `${Math.round(rock.r)}px`);
    node.style.setProperty('--bank-top', `${Math.round(safeTop)}px`);
    node.style.setProperty('--bank-bottom', `${Math.round(safeBottom)}px`);
    if (roof < 128) node.classList.add('is-mid');
    // it is stamped down from as large as there is room for, askew and with its rim: never cut at the sides
    const name = node.querySelector<HTMLElement>('.tv-name h2 span');
    if (!name) return;
    const [w, h] = [name.offsetWidth + 10, name.offsetHeight + 10];
    const room = (node.offsetWidth - 8) / Math.max(1, w * Math.cos(TILT) + h * Math.sin(TILT));
    node.style.setProperty('--from', Math.min(1.6, room).toFixed(3));
  }

  const arrive = (tier: number): void => {
    ui.lock('travel', true);
    // it sets off from the island that was tapped, where that is still on the screen
    const tapped = root.querySelector(`[data-testid="map-node-${tier}"] .jp-art`)?.getBoundingClientRect();
    const isle = flyingIsle(tier);
    const box = show(
      'is-first',
      `<div class="tv-air"><i class="tv-sun"></i>${isle ? `<img class="tv-isle" alt="" src="${isle}">` : ''}</div>` +
        `<i class="tv-bank is-top"></i><i class="tv-bank is-bottom"></i>${clouds(10)}<i class="tv-fog"></i>` +
        `<i class="tv-wall is-left"></i><i class="tv-wall is-right"></i>` +
        `${title(tier)}${facts(tier)}<div class="tv-dust">${'<i></i>'.repeat(8)}</div><span class="tv-skip">Tap to skip</span>`,
      tier,
    );
    const flyer = box.querySelector<HTMLElement>('.tv-isle');
    if (tapped?.width && flyer) {
      const home = box.getBoundingClientRect();
      const zoom = home.width / Math.max(1, box.offsetWidth);
      box.style.setProperty('--from-x', `${Math.round((tapped.left + tapped.width / 2 - home.left - home.width / 2) / zoom)}px`);
      box.style.setProperty('--from-y', `${Math.round((tapped.top + tapped.height / 2 - home.top - home.height * 0.45) / zoom)}px`);
      box.style.setProperty('--from-s', (tapped.width / zoom / Math.max(1, flyer.offsetWidth)).toFixed(3));
    }
    placeName();
    const go = (): void => leave(tier, LEAVE.back, LEAVE.end);
    const tell = (): void => {
      stopTimers();
      drop();
      box.classList.add('is-told');
      box.querySelector('.tv-skip')!.textContent = 'Tap to go on';
      onTap = null;
      at(TAP_REST, () => { onTap = go; });
      // nothing is struck behind the tiles; the rock has come to rest by then
      at(TAP_REST, () => ui.lock('travel', true));
      at(READ, go);
    };
    onTap = () => {
      box.classList.add('is-quick');
      ui.lock('travel', false);
      tell();
      at(BEAT.land - BEAT.drop, () => box.classList.add('is-landed'));
    };
    listen(box);
    root.classList.add('tv-away');
    hooks.closeSheets();
    rockAloft = true;
    at(BEAT.cover, () => ui.lock('travel', false)); // the scenery sets off behind the cloud
    // the swell takes a good second to open on its chord, and that belongs to the name
    at(Math.max(0, BEAT.name - 1050), () => sound.ui('arrival'));
    at(BEAT.drop, drop);
    at(BEAT.land, () => box.classList.add('is-landed'));
    at(BEAT.tell, tell);
  };

  /** Riverbank, where everyone starts, and places an older save already knows are never bought anew: they get the short trip. */
  const owed = (tier: number): boolean => {
    const { tips } = engine.state();
    return tips.includes(owedTip(tier)) && !tips.includes(arrivalTip(tier));
  };

  const start = (tier: number): void => {
    if (node) finish();
    const first = owed(tier);
    if (reducedMotion()) (first ? calmArrive : calm)(tier);
    else (first ? arrive : swoosh)(tier);
  };

  return {
    go(tier) {
      waiting = tier;
      this.update();
    },
    update() {
      if (waiting === null) return;
      if (hooks.busy()) return;
      const tier = waiting;
      waiting = null;
      if (tier === engine.state().selectedTier) start(tier);
    },
    cancel() {
      waiting = null;
      if (node) finish();
    },
    bought(tier) {
      // (bought again after a prestige it is no new place)
      if (!(engine.state().tierCracks[tier - 1]! > 0)) engine.markTip(owedTip(tier));
    },
    resume() {
      const { selectedTier } = engine.state();
      if (owed(selectedTier)) waiting = selectedTier;
    },
    get active() { return node !== null; },
  };
}
