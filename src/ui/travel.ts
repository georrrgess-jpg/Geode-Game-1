/**
 * Getting there. The first time a place is entered the interface lifts away, the camera flies through
 * the clouds into the island, the scenery slides in, the place's name is stamped in its own colours and
 * the first rock drops; a tap skips it. Every later trip is one quick swoosh of cloud.
 * Everything here moves by transform and opacity in CSS; the script only keeps the time.
 */
import { getTier, TIERS } from '../data/catalog';
import { placeLook } from '../render/bgPlace';
import { addLayer } from '../render/layers';
import { spriteUrl } from '../render/sprites';
import { el, reducedMotion, type UiContext } from './dom';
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

export const arrivalTip = (tier: number): string => `arrive-${tier}`;

/** The beats of an arrival in ms; travel.css counts on the same ones. */
const BEAT = { cover: 710, name: 955, drop: 1330, land: 1580, back: 1840, end: 2140 };
const SWOOSH = { cover: 230, end: 620 };
const CALM = { cover: 30, back: 400, end: 1500 };

interface Hooks {
  /** Something bigger has the screen, or is about to: the trip waits for it. */
  busy(): boolean;
  closeSheets(): void;
  rock(): { x: number; y: number; r: number };
  insets(): { safeTop: number; safeBottom: number };
}

export interface Travel {
  /** A new place shows its card first: the trip gives it a few frames to take the screen. */
  expectCard(): void;
  /** A place was chosen: set off as soon as the screen is free. */
  go(tier: number): void;
  update(): void;
  cancel(): void;
  readonly active: boolean;
}

export function createTravel(ui: UiContext, hooks: Hooks): Travel {
  const { engine, sound, root } = ui;
  let waiting: number | null = null;
  /** A frame or two for the card of a new place to take the screen first. */
  let patience = 0;
  let node: HTMLElement | null = null;
  let timers: number[] = [];
  /** The rock waits above the clouds until its beat. */
  let rockAloft = false;
  addLayer({ takesStage: () => rockAloft });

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

  const finish = (fade: number): void => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
    drop();
    root.classList.remove('tv-away');
    ui.lock('travel', false);
    const old = node;
    node = null;
    if (!old) return;
    old.classList.add('is-over');
    window.setTimeout(() => old.remove(), fade);
  };

  const clouds = (n: number): string => Array.from({ length: n }, (_, i) => `<i class="tv-cloud c${i}"></i>`).join('');

  const show = (cls: string, html: string, tier: number): HTMLElement => {
    const box = el('div', `tv ${cls}`, html, 'arrival');
    const look = placeLook(tier);
    box.style.setProperty('--sky', placeSky(tier));
    box.style.setProperty('--top', look.fallback[0]);
    box.style.setProperty('--mid', look.fallback[1]);
    box.style.setProperty('--glow', `rgb(${look.light})`);
    // under the header and the dock, over the stage: they lift off it and come back over it
    root.prepend(box);
    node = box;
    return box;
  };

  const title = (tier: number): string => {
    const t = getTier(tier);
    return `<div class="tv-name"><small>Stop ${tier} of ${TIERS.length}</small><h2 data-name="${t.place}"><span>${t.place}</span></h2><p>Home of the ${t.name}</p></div>`;
  };

  const swoosh = (tier: number): void => {
    ui.lock('travel', true);
    show('is-swoosh', `<i class="tv-veil"></i>${clouds(6)}`, tier);
    root.append(node!); // a quick trip passes in front of everything
    hooks.closeSheets();
    at(SWOOSH.cover, () => ui.lock('travel', false));
    at(SWOOSH.end, () => finish(0));
  };

  const calm = (tier: number, first: boolean): void => {
    ui.lock('travel', true);
    show(`is-calm${first ? ' is-first' : ''}`, `<i class="tv-veil"></i>${first ? title(tier) : ''}`, tier);
    placeName();
    hooks.closeSheets();
    at(CALM.cover, () => {
      ui.lock('travel', false);
      node?.classList.add('is-open');
    });
    at(first ? CALM.end : CALM.back, () => finish(400));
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
  }

  const arrive = (tier: number): void => {
    ui.lock('travel', true);
    // it sets off from the island that was tapped, where that is still on the screen
    const tapped = root.querySelector(`[data-testid="map-node-${tier}"] .jp-art`)?.getBoundingClientRect();
    const isle = spriteUrl(`map/${tier}`);
    const box = show(
      'is-first',
      `<div class="tv-air"><i class="tv-sun"></i>${isle ? `<img class="tv-isle" alt="" src="${isle}">` : ''}</div>` +
        `<i class="tv-bank is-top"></i><i class="tv-bank is-bottom"></i>${clouds(10)}<i class="tv-fog"></i>` +
        `<i class="tv-wall is-left"></i><i class="tv-wall is-right"></i>` +
        `${title(tier)}<div class="tv-dust">${'<i></i>'.repeat(8)}</div><span class="tv-skip">Tap to skip</span>`,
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
    box.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      if (node === box) finish(220);
    });
    root.classList.add('tv-away');
    hooks.closeSheets();
    rockAloft = true;
    at(BEAT.cover, () => ui.lock('travel', false)); // the scenery sets off behind the cloud
    // the swell takes a good second to open on its chord, and that belongs to the name
    at(Math.max(0, BEAT.name - 1050), () => sound.ui('arrival'));
    at(BEAT.drop, drop);
    at(BEAT.land, () => box.classList.add('is-landed'));
    at(BEAT.back, () => {
      root.classList.remove('tv-away');
      box.classList.add('is-over');
    });
    at(BEAT.end, () => finish(0));
  };

  const start = (tier: number): void => {
    if (node) finish(0);
    const tip = arrivalTip(tier);
    const first = !engine.state().tips.includes(tip);
    if (first) engine.markTip(tip);
    if (reducedMotion()) calm(tier, first);
    else if (first) arrive(tier);
    else swoosh(tier);
  };

  return {
    expectCard() {
      patience = 3;
    },
    go(tier) {
      waiting = tier;
      this.update();
    },
    update() {
      if (waiting === null) return;
      if (hooks.busy()) {
        patience = 0;
        return;
      }
      if (patience > 0) {
        patience--;
        return;
      }
      const tier = waiting;
      waiting = null;
      if (tier === engine.state().selectedTier) start(tier);
    },
    cancel() {
      waiting = null;
      if (node) finish(0);
    },
    get active() { return node !== null; },
  };
}
