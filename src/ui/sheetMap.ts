/** The Map: a climb through eight places, from the riverbank up to the stars, with prestige at the top. */
import { CRYSTALS, getTier, TIERS } from '../data/catalog';
import {
  crackWorth, masteryProgress, PRESTIGE_TIER, RARITY_MULT, rarityOdds, SHARD_BONUS,
} from '../game/balance';
import { drawGeodePreview } from '../render/geodeRenderer';
import { spriteUrl } from '../render/sprites';
import { formatNum, INK, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity } from '../shared/types';
import { glow, sparkle, spriteImg } from './art';
import { button, el, pop } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import { checkIcon, coinIcon, lockIcon, mapIcon, shardIcon, starIcon, toIcon } from './icons';
import './map.css';

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];

const pinSvg = `<svg class="ico" viewBox="0 0 24 30" aria-hidden="true"><path d="M12 1.500C6 1.500 2 5.700 2 11c0 7 10 17 10 17s10-10 10-17c0-5.300-4-9.500-10-9.500z" fill="#FF5D4D" stroke="#1E1B2E" stroke-width="2.400" stroke-linejoin="round"/><circle cx="12" cy="11" r="4" fill="#FFF4DC" stroke="#1E1B2E" stroke-width="1.600"/></svg>`;

const stars = (n: number): string =>
  `<span class="jm-stars" aria-label="${n} of 5 mastery stars">${Array.from({ length: 5 }, (_, i) => starIcon('', i >= n)).join('')}</span>`;

/** The geode that is dug at a place, as a little badge on its island. */
function badge(ctx: SheetContext, tier: number, starCount: number, locked: boolean): HTMLCanvasElement {
  return ctx.canvas('jm-geode', (c, time, w, h) => {
    drawGeodePreview(c, tier, w / 2, h / 2 + 1, Math.min(w, h) * 0.46, starCount, time + tier, { locked });
  });
}

/** A stretch of trail from the island above down to this one. */
function road(toLeft: boolean, fromMiddle: boolean, walked: boolean): HTMLElement {
  const b = toLeft ? 24 : 76;
  const a = fromMiddle ? 50 : 100 - b;
  const d = `M${a} 0C${a} 62 ${b} 38 ${b} 100`;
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

  /** Pinned to the top: how far to the next place. */
  const nextUp = (): HTMLElement => {
    const s = engine.state();
    const price = engine.costs().nextTier;
    if (price === null || s.unlockedTier >= TIERS.length) {
      return el('div', 'jm-next', `<div class="jm-next-main"><h3>Every place is open</h3><p>Master each one for five stars</p></div>`);
    }
    const t = getTier(s.unlockedTier + 1);
    const can = s.coins >= price;
    const box = el('div', `jm-next${can ? ' is-ready' : ''}`);
    box.append(
      spriteImg(`map/${t.tier}`, 'jm-next-pic', lockIcon()),
      el('div', 'jm-next-main',
        `<h3>Next: ${t.place}</h3><span class="jm-meter"><i style="width:${Math.min(100, (s.coins / Math.max(1, price)) * 100)}%"></i></span>` +
          `<p>${can ? 'Ready to unlock!' : `${coinIcon()}<span>${formatNum(price - s.coins)} more to go</span>`}</p>`),
    );
    return box;
  };

  const place = (tier: number): HTMLElement => {
    const s = engine.state();
    const t = getTier(tier);
    const unlocked = tier <= s.unlockedTier;
    const here = tier === s.selectedTier;
    const next = tier === s.unlockedTier + 1;
    const left = tier % 2 === 1;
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
      'div', `jm-place${here ? ' is-here' : ''}${unlocked ? ' is-open' : next ? ' is-next' : ' is-far'}`, '', `map-node-${tier}`,
    );
    card.style.setProperty('--accent', t.accent);
    if (here) card.dataset.focus = '';

    const isle = el('div', 'jm-isle');
    isle.appendChild(
      spriteUrl(`map/${tier}`)
        ? spriteImg(`map/${tier}`, 'jm-art')
        : ctx.canvas('jm-art', (c, time, w, h) => {
            glow(c, w / 2, h / 2, w * 0.5, t.accent, 0.6);
            drawGeodePreview(c, tier, w / 2, h / 2, w * 0.3, prog.stars, time, { locked: !unlocked && !next });
          }),
    );
    isle.appendChild(badge(ctx, tier, prog.stars, !unlocked && !next));
    if (here) isle.append(el('span', 'jm-pin', pinSvg), el('span', 'jm-here', 'You are here'));
    if (!unlocked) {
      isle.appendChild(el('span', 'jm-lock', lockIcon()));
      for (let i = 0; i < 3; i++) isle.appendChild(el('i', `jm-twinkle t${i}`));
    }

    const info = el(
      'div', 'jm-info',
      `<h3>${t.place}</h3>` +
        `<p class="jm-geodename">${unlocked || next ? t.name : 'Undiscovered geode'}</p>` +
        `<p class="jm-worth">${coinIcon()}<span><b>${worth}</b> a geode</span></p>` +
        (unlocked
          ? `${stars(prog.stars)}<p class="jm-found"><span class="jm-dots">${gems}</span><span>${found}/${t.crystalIds.length}</span></p>` +
            (prog.next === null
              ? '<small>Mastered!</small>'
              : `<span class="jm-meter is-star"><i style="width:${prog.ratio * 100}%"></i></span><small>${formatNum(prog.next - prog.have)} cracks to star ${prog.stars + 1}</small>`)
          : `<p class="jm-found"><span class="jm-dots">${gems}</span><span>${t.crystalIds.length} crystals</span></p>`),
    );
    card.append(...(left ? [isle, info] : [info, isle]));

    if (unlocked && !here) {
      info.appendChild(button('btn btn-green jm-go', 'Travel here', undefined, () => travel(tier)));
      card.addEventListener('click', () => travel(tier));
    } else if (next) {
      const price = engine.costs().nextTier ?? t.unlockCost;
      const can = s.coins >= price;
      const buy = button(
        `btn ${can ? 'btn-gold can-buy' : 'btn-slate'} jm-go`,
        `<span>Unlock</span>${coinIcon()}<span>${formatNum(price)}</span>`,
        undefined,
        () => unlock(price, buy),
      );
      info.append(
        el('div', 'jm-save', `<span class="jm-meter"><i style="width:${Math.min(100, (s.coins / Math.max(1, price)) * 100)}%"></i></span><small>${formatNum(Math.min(s.coins, price))} / ${formatNum(price)}</small>`),
        buy,
      );
      card.addEventListener('click', () => {
        if (engine.state().coins < price) ctx.denied(buy);
      });
    } else if (!unlocked) {
      info.appendChild(el('div', 'jm-status is-price', `${lockIcon()}<span>${coinIcon()}${formatNum(t.unlockCost)}</span>`));
    } else {
      info.appendChild(el('div', 'jm-status is-active', `${checkIcon()}<span>Digging here</span>`));
    }
    return card;
  };

  const rarityGuide = (): HTMLElement => {
    const s = engine.state();
    const odds = rarityOdds(s.luckLevel, s.equippedHammer);
    const guide = el('div', 'jm-guide', '<h3>Rarity shows on the shell</h3>');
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

  const summit = (): HTMLElement => {
    const info = engine.prestigeInfo();
    const gate = button(
      `gate jm-gate${info.eligible ? ' is-ready' : ''}${info.unlocked ? '' : ' is-locked'}`,
      `<span class="gate-ico">${shardIcon()}</span><span class="gate-text"><b>Starlight Prestige</b><small>${
        info.eligible
          ? `+${formatNum(info.shards)} Star Shards waiting`
          : info.unlocked ? 'Earn more coins for your next shard' : `Reach ${getTier(PRESTIGE_TIER).place} to unlock`
      }</small><em>+${Math.round(SHARD_BONUS * 100)}% coins forever per shard</em></span>${info.unlocked ? toIcon('gate-go') : lockIcon('gate-go')}`,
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
      const list = el('ol', 'jm-journey');
      const backdrop = spriteUrl('map/backdrop');
      if (backdrop) list.style.backgroundImage = `url("${backdrop}")`;
      const top = el('li', 'jm-stop is-summit');
      top.appendChild(summit());
      list.appendChild(top);
      // highest first: the player climbs the page
      for (let tier = TIERS.length; tier >= 1; tier--) {
        const left = tier % 2 === 1;
        const li = el('li', `jm-stop ${left ? 'is-left' : 'is-right'}`);
        const above = tier === TIERS.length ? engine.prestigeInfo().unlocked : tier + 1 <= s.unlockedTier;
        li.append(road(left, tier === TIERS.length, above), place(tier));
        list.appendChild(li);
      }
      root.append(nextUp(), list, rarityGuide());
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
      const card = el('div', `prestige-card${info.eligible ? ' is-ready' : ''}`);
      card.appendChild(
        ctx.canvas('prestige-art', (c, time, w, h) => {
          const cx = w / 2;
          const cy = h / 2;
          const R = Math.min(w, h) * 0.36;
          glow(c, cx, cy, R * 1.6, info.eligible ? '#FFE16E' : '#AA96E6', info.eligible ? 0.85 : 0.5);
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
            c.fillStyle = info.eligible ? (i % 2 ? '#F59E0B' : '#FFE680') : i % 2 ? '#7C6BB0' : '#B9A9E8';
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
            sparkle(c, cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 1.1, 4 + 3 * Math.abs(Math.sin(time * 3 + i)), '#FFFDF0');
          }
        }),
      );
      card.appendChild(
        info.unlocked
          ? el('div', 'prestige-shards', `<b>+${formatNum(info.shards)}</b><span>Star Shards waiting</span>`)
          : el('div', 'prestige-shards is-locked', `<b>${lockIcon()}</b><span>Unlock ${getTier(PRESTIGE_TIER).place} first</span>`),
      );
      card.appendChild(
        el(
          'div', 'prestige-mult',
          `<span><small>Coins now</small><b>×${info.multiplier.toFixed(1)}</b></span>${toIcon('to')}<span><small>After</small><b>×${info.nextMultiplier.toFixed(1)}</b></span>`,
        ),
      );
      const ratio = info.unlocked ? Math.min(1, s.lifetimeCoins / Math.max(1, info.nextShardAt)) : s.unlockedTier / PRESTIGE_TIER;
      card.appendChild(
        el(
          'div', 'prestige-progress',
          `<span class="meter gold"><i style="width:${ratio * 100}%"></i></span><small>${
            info.unlocked
              ? `Next shard at ${formatNum(info.nextShardAt)} coins earned in total`
              : `${s.unlockedTier} of ${PRESTIGE_TIER} places unlocked`
          }</small>`,
        ),
      );
      root.appendChild(card);
      root.appendChild(
        el(
          'div', 'keep-reset',
          '<div class="keep"><h4>You keep</h4><p>Gems, hammers, crystals, shelf bonuses, stars and your level</p></div>' +
            '<div class="lose"><h4>Starts over</h4><p>Coins, Power, Fortune, Buddy and the places on your map</p></div>',
        ),
      );
      const go = button('btn btn-gold btn-big prestige-go', `${starIcon()}<span>Prestige</span>`, 'prestige-go', () => {
        if (!engine.prestige()) ctx.denied(go);
      });
      go.disabled = !info.eligible;
      root.appendChild(go);
      root.appendChild(
        button('btn btn-slate back-btn', 'Back to the map', undefined, () => ctx.open('map')),
      );
    },
  };
};
