/**
 * The Map: islands that float in the sky, one over the other, from the riverbank up. A dotted road joins
 * them and lights up as far as the player has come; the stretch to the next place fills with the savings.
 */
import { CRYSTALS, getTier, TIERS } from '../data/catalog';
import { TRAITS, type TraitDef } from '../data/traits';
import {
  crackWorth, expertShare, masteryProgress, PRESTIGE_TIER, RARITY_MULT, rarityOdds, SHARD_BONUS,
} from '../game/balance';
import { placeLook } from '../render/bgPlace';
import { drawGeodePreview } from '../render/geodeRenderer';
import { spriteUrl } from '../render/sprites';
import { formatNum, INK, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity } from '../shared/types';
import { glow, rays, sparkle, spriteImg } from './art';
import { button, el } from './dom';
import type { SheetFactory } from './drawers';
import {
  checkIcon, coinIcon, lockIcon, mapIcon, pinIcon, shardIcon, starIcon, toIcon, traitIcon,
} from './icons';
import { bar, divider } from './kit';
import { titanLine, titanSign } from '../titan/uiEntry';
import { placeSky } from './travel';
import './map.css';

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];
const ALL_TRAITS = Object.values(TRAITS);

/** How full the savings look: a square root, so the first coins already move the bar and the road. */
const saved = (coins: number, price: number): number => Math.sqrt(Math.min(1, coins / Math.max(1, price)));

const traitsAt = (tier: number): TraitDef[] => ALL_TRAITS.filter((t) => tier >= t.place);

const stars = (n: number): string =>
  `<span class="jm-stars" aria-label="${n} of 5 mastery stars">${Array.from({ length: 5 }, (_, i) => starIcon('', i >= n)).join('')}</span>`;

/** The special rocks that turn up at a place, with the newcomer named. */
function traitLine(tier: number): string {
  const here = traitsAt(tier);
  if (!here.length) return '';
  const fresh = here.find((t) => t.place === tier);
  const icons = here.map((t) => `<i title="${t.name}">${traitIcon(t.id)}</i>`).join('');
  return `<p class="jm-traits${fresh ? ' is-new' : ''}">${icons}<span>${
    fresh ? `<b>New</b> ${fresh.name} rocks` : 'Special rocks'
  }</span></p>`;
}

/** Where a place's island stands: left, right, or (the one you are at) in the middle. */
const lane = (tier: number, here: boolean): number => (here ? 50 : tier % 2 === 1 ? 72 : 28);

/** Dots of the road on either side of an island. */
const HALF = 7;
const curve = (a: number, b: number, c: number, d: number, t: number): number => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

/**
 * The road through one stop: in from the place below at the bottom middle, past the island, out at the
 * top middle. `lit` is how far along the whole road the player has come, counted in dots.
 */
function road(tier: number, x: number, lit: number, down: boolean): HTMLElement {
  const first = (tier - 1) * HALF * 2;
  let html = '';
  for (let i = 0; i < HALF * 2; i++) {
    if (i < HALF && !down) continue;
    const t = ((i % HALF) + 0.5) / HALF;
    const [px, py] = i < HALF
      ? [curve(50, 50, x, x, t), curve(100, 80, 86, 62, t)]
      : [curve(x, x, 50, 50, t), curve(62, 34, 24, 0, t)];
    const n = first + i;
    html += `<i class="${n < lit ? 'on' : ''}${n === Math.ceil(lit) - 1 ? ' is-head' : ''}" style="left:${px.toFixed(1)}%;top:${py.toFixed(1)}%"></i>`;
  }
  return el('div', 'jm-road', html);
}

/** The pin that stands on the current place. */
const PIN = `<span class="jm-pin" aria-hidden="true"><svg viewBox="0 0 48 66"><defs><linearGradient id="jm-pin-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a86"/><stop offset=".55" stop-color="#ee3b46"/><stop offset="1" stop-color="#a8122c"/></linearGradient></defs><path d="M24 63C20 51 4 41 4 23.500a20 20 0 1 1 40 0C44 41 28 51 24 63z" fill="url(#jm-pin-fill)" stroke="#2b1a14" stroke-width="3.500" stroke-linejoin="round"/><circle cx="24" cy="23.500" r="9.500" fill="#fff6dc" stroke="#2b1a14" stroke-width="3"/><path d="M10.500 19c1.500-5.500 5.500-9 10.500-10" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.500" stroke-linecap="round"/></svg></span>`;

export const mapSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let near: IntersectionObserver | null = null;

  const travel = (tier: number): void => {
    if (engine.selectTier(tier)) sound.ui('tap'); // the trip closes the Map itself
  };

  const unlock = (price: number, node: HTMLElement): void => {
    if (engine.state().coins < (engine.costs().nextTier ?? price) || !engine.unlockNextTier()) {
      ctx.denied(node);
      return;
    }
    ctx.refresh();
  };

  /** The expedition bar: how far you are, what comes next and how close it is. */
  const compass = (): HTMLElement => {
    const s = engine.state();
    const price = engine.costs().nextTier;
    const done = price === null || s.unlockedTier >= TIERS.length;
    const tier = done ? TIERS.length : s.unlockedTier + 1;
    const t = getTier(tier);
    const can = !done && s.coins >= price;
    const box = el('div', `jm-dest${can ? ' is-ready' : ''}`);
    box.style.setProperty('--sky', placeSky(tier));

    const art = el('div', 'jm-dest-art');
    art.append(spriteImg(`map/${tier}`, 'jm-dest-pic', mapIcon()));
    if (!done && !can) art.append(el('span', 'jm-dest-lock', lockIcon()));

    const words = el('div', 'jm-dest-words');
    if (done) {
      const have = TIERS.reduce((n, x) => n + masteryProgress(s.tierCracks[x.tier - 1] ?? 0).stars, 0);
      words.innerHTML = `<small>The whole map is yours</small><h3>Master every place</h3>`;
      words.append(bar(have / (TIERS.length * 5), { tone: 'gold', label: `${have} / ${TIERS.length * 5} stars` }).node);
    } else {
      words.innerHTML = `<small>${can ? 'Ready to explore' : `Next stop ${tier} of ${TIERS.length}`}</small><h3>${t.place}</h3>`;
      if (!can) {
        words.append(bar(saved(s.coins, price), { tone: 'gold', label: `${formatNum(s.coins)} of ${formatNum(price)}` }).node);
      }
    }
    box.append(art, words);
    if (can) {
      const go = button(
        'btn btn-gold can-buy jm-dest-go', `<span>Unlock</span><span class="jm-cost">${coinIcon()}${formatNum(price)}</span>`,
        undefined, () => unlock(price, go),
      );
      box.append(go);
    }
    return box;
  };

  /** The signpost beside an island. */
  const sign = (tier: number): HTMLElement => {
    const s = engine.state();
    const t = getTier(tier);
    const unlocked = tier <= s.unlockedTier;
    const here = tier === s.selectedTier;
    const next = tier === s.unlockedTier + 1;
    const far = !unlocked && !next;
    const prog = masteryProgress(s.tierCracks[tier - 1] ?? 0);
    const found = t.crystalIds.filter((id) => (s.discovered[id] ?? 0) > 0).length;
    const gems = t.crystalIds
      .map((id) => {
        const c = CRYSTALS.find((x) => x.id === id)!;
        const have = (s.discovered[id] ?? 0) > 0;
        return `<i class="${have ? 'is-found' : ''}" style="--c:${c.color};--rar:${RARITY_COLOR[c.rarity]}"></i>`;
      })
      .join('');
    // what one crack there would pay with the upgrades held now
    const best = { tier: s.unlockedTier, stars: masteryProgress(s.tierCracks[s.unlockedTier - 1] ?? 0).stars };
    const worth = formatNum(crackWorth({
      tier, hammerLevel: s.hammerLevel, stars: unlocked ? prog.stars : 1, globalMult: engine.coinMultiplier(), best,
    }));

    const board = el('div', 'jm-sign');
    const kicker = here ? 'You are here' : next ? 'Next stop' : `Stop ${tier}`;
    board.innerHTML = `<small class="jm-kicker">${here ? pinIcon() : ''}${kicker}</small><h3>${t.place}</h3>`;

    if (far) {
      const danger = traitsAt(tier).map((x) => `<i title="${x.name}">${traitIcon(x.id)}</i>`).join('');
      board.insertAdjacentHTML(
        'beforeend',
        `<span class="jm-price">${lockIcon()}${coinIcon()}<b>${formatNum(t.unlockCost)}</b></span>` +
          (danger ? `<span class="jm-far-traits">${danger}</span>` : ''),
      );
      return board;
    }

    board.insertAdjacentHTML(
      'beforeend',
      (unlocked ? stars(prog.stars) : '') +
        `<div class="jm-facts"><p class="jm-worth">${coinIcon()}<span><b>${worth}</b><small>a geode</small></span></p>` +
        `<p class="jm-found"><span class="jm-dots">${gems}</span><small>${
          unlocked ? `${found}/${t.crystalIds.length} crystals` : `${t.crystalIds.length} crystals`
        }</small></p></div>` +
        (tier < s.unlockedTier ? `<p class="jm-expert">Pays ${Math.round(expertShare(tier, prog.stars, best) * 100)}% of your best place</p>` : '') +
        (here || next ? traitLine(tier) : ''),
    );

    if (unlocked) {
      board.append(
        prog.next === null
          ? bar(1, { tone: 'gold', label: 'Mastered!' }).node
          : bar(prog.ratio, { tone: 'gold', label: `${formatNum(prog.next - prog.have)} to star ${prog.stars + 1}` }).node,
      );
      const titan = titanLine(engine, tier);
      if (titan) board.append(titan);
      board.appendChild(
        here
          ? el('div', 'jm-status', `${checkIcon()}<span>Digging here</span>`)
          : button('btn btn-green jm-go', 'Travel here', undefined, () => travel(tier)),
      );
    } else {
      const price = engine.costs().nextTier ?? t.unlockCost;
      const can = s.coins >= price;
      const buy = button(
        `btn ${can ? 'btn-gold can-buy' : 'btn-wait'} jm-go`,
        `<span>Unlock</span><span class="jm-cost">${coinIcon()}${formatNum(price)}</span>`,
        undefined,
        () => unlock(price, buy),
      );
      buy.style.setProperty('--p', String(s.coins / Math.max(1, price)));
      board.append(
        bar(saved(s.coins, price), { tone: 'gold', label: can ? 'Ready!' : `${formatNum(price - s.coins)} to go` }).node,
        buy,
      );
    }
    return board;
  };

  /** How far along the road the player is, in dots: past the newest island, then as far as the savings reach. */
  const reach = (): number => {
    const s = engine.state();
    const price = engine.costs().nextTier;
    const ahead = price === null ? 1 : saved(s.coins, price);
    return (s.unlockedTier - 1) * HALF * 2 + HALF + ahead * HALF * 2;
  };

  const place = (tier: number): HTMLElement => {
    const s = engine.state();
    const t = getTier(tier);
    const unlocked = tier <= s.unlockedTier;
    const here = tier === s.selectedTier;
    const next = tier === s.unlockedTier + 1;
    const far = !unlocked && !next;
    const x = lane(tier, here);

    const stop = el(
      'li',
      `jm-stop ${here ? 'is-here' : x < 50 ? 'art-left' : 'art-right'}${unlocked ? ' is-open' : next ? ' is-next' : ' is-far'}`,
      '', `map-node-${tier}`,
    );
    stop.style.setProperty('--sky', placeSky(tier));
    stop.style.setProperty('--up', tier < TIERS.length ? placeSky(tier + 1) : '#123f63');
    stop.style.setProperty('--down', placeSky(Math.max(1, tier - 1)));
    stop.style.setProperty('--glow', `rgb(${placeLook(tier).light})`);
    if (here) stop.dataset.focus = '';

    stop.append(el('i', 'jm-land'), road(tier, x, reach(), tier > 1), el('i', 'jm-puff p0'), el('i', 'jm-puff p1'));

    const isle = el('div', 'jm-isle');
    isle.append(el('i', 'jm-ground'), el('i', 'jm-shade'));
    if (here || next) isle.append(el('i', 'jm-rays'));
    const art = el('div', 'jm-bob');
    art.appendChild(
      spriteUrl(`map/${tier}`)
        ? spriteImg(`map/${tier}`, 'jm-art')
        : ctx.canvas('jm-art', (c, time, w, h) => {
            glow(c, w / 2, h / 2, w * 0.5, t.accent, 0.6);
            drawGeodePreview(c, tier, w / 2, h / 2, w * 0.3, 1, time, { locked: far });
          }),
    );
    if (here) art.insertAdjacentHTML('beforeend', PIN);
    isle.append(art);
    if (!here) isle.append(el('span', 'jm-stone', unlocked ? `<b>${tier}</b>` : lockIcon()));
    isle.append(el('i', 'jm-puff p2'));
    if (far) isle.append(el('i', 'jm-puff p3'), el('i', 'jm-puff p4'));
    if (here || next) for (let i = 0; i < 3; i++) isle.appendChild(el('i', `jm-twinkle t${i}`));
    stop.append(isle, sign(tier));

    if (unlocked && !here) stop.addEventListener('click', () => travel(tier));
    if (next) {
      stop.addEventListener('click', () => {
        const price = engine.costs().nextTier ?? t.unlockCost;
        const buy = stop.querySelector<HTMLElement>('.jm-go');
        if (buy && engine.state().coins < price) ctx.denied(buy);
      });
    }
    return stop;
  };

  const rarityGuide = (): HTMLElement => {
    const s = engine.state();
    const odds = rarityOdds(s.luckLevel, s.equippedHammer);
    const guide = el('div', 'jm-guide');
    guide.appendChild(divider('Rarity on the shell'));
    const row = el('div', 'jm-guide-row');
    for (const r of RARITIES) {
      const pct = odds[r] * 100;
      const cell = el('div', 'jm-cell');
      cell.style.setProperty('--rar', RARITY_COLOR[r]);
      cell.append(
        ctx.canvas('jm-cell-art', (c, time, w, h) => {
          drawGeodePreview(c, s.selectedTier, w / 2, h / 2 + 2, Math.min(w, h) * 0.42, 1, time, { rarity: r, locked: false });
        }),
        el('b', '', RARITY_LABEL[r]),
        el('span', 'jm-pay', `${coinIcon()}×${RARITY_MULT[r]}`),
        el('small', '', `${pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)}%`),
      );
      row.appendChild(cell);
    }
    guide.appendChild(row);
    return guide;
  };

  const rockGuide = (): HTMLElement => {
    const s = engine.state();
    const guide = el('div', 'jm-guide');
    guide.appendChild(divider('Special rocks'));
    const list = el('ul', 'jm-rocks');
    for (const t of ALL_TRAITS) {
      const open = s.unlockedTier >= t.place;
      list.appendChild(el(
        'li', open ? '' : 'is-locked',
        `<span class="kit-medal is-sm">${traitIcon(t.id)}</span><span><b>${t.name}</b><small>${t.rule}</small></span>` +
          `<em>${open ? 'In play' : `${lockIcon()}${getTier(t.place).place}`}</em>`,
      ));
    }
    guide.appendChild(list);
    return guide;
  };

  const summit = (): HTMLElement => {
    const info = engine.prestigeInfo();
    const stop = el('li', 'jm-summit');
    stop.style.setProperty('--sky', placeSky(TIERS.length));
    const gate = button(
      `jm-gate${info.eligible ? ' is-ready' : ''}${info.unlocked ? '' : ' is-locked'}`,
      `<span class="jm-gate-star"><i></i>${shardIcon()}</span><span class="jm-gate-text"><small>The summit</small><b>Starlight Prestige</b><em>${
        info.eligible
          ? `+${formatNum(info.shards)} Star Shards waiting`
          : info.unlocked ? 'Earn more for your next shard' : `Reach ${getTier(PRESTIGE_TIER).place} to unlock`
      }</em><span>+${Math.round(SHARD_BONUS * 100)}% coins forever per shard</span></span>${info.unlocked ? toIcon('jm-gate-go') : lockIcon('jm-gate-go')}`,
      'prestige-btn',
      () => {
        sound.ui('tap');
        ctx.open('prestige');
      },
    );
    stop.appendChild(gate);
    return stop;
  };

  return {
    title: 'Map',
    icon: mapIcon(),
    wallet: () => `${coinIcon()}<span>${formatNum(engine.state().coins)}</span>`,
    signature() {
      const s = engine.state();
      const next = engine.costs().nextTier;
      const prog = next === null ? 1 : Math.floor(Math.min(1, s.coins / next) * 100);
      return [s.unlockedTier, s.selectedTier, s.luckLevel, s.equippedHammer, s.tierCracks.join(), prog,
        engine.prestigeInfo().shards, next !== null && s.coins >= next, s.hammerLevel, engine.coinMultiplier(), titanSign(engine)].join('|');
    },
    render(root) {
      root.classList.add('is-split', 'jm-body');
      const headBox = el('div', 'jm-top');
      headBox.append(compass());

      const scroller = el('div', 'scroller jm-scroll');
      scroller.dataset.scroll = '';
      const world = el('ol', 'jm-world');
      world.appendChild(summit());
      // highest first: the player climbs the page
      for (let tier = TIERS.length; tier >= 1; tier--) world.appendChild(place(tier));
      const foot = el('li', 'jm-start', '<span>The journey starts here</span>');
      foot.style.setProperty('--sky', placeSky(1));
      world.appendChild(foot);
      scroller.append(world, rarityGuide(), rockGuide());
      root.append(headBox, scroller);
      // only the islands in view move; the browser tells which, so scrolling reads no layout
      near?.disconnect();
      const stops = world.querySelectorAll('.jm-stop, .jm-summit');
      if (typeof IntersectionObserver === 'function') {
        near = new IntersectionObserver((seen) => {
          for (const e of seen) e.target.classList.toggle('is-near', e.isIntersecting);
        }, { root: scroller, rootMargin: '60px 0px' });
        stops.forEach((n) => near!.observe(n));
      } else stops.forEach((n) => n.classList.add('is-near'));
    },
  };
};

export const prestigeSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  return {
    title: 'Prestige',
    icon: shardIcon(),
    wallet: () => `${shardIcon()}<span>${formatNum(engine.state().totalShards)}</span>`,
    signature() {
      const s = engine.state();
      const i = engine.prestigeInfo();
      return [i.unlocked, i.eligible, i.shards, i.totalShards, s.unlockedTier, Math.floor(s.lifetimeCoins / 1000)].join('|');
    },
    render(root) {
      const info = engine.prestigeInfo();
      const s = engine.state();
      const card = el('div', `pr-sky${info.eligible ? ' is-ready' : ''}`);
      card.appendChild(
        ctx.canvas('pr-art', (c, time, w, h) => {
          const cx = w / 2;
          const cy = h / 2;
          const R = Math.min(w, h) * 0.34;
          for (let i = 0; i < 28; i++) {
            const x = ((i * 97) % 101) / 101 * w;
            const y = ((i * 53) % 89) / 89 * h;
            sparkle(c, x, y, 1.5 + 2.5 * Math.abs(Math.sin(time * 1.3 + i)), 'rgba(220,255,245,0.75)');
          }
          rays(c, cx, cy, R * 2.5, 16, time * 0.14, info.eligible ? '#FFE16E' : '#7FD6C8', 0.4);
          glow(c, cx, cy, R * 1.6, info.eligible ? '#FFE16E' : '#7FD6C8', info.eligible ? 0.85 : 0.5);
          c.save();
          c.translate(cx, cy + Math.sin(time * 1.7) * 3);
          c.rotate(Math.sin(time * 0.8) * 0.12);
          c.lineJoin = 'round';
          const pt = (i: number): [number, number] => {
            const a = -Math.PI / 2 + (i * Math.PI) / 5;
            const r = i % 2 === 0 ? R : R * 0.48;
            return [Math.cos(a) * r, Math.sin(a) * r];
          };
          for (let i = 0; i < 10; i++) {
            c.fillStyle = info.eligible ? (i % 2 ? '#F59E0B' : '#FFE680') : i % 2 ? '#3E8A84' : '#A6DCD2';
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(...pt(i));
            c.lineTo(...pt(i + 1));
            c.fill();
          }
          c.strokeStyle = INK;
          c.lineWidth = 3.5;
          c.beginPath();
          for (let i = 0; i < 10; i++) c.lineTo(...pt(i));
          c.closePath();
          c.stroke();
          c.restore();
          for (let i = 0; i < 6; i++) {
            const a = time * 0.9 + (i / 6) * Math.PI * 2;
            sparkle(c, cx + Math.cos(a) * R * 1.4, cy + Math.sin(a) * R * 1.1, 4 + 3 * Math.abs(Math.sin(time * 3 + i)), '#FFFDF0');
          }
        }),
      );
      card.appendChild(
        info.unlocked
          ? el('div', 'pr-shards', `<b>+${formatNum(info.shards)}</b><span>Star Shards waiting</span>`)
          : el('div', 'pr-shards is-locked', `<b>${lockIcon()}</b><span>Unlock ${getTier(PRESTIGE_TIER).place} first</span>`),
      );
      root.appendChild(card);
      root.appendChild(
        el(
          'div', 'pr-mult',
          `<span><small>Coins now</small><b>×${info.multiplier.toFixed(1)}</b></span>${toIcon('to')}<span class="is-after"><small>After Prestige</small><b>×${info.nextMultiplier.toFixed(1)}</b></span>`,
        ),
      );
      const ratio = info.unlocked ? Math.min(1, s.lifetimeCoins / Math.max(1, info.nextShardAt)) : s.unlockedTier / PRESTIGE_TIER;
      const progress = el('div', 'pr-progress');
      progress.append(
        bar(ratio, { tone: 'violet', label: `${Math.floor(ratio * 100)}%` }).node,
        el('small', '', info.unlocked
          ? `Next shard at ${formatNum(info.nextShardAt)} coins earned in total`
          : `${s.unlockedTier} of ${PRESTIGE_TIER} places unlocked`),
      );
      root.appendChild(progress);
      root.appendChild(
        el(
          'div', 'pr-keep',
          `<div class="keep">${checkIcon()}<h4>You keep</h4><p>Gems, hammers, crystals, shelf bonuses, stars and your level</p></div>` +
            `<div class="lose">${toIcon()}<h4>Starts over</h4><p>Coins, Power, Fortune, Buddy and the places on your map</p></div>`,
        ),
      );
      const foot = el('div', 'pr-foot');
      const go = button('btn btn-gold btn-big pr-go', `${starIcon()}<span>Prestige</span>`, 'prestige-go', () => {
        if (!engine.prestige()) ctx.denied(go);
      });
      go.disabled = !info.eligible;
      foot.append(go, button('btn btn-slate pr-back', 'Back to the map', undefined, () => ctx.open('map')));
      root.appendChild(foot);
    },
  };
};
