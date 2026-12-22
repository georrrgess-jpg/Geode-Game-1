/** The Map: a winding journey through eight places, with prestige at the end of the road. */
import { CRYSTALS, getTier, TIERS } from '../data/catalog';
import {
  masteryMult, masteryProgress, PRESTIGE_TIER, RARITY_MULT, rarityOdds, SHARD_BONUS,
} from '../game/balance';
import { drawGeodePreview } from '../render/geodeRenderer';
import { formatNum, INK, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity } from '../shared/types';
import { glow, sparkle } from './art';
import { button, el, pop } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import { checkIcon, coinIcon, lockIcon, mapIcon, shardIcon, starIcon, toIcon } from './icons';

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];

const pinSvg = `<svg class="ico" viewBox="0 0 24 30" aria-hidden="true"><path d="M12 1.500C6 1.500 2 5.700 2 11c0 7 10 17 10 17s10-10 10-17c0-5.300-4-9.500-10-9.500z" fill="#FF5D4D" stroke="#1E1B2E" stroke-width="2.400" stroke-linejoin="round"/><circle cx="12" cy="11" r="4" fill="#FFF4DC" stroke="#1E1B2E" stroke-width="1.600"/></svg>`;

const stars = (n: number): string =>
  `<span class="stars" aria-label="${n} of 5 mastery stars">${Array.from({ length: 5 }, (_, i) => starIcon('', i >= n)).join('')}</span>`;

/** A round window onto the place, with its geode sitting in it. */
function medallion(ctx: SheetContext, tier: number, starCount: number, known: boolean, locked: boolean): HTMLCanvasElement {
  const t = getTier(tier);
  return ctx.canvas('place-art', (c, time, w, h) => {
    const r = Math.min(w, h) / 2 - 3;
    const cx = w / 2;
    const cy = h / 2;
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    const sky = c.createLinearGradient(0, cy - r, 0, cy + r);
    sky.addColorStop(0, known ? t.accent : '#5A5478');
    sky.addColorStop(0.62, known ? t.shell : '#38334F');
    sky.addColorStop(1, '#1E1B2E');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    glow(c, cx, cy - r * 0.35, r * 1.1, '#FFF6D6', known ? 0.55 : 0.18);
    // two layers of hills, shaped a little differently for every place
    for (let layer = 0; layer < 2; layer++) {
      c.fillStyle = layer ? 'rgba(20,14,36,0.55)' : 'rgba(20,14,36,0.3)';
      c.beginPath();
      c.moveTo(cx - r, cy + r);
      for (let i = 0; i <= 8; i++) {
        const x = cx - r + (i / 8) * r * 2;
        const y = cy + r * (0.18 + layer * 0.3) - Math.abs(Math.sin(i * (tier * 0.73 + layer) + tier)) * r * (layer ? 0.18 : 0.42);
        c.lineTo(x, y);
      }
      c.lineTo(cx + r, cy + r);
      c.fill();
    }
    drawGeodePreview(c, tier, cx, cy + r * 0.14, r * 0.64, starCount, time + tier, { locked });
    c.restore();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = known ? '#FFD77A' : '#8E86AE';
    c.beginPath();
    c.arc(cx, cy, r - 3, 0, Math.PI * 2);
    c.stroke();
    if (known && starCount >= 5) sparkle(c, cx + r * 0.7, cy - r * 0.7, 7 + Math.sin(time * 4) * 2, '#FFFDF0');
  });
}

/** A dashed stretch of road from the previous stop's medallion to this one. */
function road(fromLeft: boolean, walked: boolean): HTMLElement {
  const a = fromLeft ? 13 : 87;
  const b = 100 - a;
  const d = `M${a} 0C${a} 62 ${b} 38 ${b} 100`;
  return el(
    'div', `road${walked ? ' is-walked' : ''}`,
    `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path class="road-bed" d="${d}" vector-effect="non-scaling-stroke"/><path class="road-line" d="${d}" vector-effect="non-scaling-stroke"/></svg>`,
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
      ctx.sparkle(node.querySelector('.place-art') ?? node, [getTier(tier).accent, '#FFF4DC', '#FFD23F']);
    }
  };

  const rarityGuide = (): HTMLElement => {
    const s = engine.state();
    const odds = rarityOdds(s.luckLevel, s.equippedHammer);
    const guide = el('div', 'rarity-guide', '<h3>Rarity shows on the shell</h3>');
    const row = el('div', 'rarity-row');
    for (const r of RARITIES) {
      const pct = odds[r] * 100;
      const cell = el('div', 'rarity-cell');
      cell.style.setProperty('--rar', RARITY_COLOR[r]);
      cell.append(
        ctx.canvas('rarity-art', (c, time, w, h) => {
          const opts = { rarity: r, locked: false };
          drawGeodePreview(c, s.selectedTier, w / 2, h / 2 + 2, Math.min(w, h) * 0.42, 1, time, opts);
        }),
        el('b', '', RARITY_LABEL[r]),
        el('span', 'rarity-pay', `${coinIcon()}×${RARITY_MULT[r]}`),
        el('small', '', `${pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)}%`),
      );
      row.appendChild(cell);
    }
    guide.appendChild(row);
    return guide;
  };

  return {
    title: 'Map',
    icon: mapIcon(),
    wallet: () => `${coinIcon()}<span>${formatNum(engine.state().coins)}</span>`,
    signature() {
      const s = engine.state();
      const next = engine.costs().nextTier;
      const prog = next === null ? 1 : Math.floor(Math.min(1, s.coins / next) * 50);
      return [s.unlockedTier, s.selectedTier, s.luckLevel, s.equippedHammer, s.tierCracks.join(), prog,
        engine.prestigeInfo().shards, next !== null && s.coins >= next].join('|');
    },
    render(root) {
      const s = engine.state();
      const costs = engine.costs();
      root.appendChild(rarityGuide());
      const list = el('ol', 'journey');
      for (const t of TIERS) {
        const unlocked = t.tier <= s.unlockedTier;
        const here = t.tier === s.selectedTier;
        const next = t.tier === s.unlockedTier + 1;
        const left = t.tier % 2 === 1;
        const prog = masteryProgress(s.tierCracks[t.tier - 1] ?? 0);
        const li = el('li', `stop ${left ? 'is-left' : 'is-right'}`);
        if (t.tier > 1) li.appendChild(road(!left, unlocked));
        const card = el(
          'div',
          `place${here ? ' is-here' : ''}${unlocked ? ' is-open' : next ? ' is-next' : ' is-far'}`,
          '', `map-node-${t.tier}`,
        );
        card.style.setProperty('--accent', t.accent);
        if (here) card.dataset.focus = '';
        const art = el('div', 'place-pic');
        art.appendChild(medallion(ctx, t.tier, prog.stars, unlocked || next, !unlocked && !next));
        if (here) art.appendChild(el('span', 'pin', pinSvg));
        const found = t.crystalIds.filter((id) => (s.discovered[id] ?? 0) > 0).length;
        const gems = t.crystalIds
          .map((id) => {
            const c = CRYSTALS.find((x) => x.id === id)!;
            const have = (s.discovered[id] ?? 0) > 0;
            return `<i class="${have ? 'is-found' : ''}" style="--c:${c.color};--rar:${RARITY_COLOR[c.rarity]}"></i>`;
          })
          .join('');
        const worth = formatNum(Math.round(t.baseValue * (unlocked ? masteryMult(prog.stars) : 1)));
        const info = el(
          'div', 'place-info',
          (here ? '<span class="here-tag">You are here</span>' : '') +
            `<h3>${unlocked || next ? t.place : 'Unknown place'}</h3>` +
            `<p class="place-geode">${unlocked || next ? t.name : 'Keep digging to find out'}</p>` +
            `<p class="place-worth">${coinIcon()}<span><b>${worth}</b> a geode</span></p>` +
            (unlocked
              ? `${stars(prog.stars)}<p class="place-found"><span class="dots">${gems}</span><span>${found}/6 crystals</span></p>` +
                (prog.next === null
                  ? '<small>Mastered</small>'
                  : `<span class="meter"><i style="width:${prog.ratio * 100}%"></i></span><small>${prog.next - prog.have} cracks to star ${prog.stars + 1}</small>`)
              : ''),
        );
        card.append(art, info);

        if (unlocked && !here) {
          card.appendChild(button('btn btn-green place-go', 'Travel here', undefined, () => travel(t.tier)));
          card.addEventListener('click', () => travel(t.tier));
        } else if (next) {
          const price = costs.nextTier ?? t.unlockCost;
          const can = s.coins >= price;
          const buy = button(
            `btn ${can ? 'btn-gold can-buy' : 'btn-slate'} place-go`,
            `<span>Unlock</span>${coinIcon()}<span>${formatNum(price)}</span>`,
            undefined,
            () => {
              if (engine.state().coins < (engine.costs().nextTier ?? Infinity) || !engine.unlockNextTier()) {
                ctx.denied(buy);
                return;
              }
              ctx.refresh();
            },
          );
          const pct = Math.min(100, (s.coins / Math.max(1, price)) * 100);
          card.append(
            el('div', 'place-save', `<span class="meter gold"><i style="width:${pct}%"></i></span><small>${formatNum(Math.min(s.coins, price))} / ${formatNum(price)}</small>`),
            buy,
          );
          card.addEventListener('click', () => {
            if (engine.state().coins < price) ctx.denied(buy);
          });
        } else if (!unlocked) {
          card.appendChild(el('div', 'place-locked', `${lockIcon()}<span>${coinIcon()}${formatNum(t.unlockCost)}</span>`));
        } else {
          card.appendChild(el('div', 'place-active', `${checkIcon()}<span>Digging here</span>`));
        }
        li.appendChild(card);
        list.appendChild(li);
      }

      // the end of the road
      const info = engine.prestigeInfo();
      const end = el('li', 'stop is-end');
      end.appendChild(road(TIERS.length % 2 === 1, info.unlocked));
      const gate = button(
        `gate${info.eligible ? ' is-ready' : ''}${info.unlocked ? '' : ' is-locked'}`,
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
      end.appendChild(gate);
      list.appendChild(end);
      root.appendChild(list);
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
