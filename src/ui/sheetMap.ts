/**
 * The Map: an expedition. The next destination is pinned on top with the whole route under it;
 * below, the climb itself: one diorama card per place, from the riverbank up to the stars.
 */
import { CRYSTALS, getTier, TIERS } from '../data/catalog';
import { TRAITS, type TraitDef } from '../data/traits';
import {
  crackWorth, masteryProgress, PRESTIGE_TIER, RARITY_MULT, rarityOdds, SHARD_BONUS,
} from '../game/balance';
import { drawGeodePreview } from '../render/geodeRenderer';
import { spriteUrl } from '../render/sprites';
import { formatNum, INK, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity } from '../shared/types';
import { glow, rays, sparkle, spriteImg } from './art';
import { button, el, pop } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import {
  checkIcon, coinIcon, lockIcon, mapIcon, pinIcon, shardIcon, starIcon, toIcon, traitIcon,
} from './icons';
import { bar, divider } from './kit';
import './map.css';

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];
/** The sky over each place (the data accents are meant for rocks; some are too pale for a sky). */
const SKY = ['#4fbf7a', '#e8920c', '#ef7a3c', '#c04be8', '#28b4ee', '#f4551f', '#e9b414', '#7c55f0'];
const ALL_TRAITS = Object.values(TRAITS);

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
    fresh ? `<b>New here</b> ${fresh.name} rocks` : 'Special rocks'
  }</span></p>`;
}

/** The geode that is dug at a place, as a little badge on its island. */
function geodeBadge(ctx: SheetContext, tier: number, starCount: number, locked: boolean): HTMLCanvasElement {
  return ctx.canvas('jm-geode', (c, time, w, h) => {
    drawGeodePreview(c, tier, w / 2, h / 2 + 1, Math.min(w, h) * 0.46, starCount, time + tier, { locked });
  });
}

/** Which side of its card a place's island stands on. */
const side = (tier: number): 'left' | 'right' => (tier % 2 === 1 ? 'right' : 'left');

/** A stretch of trail from the card above down to this one. */
function road(tier: number, walked: boolean): HTMLElement {
  const b = side(tier) === 'right' ? 70 : 30;
  const a = tier === TIERS.length ? 50 : 100 - b;
  const d = `M${a} 0C${a} 65 ${b} 35 ${b} 100`;
  return el(
    'div', `jm-road${walked ? ' is-walked' : ''}`,
    `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path class="bed" d="${d}" vector-effect="non-scaling-stroke"/><path class="line" d="${d}" vector-effect="non-scaling-stroke"/></svg>`,
  );
}

export const mapSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;

  const travel = (tier: number): void => {
    if (!engine.selectTier(tier)) return;
    sound.ui('tap');
    ctx.refresh();
    const node = ctx.find(`map-node-${tier}`);
    if (node) {
      pop(node, 1.04);
      ctx.sparkle(node.querySelector('.jm-isle') ?? node, [getTier(tier).accent, '#FFF4DC', '#FFD23F']);
    }
  };

  const unlock = (price: number, node: HTMLElement): void => {
    if (engine.state().coins < (engine.costs().nextTier ?? price) || !engine.unlockNextTier()) {
      ctx.denied(node);
      return;
    }
    ctx.refresh();
  };

  /** At a glance: where to next, and how close. */
  const destination = (): HTMLElement => {
    const s = engine.state();
    const price = engine.costs().nextTier;
    const done = price === null || s.unlockedTier >= TIERS.length;
    const tier = done ? TIERS.length : s.unlockedTier + 1;
    const t = getTier(tier);
    const can = !done && s.coins >= price;
    const box = el('div', `jm-dest${can ? ' is-ready' : ''}`);
    box.style.setProperty('--sky', SKY[tier - 1]!);
    const words = el('div', 'jm-dest-words');
    if (done) {
      const have = TIERS.reduce((n, x) => n + masteryProgress(s.tierCracks[x.tier - 1] ?? 0).stars, 0);
      words.innerHTML = `<small>The whole map is yours</small><h3>Master every place</h3>`;
      words.append(bar(have / (TIERS.length * 5), { tone: 'gold', label: `${have} / ${TIERS.length * 5} stars` }).node);
    } else {
      const fresh = traitsAt(tier).find((x) => x.place === tier);
      words.innerHTML = `<small>${can ? 'Ready to explore!' : 'Next destination'}${
        can ? '' : `<em> · ${formatNum(price - s.coins)} to go</em>`}</small><h3>${t.place}</h3>`;
      if (can) {
        const go = button(
          'btn btn-gold can-buy jm-dest-go', `<span>Unlock</span>${coinIcon()}<span>${formatNum(price)}</span>`,
          undefined, () => unlock(price, go),
        );
        words.append(go);
      } else {
        const ratio = Math.min(1, s.coins / Math.max(1, price));
        words.append(
          bar(ratio, { tone: 'gold', label: `${Math.floor(ratio * 100)}%` }).node,
          el('p', 'jm-dest-need', `${coinIcon()}<span><b>${formatNum(price - s.coins)}</b> more to go</span>`),
        );
      }
      words.append(el(
        'p', 'jm-dest-perk',
        fresh
          ? `${traitIcon(fresh.id)}<span>${fresh.name} rocks appear</span>`
          : `${coinIcon()}<span>Geodes pay ${formatNum(Math.round(t.baseValue / getTier(s.unlockedTier).baseValue * 10) / 10)}x more</span>`,
      ));
    }
    const art = el('div', 'jm-dest-art');
    art.append(el('i', 'jm-dest-rays'), spriteImg(`map/${tier}`, 'jm-dest-pic', mapIcon()));
    if (!done && !can) art.append(el('span', 'jm-dest-lock', lockIcon()));
    box.append(words, art);
    return box;
  };

  /** The whole journey in one line. */
  const route = (): HTMLElement => {
    const s = engine.state();
    const line = el('ol', 'jm-route');
    line.style.setProperty('--done', String((s.unlockedTier - 1) / (TIERS.length - 1)));
    line.setAttribute('aria-label', `${s.unlockedTier} of ${TIERS.length} places open`);
    for (const t of TIERS) {
      const state = t.tier === s.selectedTier ? 'is-here' : t.tier <= s.unlockedTier ? 'is-open'
        : t.tier === s.unlockedTier + 1 ? 'is-next' : 'is-far';
      const li = el('li', state);
      li.title = t.place;
      li.style.setProperty('--sky', SKY[t.tier - 1]!);
      li.append(spriteImg(`map/${t.tier}`, 'jm-route-pic', `<b>${t.tier}</b>`));
      if (state === 'is-here') li.append(el('span', 'jm-route-pin', pinIcon()));
      line.appendChild(li);
    }
    return line;
  };

  const place = (tier: number): HTMLElement => {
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
    const worth = formatNum(crackWorth({
      tier, hammerLevel: s.hammerLevel, stars: unlocked ? prog.stars : 1, globalMult: engine.coinMultiplier(),
    }));

    const card = el(
      'div',
      `jm-place art-${side(tier)}${here ? ' is-here' : ''}${unlocked ? ' is-open' : next ? ' is-next' : ' is-far'}`,
      '', `map-node-${tier}`,
    );
    card.style.setProperty('--sky', SKY[tier - 1]!);
    if (here) card.dataset.focus = '';

    const scene = el('div', 'jm-scene');
    const isle = el('div', 'jm-isle');
    isle.appendChild(
      spriteUrl(`map/${tier}`)
        ? spriteImg(`map/${tier}`, 'jm-art')
        : ctx.canvas('jm-art', (c, time, w, h) => {
            glow(c, w / 2, h / 2, w * 0.5, t.accent, 0.6);
            drawGeodePreview(c, tier, w / 2, h / 2, w * 0.3, prog.stars, time, { locked: far });
          }),
    );
    if (!far) isle.appendChild(geodeBadge(ctx, tier, prog.stars, false));
    if (!unlocked) isle.appendChild(el('span', 'jm-lock', lockIcon()));
    const kicker = here ? 'You are here' : unlocked ? `Stop ${tier}` : next ? 'Next stop' : `Stop ${tier}`;
    const title = el(
      'div', 'jm-title',
      `<small>${here ? pinIcon() : ''}${kicker}</small><h3>${t.place}</h3>` +
        `<p>${far ? 'Undiscovered geode' : t.name}</p>` +
        (unlocked ? stars(prog.stars) : far ? `<span class="jm-price">${lockIcon()}${coinIcon()}<b>${formatNum(t.unlockCost)}</b></span>` : ''),
    );
    scene.append(el('i', 'jm-rays'), isle, title);
    for (let i = 0; i < 3; i++) scene.appendChild(el('i', `jm-twinkle t${i}`));
    card.appendChild(scene);

    if (far) {
      const danger = traitsAt(tier).map((x) => `<i title="${x.name}">${traitIcon(x.id)}</i>`).join('');
      title.insertAdjacentHTML('beforeend', `<span class="jm-far-traits">${danger}</span>`);
      return card;
    }

    const foot = el('div', 'jm-foot');
    foot.innerHTML =
      `<div class="jm-facts">` +
      `<p class="jm-worth">${coinIcon()}<span><b>${worth}</b><small>a geode</small></span></p>` +
      `<p class="jm-found"><span class="jm-dots">${gems}</span><small>${
        unlocked ? `${found}/${t.crystalIds.length} crystals` : `${t.crystalIds.length} crystals`
      }</small></p></div>` +
      traitLine(tier);

    if (unlocked) {
      foot.append(
        prog.next === null
          ? bar(1, { tone: 'gold', label: 'Mastered!' }).node
          : bar(prog.ratio, { tone: 'gold', label: `${formatNum(prog.next - prog.have)} cracks to star ${prog.stars + 1}` }).node,
      );
      if (here) {
        foot.appendChild(el('div', 'jm-status', `${checkIcon()}<span>Digging here</span>`));
      } else {
        foot.appendChild(button('btn btn-green jm-go', 'Travel here', undefined, () => travel(tier)));
        card.addEventListener('click', () => travel(tier));
      }
    } else {
      const price = engine.costs().nextTier ?? t.unlockCost;
      const can = s.coins >= price;
      const buy = button(
        `btn ${can ? 'btn-gold can-buy' : 'btn-slate'} jm-go`,
        `<span>Unlock</span>${coinIcon()}<span>${formatNum(price)}</span>`,
        undefined,
        () => unlock(price, buy),
      );
      foot.append(
        bar(s.coins / Math.max(1, price), { tone: 'gold', label: `${formatNum(Math.min(s.coins, price))} / ${formatNum(price)}` }).node,
        buy,
      );
      card.addEventListener('click', () => {
        if (engine.state().coins < price) ctx.denied(buy);
      });
    }
    card.appendChild(foot);
    return card;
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
    return gate;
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
        engine.prestigeInfo().shards, next !== null && s.coins >= next, s.hammerLevel, engine.coinMultiplier()].join('|');
    },
    render(root) {
      const s = engine.state();
      root.classList.add('is-split', 'jm-body');
      const headBox = el('div', 'jm-top');
      headBox.append(destination(), route());

      const scroller = el('div', 'scroller jm-scroll');
      scroller.dataset.scroll = '';
      const list = el('ol', 'jm-journey');
      const backdrop = spriteUrl('map/backdrop');
      if (backdrop) list.style.setProperty('--backdrop', `url("${backdrop}")`);
      const top = el('li', 'jm-stop is-summit');
      top.appendChild(summit());
      list.appendChild(top);
      // highest first: the player climbs the page
      for (let tier = TIERS.length; tier >= 1; tier--) {
        const li = el('li', 'jm-stop');
        const above = tier === TIERS.length ? engine.prestigeInfo().unlocked : tier + 1 <= s.unlockedTier;
        li.append(road(tier, above), place(tier));
        list.appendChild(li);
      }
      scroller.append(list, rarityGuide(), rockGuide());
      root.append(headBox, scroller);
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
