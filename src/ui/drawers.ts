/** Bottom-sheet drawers: Crystal Shelf, Hammer Shop, Geode Tiers, Settings and Prestige. */
import { CRYSTALS, getTier, HAMMERS, TIERS } from '../data/catalog';
import {
  HAMMER_LOOK_LEVELS, hammerLookForLevel, hammerValueMult, masteryMult, masteryProgress, PRESTIGE_TIER,
  rarityOdds, SHARD_BONUS, SHELF_BONUS, SHELF_GEMS,
} from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { EquippedHammer, HammerVisual, Rarity } from '../shared/types';
import { animate, burst, button, centreIn, el, pop, shake, type Painter, type UiContext } from './dom';
import {
  checkIcon, closeIcon, coinIcon, gearIcon, geodeIcon, gemIcon, hammerIcon, lockIcon, noteIcon, shelfIcon,
  shopIcon, soundOffIcon, soundOnIcon, starIcon, targetIcon, toIcon,
} from './icons';

export type DrawerKind = 'shelf' | 'shop' | 'tiers' | 'settings' | 'prestige';

export interface Drawers {
  open(kind: DrawerKind, opts?: { tier?: number; fromKeyboard?: boolean }): void;
  close(): void;
  readonly kind: DrawerKind | null;
  /** Re-render the open sheet when the state it shows has changed. */
  update(): void;
}

const TITLES: Record<DrawerKind, [string, string]> = {
  shelf: ['Crystal Shelf', shelfIcon()],
  shop: ['Hammer Shop', shopIcon()],
  tiers: ['Geode Tiers', geodeIcon()],
  settings: ['Settings', gearIcon()],
  prestige: ['Prestige', starIcon()],
};

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];
const RESET_ARM_MS = 3000;

export function createDrawers(layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext): Drawers {
  const { engine, sound } = ui;
  let current: DrawerKind | null = null;
  let wrap: HTMLElement | null = null;
  let body: HTMLElement | null = null;
  let wallet: HTMLElement | null = null;
  let signature = '';
  let shelfTab = 1;
  let resetArmedUntil = 0;
  let stops: Array<() => void> = [];
  let opener: HTMLElement | null = null;

  const paint = (canvas: HTMLCanvasElement, painter: Painter): void => {
    stops.push(ui.art.add(canvas, painter));
  };
  const art = (cls: string, painter: Painter): HTMLCanvasElement => {
    const c = el('canvas', cls);
    paint(c, painter);
    return c;
  };
  const stopArt = (): void => {
    stops.forEach((f) => f());
    stops = [];
  };

  const denied = (node: Element): void => {
    shake(node);
    sound.ui('denied');
  };
  const sparkleAt = (node: Element, colors: string[]): void => {
    const c = centreIn(ui.root, node);
    burst(fxLayer, c.x, c.y, colors, 16, 56);
  };

  const claimable = (tier: number): boolean => {
    const s = engine.state();
    return !s.shelfClaimed.includes(tier) && getTier(tier).crystalIds.every((id) => (s.discovered[id] ?? 0) > 0);
  };
  const foundIn = (tier: number): number => {
    const s = engine.state();
    return getTier(tier).crystalIds.filter((id) => (s.discovered[id] ?? 0) > 0).length;
  };

  // ---------------------------------------------------------------- shelf
  const renderShelf = (root: HTMLElement): void => {
    const s = engine.state();
    const tabs = el('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    for (const t of TIERS) {
      const locked = t.tier > s.unlockedTier;
      const n = foundIn(t.tier);
      const tab = button(
        `tab${t.tier === shelfTab ? ' is-active' : ''}${n === 6 ? ' is-full' : ''}`,
        `<span class="tab-gem" style="--c:${t.accent}">${locked ? lockIcon() : t.tier}</span><span class="tab-count">${n}/6</span>` +
          (claimable(t.tier) ? '<i class="dot"></i>' : ''),
        `shelf-tab-${t.tier}`,
        () => {
          if (shelfTab === t.tier) return;
          shelfTab = t.tier;
          sound.ui('tick');
          signature = '';
          update();
        },
      );
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(t.tier === shelfTab));
      tab.setAttribute('aria-label', `Tier ${t.tier} ${t.name}, ${n} of 6 found`);
      tabs.appendChild(tab);
    }

    const tier = getTier(shelfTab);
    const found = foundIn(shelfTab);
    const cabinet = el('div', 'cabinet');
    cabinet.style.setProperty('--accent', tier.accent);
    cabinet.appendChild(el('div', 'cabinet-title', `<span>${tier.name}</span><b>${found}/6</b>`));
    const grid = el('div', 'pedestals');
    const crystals = CRYSTALS.filter((c) => c.tier === shelfTab).sort((a, b) => a.slot - b.slot);
    crystals.forEach((c, i) => {
      const count = s.discovered[c.id] ?? 0;
      const have = count > 0;
      let spin = 0;
      let now = 0;
      const ped = button(`pedestal${have ? '' : ' is-locked'}`, '', 'pedestal', () => {
        if (!have) {
          denied(ped);
          return;
        }
        spin = now + 0.6;
        sound.ui('claim');
        sparkleAt(ped, [RARITY_COLOR[c.rarity], '#FFFFFF', c.color]);
      });
      ped.style.setProperty('--rar', RARITY_COLOR[c.rarity]);
      ped.style.setProperty('--i', String(i));
      ped.appendChild(
        art('ped-art', (ctx, time, w, h) => {
          now = time;
          const left = Math.max(0, spin - time) / 0.6;
          ctx.translate(w / 2, h / 2 + (have ? Math.sin(time * 1.8 + i) * 2 - Math.sin(left * Math.PI) * 6 : 2));
          if (left > 0) ctx.scale(Math.cos(left * Math.PI * 4) * 0.35 + 0.65, 1 + Math.sin(left * Math.PI) * 0.15);
          drawCrystal(ctx, c, 0, 0, Math.min(w, h) * 0.96, time, { locked: !have, glow: have });
        }),
      );
      ped.appendChild(el('span', 'ped-velvet'));
      ped.appendChild(el('span', 'ped-name', have ? c.name : '? ? ?'));
      ped.appendChild(
        el('span', 'ped-tag', `${RARITY_LABEL[c.rarity]}${have ? ` <em>×${formatNum(count)}</em>` : ''}`),
      );
      grid.appendChild(ped);
    });
    cabinet.appendChild(grid);

    const claimed = s.shelfClaimed.includes(shelfTab);
    const ready = claimable(shelfTab);
    const bar = el('div', `claim-bar${ready ? ' is-ready' : ''}${claimed ? ' is-claimed' : ''}`);
    bar.appendChild(
      el(
        'div',
        'claim-info',
        `<strong>${claimed ? 'Set bonus active' : ready ? 'Set complete!' : '6/6 set bonus'}</strong>` +
          `<span class="claim-reward"><b>+${Math.round(SHELF_BONUS * 100)}% coins</b><b>${gemIcon()}${SHELF_GEMS}</b></span>` +
          `<span class="meter"><i style="width:${(found / 6) * 100}%"></i></span>`,
      ),
    );
    const claim = button(
      `btn ${claimed ? 'btn-plain' : 'btn-gold'} claim-btn`,
      claimed ? `${checkIcon()}<span>Claimed</span>` : 'Claim',
      'shelf-claim',
      () => {
        if (engine.claimShelf(shelfTab)) {
          sound.ui('claim');
          update();
        }
      },
    );
    claim.disabled = !ready;
    bar.appendChild(claim);
    root.append(tabs, cabinet, bar);
  };

  // ---------------------------------------------------------------- shop
  const equipButton = (id: EquippedHammer, equipped: boolean): HTMLButtonElement => {
    const b = button(
      `btn ${equipped ? 'btn-plain' : 'btn-emerald'} shop-btn`,
      equipped ? `${checkIcon()}<span>Equipped</span>` : 'Equip',
      undefined,
      () => {
        if (engine.equipHammer(id)) {
          sound.ui('tap');
          update();
          const card = body?.querySelector(`[data-testid="hammer-card-${id}"]`);
          if (card) {
            pop(card, 1.04);
            sparkleAt(card.querySelector('.hammer-art') ?? card, ['#7CF29C', '#FFF4DC', '#FFD23F']);
          }
        }
      },
    );
    b.disabled = equipped;
    return b;
  };

  const hammerArt = (visual: HammerVisual, cls: string, sway: number): HTMLCanvasElement =>
    art(cls, (ctx, time, w, h) => {
      ctx.translate(w / 2, h / 2 + Math.sin(time * 2 + sway) * 1.6);
      ctx.rotate(Math.sin(time * 1.5 + sway) * 0.09);
      drawHammerPreview(ctx, visual, 0, 0, Math.min(w, h) * 0.9, time);
    });

  const renderShop = (root: HTMLElement): void => {
    const s = engine.state();
    const look = hammerLookForLevel(s.hammerLevel);
    const lookIndex = HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === look);
    const standard = el(
      'div', `hammer-card standard${s.equippedHammer === 'standard' ? ' is-equipped' : ''}`, '', 'hammer-card-standard',
    );
    const top = el('div', 'hammer-row');
    const tile = el('div', 'art-tile');
    tile.appendChild(hammerArt(look, 'hammer-art', 0));
    const info = el(
      'div', 'hammer-info',
      `<h3>${HAMMER_LOOK_LEVELS[lookIndex]!.name}</h3><p>Lv.${s.hammerLevel} · ×${hammerValueMult(s.hammerLevel).toFixed(2)} coin value</p>`,
    );
    info.appendChild(equipButton('standard', s.equippedHammer === 'standard'));
    top.append(tile, info);
    const track = el('ol', 'evo-track');
    HAMMER_LOOK_LEVELS.forEach((step, i) => {
      const li = el('li', `evo${i <= lookIndex ? ' is-reached' : ''}${i === lookIndex ? ' is-now' : ''}`);
      li.appendChild(hammerArt(step.visual, 'evo-art', i));
      li.appendChild(el('span', '', `Lv.${step.level}`));
      li.title = step.name;
      track.appendChild(li);
    });
    standard.append(top, track);
    root.appendChild(standard);
    root.appendChild(el('h4', 'section-title', '<span>Special hammers</span>'));

    for (const hm of HAMMERS) {
      const owned = s.ownedHammers.includes(hm.id);
      const equipped = s.equippedHammer === hm.id;
      const card = el(
        'div', `hammer-card special${equipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ''}`, '',
        `hammer-card-${hm.id}`,
      );
      card.style.setProperty('--accent', hm.accent);
      const t = el('div', 'art-tile');
      t.appendChild(hammerArt(hm.id, 'hammer-art', HAMMERS.indexOf(hm) + 1));
      const i = el('div', 'hammer-info', `<h3>${hm.name}</h3><p>${hm.perk}</p>`);
      let action: HTMLButtonElement;
      if (owned) action = equipButton(hm.id, equipped);
      else {
        action = button(
          `btn btn-gem shop-btn${s.gems >= hm.gemCost ? ' can-buy' : ' is-poor'}`,
          `${gemIcon()}<span>${formatNum(hm.gemCost)}</span>`,
          undefined,
          () => {
            if (engine.state().gems < hm.gemCost || !engine.purchaseSpecialHammer(hm.id)) {
              denied(action);
              return;
            }
            update();
          },
        );
        action.setAttribute('aria-label', `Buy ${hm.name} for ${hm.gemCost} gems`);
      }
      i.appendChild(action);
      card.append(t, i);
      root.appendChild(card);
    }
  };

  // ---------------------------------------------------------------- tiers
  const renderTiers = (root: HTMLElement): void => {
    const s = engine.state();
    const odds = rarityOdds(s.luckLevel, s.equippedHammer);
    const panel = el('div', 'odds');
    panel.appendChild(el('div', 'odds-title', `<span>Crystal odds</span><b>Luck Lv.${s.luckLevel}</b>`));
    panel.appendChild(
      el(
        'div', 'odds-grid',
        RARITIES.map((r) => {
          const pct = odds[r] * 100;
          return `<span class="odd" style="--rar:${RARITY_COLOR[r]}"><b>${pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)}%</b><em>${RARITY_LABEL[r]}</em></span>`;
        }).join(''),
      ),
    );
    root.appendChild(panel);

    const costs = engine.costs();
    for (const t of TIERS) {
      const unlocked = t.tier <= s.unlockedTier;
      const selected = t.tier === s.selectedTier;
      const next = t.tier === s.unlockedTier + 1;
      const prog = masteryProgress(s.tierCracks[t.tier - 1] ?? 0);
      const row = el(
        'div', `tier-row${selected ? ' is-selected' : ''}${unlocked ? '' : ' is-locked'}${next ? ' is-next' : ''}`,
        '', `tier-row-${t.tier}`,
      );
      row.style.setProperty('--accent', t.accent);
      const tile = el('div', 'art-tile');
      tile.appendChild(
        art('tier-art', (ctx, time, w, h) => {
          drawGeodePreview(ctx, t.tier, w / 2, h / 2, Math.min(w, h) * 0.4, prog.stars, time + t.tier, {
            locked: !unlocked && !next,
          });
        }),
      );
      const stars = Array.from({ length: 5 }, (_, i) =>
        i < prog.stars && unlocked ? starIcon('on') : starIcon('off', '#B9A586', '#A08C6E'),
      ).join('');
      const info = el(
        'div', 'tier-info',
        `<h3><i>T${t.tier}</i> ${t.name}</h3>` +
          `<p>${coinIcon()}<span>${formatNum(t.baseValue)} base</span>${unlocked && prog.stars > 1 ? `<b>×${masteryMult(prog.stars).toFixed(2)}</b>` : ''}</p>` +
          `<div class="stars">${stars}</div>` +
          (unlocked
            ? `<div class="meter"><i style="width:${prog.ratio * 100}%"></i></div>` +
              `<small>${prog.next === null ? 'Mastered' : `${formatNum(prog.have)} / ${formatNum(prog.next)} cracks`}</small>`
            : ''),
      );
      let action: HTMLElement;
      if (selected) action = el('span', 'tier-badge', `${checkIcon()}<span>Active</span>`);
      else if (unlocked) {
        action = button('btn btn-emerald tier-btn', 'Select', undefined, () => select(t.tier));
        row.addEventListener('click', () => select(t.tier));
      } else if (next) {
        const poor = s.coins < (costs.nextTier ?? t.unlockCost);
        action = button(
          `btn btn-gold tier-btn${poor ? ' is-poor' : ' can-buy'}`,
          `<small>Unlock</small><span>${coinIcon()}${formatNum(costs.nextTier ?? t.unlockCost)}</span>`,
          undefined,
          () => {
            if (engine.state().coins < (engine.costs().nextTier ?? Infinity) || !engine.unlockNextTier()) {
              denied(action);
              return;
            }
            update();
          },
        );
      } else action = el('span', 'tier-lock', lockIcon());
      row.append(tile, info, action);
      root.appendChild(row);
    }
  };

  const select = (tier: number): void => {
    if (engine.selectTier(tier)) {
      sound.ui('tap');
      update();
      const row = body?.querySelector(`[data-testid="tier-row-${tier}"]`);
      if (row) {
        pop(row, 1.04);
        sparkleAt(row.querySelector('.art-tile') ?? row, [getTier(tier).accent, '#FFF4DC', '#FFD23F']);
      }
    }
  };

  // ---------------------------------------------------------------- settings
  const renderSettings = (root: HTMLElement): void => {
    const s = engine.state();
    const toggle = (testid: string, label: string, icon: string, on: boolean, flip: () => void): HTMLButtonElement => {
      const b = button(
        `toggle${on ? ' is-on' : ''}`,
        `<span class="toggle-ico">${icon}</span><span class="toggle-label">${label}</span><span class="switch"><i></i><em>${on ? 'On' : 'Off'}</em></span>`,
        testid,
        () => {
          flip();
          sound.ui('tap');
          update();
        },
      );
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', String(on));
      return b;
    };
    root.append(
      toggle('mute-toggle', 'Sound', s.muted ? soundOffIcon() : soundOnIcon(), !s.muted, () =>
        engine.setOption('muted', !engine.state().muted)),
      toggle('music-toggle', 'Music', noteIcon(), s.music, () => engine.setOption('music', !engine.state().music)),
    );

    const found = Object.values(s.discovered).filter((n) => n > 0).length;
    const stats: Array<[string, string]> = [
      ['Geodes cracked', formatNum(s.totalCracks)],
      ['Lifetime coins', formatNum(s.lifetimeCoins)],
      ['Crystals found', `${found} / ${CRYSTALS.length}`],
      ['Artisan level', formatNum(s.artisanLevel)],
      ['Star Shards', formatNum(s.totalShards)],
      ['Coin boost', `×${engine.coinMultiplier().toFixed(2)}`],
    ];
    root.appendChild(el('h4', 'section-title', '<span>Your record</span>'));
    root.appendChild(el('dl', 'stats', stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')));

    const how: Array<[string, string]> = [
      [targetIcon(), 'Tap CRACK! as the needle crosses the bright centre for bigger rewards.'],
      [hammerIcon(), 'Upgrade your hammer, geodes, luck and auto-chisel from the bottom bar.'],
      [starIcon(), 'Chain Perfect hits to build a streak that multiplies your coins.'],
      [shelfIcon(), 'Find all six crystals of a tier and claim the set on your shelf.'],
    ];
    root.appendChild(el('h4', 'section-title', '<span>How to play</span>'));
    root.appendChild(el('ul', 'howto', how.map(([i, t]) => `<li>${i}<span>${t}</span></li>`).join('')));

    const armed = performance.now() < resetArmedUntil;
    const reset = button(
      `btn btn-danger reset-btn${armed ? ' is-armed' : ''}`,
      armed ? 'Tap again to erase everything' : 'Reset save',
      'reset-btn',
      () => {
        if (performance.now() < resetArmedUntil) {
          resetArmedUntil = 0;
          engine.resetSave();
          close();
          return;
        }
        resetArmedUntil = performance.now() + RESET_ARM_MS;
        sound.ui('denied');
        update();
        const again = body?.querySelector('[data-testid="reset-btn"]');
        if (again) shake(again);
      },
    );
    root.appendChild(reset);
  };

  // ---------------------------------------------------------------- prestige
  const renderPrestige = (root: HTMLElement): void => {
    const info = engine.prestigeInfo();
    const s = engine.state();
    const card = el('div', `prestige-card${info.eligible ? ' is-ready' : ''}`);
    card.appendChild(
      art('prestige-art', (ctx, time, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        const R = Math.min(w, h) * 0.36;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.45);
        g.addColorStop(0, info.eligible ? 'rgba(255,225,110,0.85)' : 'rgba(170,150,230,0.5)');
        g.addColorStop(1, 'rgba(255,225,110,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.translate(cx, cy + Math.sin(time * 1.7) * 3);
        ctx.rotate(Math.sin(time * 0.8) * 0.12);
        ctx.lineJoin = 'round';
        const pt = (i: number): [number, number] => {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = i % 2 === 0 ? R : R * 0.48;
          return [Math.cos(a) * r, Math.sin(a) * r];
        };
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = info.eligible ? (i % 2 ? '#F59E0B' : '#FFE680') : i % 2 ? '#7C6BB0' : '#B9A9E8';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(...pt(i));
          ctx.lineTo(...pt(i + 1));
          ctx.fill();
        }
        ctx.strokeStyle = '#1E1B2E';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) ctx.lineTo(...pt(i));
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = '#FFFDF0';
        for (let i = 0; i < 6; i++) {
          const a = time * 0.9 + (i / 6) * Math.PI * 2;
          const size = 2.2 + 1.6 * Math.abs(Math.sin(time * 3 + i));
          ctx.beginPath();
          ctx.arc(Math.cos(a) * R * 1.25, Math.sin(a) * R * 1.25, size, 0, Math.PI * 2);
          ctx.fill();
        }
      }),
    );
    if (info.unlocked) {
      card.appendChild(el('div', 'prestige-shards', `<b>+${formatNum(info.shards)}</b><span>Star Shards waiting</span>`));
    } else {
      card.appendChild(el('div', 'prestige-shards is-locked', `<b>${lockIcon()}</b><span>Unlock Tier ${PRESTIGE_TIER}: ${getTier(PRESTIGE_TIER).name}</span>`));
    }
    card.appendChild(
      el(
        'div', 'prestige-mult',
        `<span><small>Now</small><b>×${info.multiplier.toFixed(1)}</b></span>${toIcon('to')}<span><small>After</small><b>×${info.nextMultiplier.toFixed(1)}</b></span>`,
      ),
    );
    const ratio = info.unlocked ? Math.min(1, s.lifetimeCoins / Math.max(1, info.nextShardAt)) : s.unlockedTier / PRESTIGE_TIER;
    card.appendChild(
      el(
        'div', 'prestige-progress',
        `<span class="meter"><i style="width:${ratio * 100}%"></i></span><small>${
          info.unlocked
            ? `Next shard at ${formatNum(info.nextShardAt)} lifetime coins`
            : `Tier ${s.unlockedTier} of ${PRESTIGE_TIER} unlocked`
        }</small>`,
      ),
    );
    root.appendChild(card);
    root.appendChild(
      el(
        'div', 'keep-reset',
        `<div class="keep"><h4>You keep</h4><p>Gems, hammers, crystals, shelf bonuses, mastery stars and artisan level</p></div>` +
          `<div class="lose"><h4>Starts over</h4><p>Coins, hammer level, luck, auto-chisel and geode tiers</p></div>`,
      ),
    );
    root.appendChild(el('p', 'fine', `Each Star Shard gives +${Math.round(SHARD_BONUS * 100)}% coins forever.`));
    const go = button('btn btn-gold prestige-go', `${starIcon()}<span>Prestige</span>`, 'prestige-go', () => {
      if (!engine.prestige()) denied(go);
    });
    go.disabled = !info.eligible;
    root.appendChild(go);
  };

  // ---------------------------------------------------------------- shell
  const renderers: Record<DrawerKind, (root: HTMLElement) => void> = {
    shelf: renderShelf, shop: renderShop, tiers: renderTiers, settings: renderSettings, prestige: renderPrestige,
  };

  const computeSignature = (): string => {
    const s = engine.state();
    switch (current) {
      case 'shelf':
        return [shelfTab, s.unlockedTier, s.shelfClaimed.length, Object.values(s.discovered).join()].join('|');
      case 'shop':
        return [s.gems, s.ownedHammers.join(), s.equippedHammer, s.hammerLevel].join('|');
      case 'tiers': {
        const next = engine.costs().nextTier;
        return [s.unlockedTier, s.selectedTier, s.luckLevel, s.equippedHammer, s.tierCracks.join(), next !== null && s.coins >= next].join('|');
      }
      case 'settings':
        return [s.muted, s.music, s.totalCracks, s.lifetimeCoins, s.artisanLevel, s.totalShards, performance.now() < resetArmedUntil].join('|');
      case 'prestige': {
        const i = engine.prestigeInfo();
        return [i.unlocked, i.eligible, i.shards, i.totalShards, s.unlockedTier, Math.floor(s.lifetimeCoins / 1000)].join('|');
      }
      default:
        return '';
    }
  };

  const walletHtml = (): string => {
    const s = engine.state();
    if (current === 'shop') return `${gemIcon()}<span>${formatNum(s.gems)}</span>`;
    if (current === 'tiers') return `${coinIcon()}<span>${formatNum(s.coins)}</span>`;
    if (current === 'shelf') return `<span>${Object.values(s.discovered).filter((n) => n > 0).length}/${CRYSTALS.length}</span>`;
    if (current === 'prestige') return `${starIcon()}<span>${formatNum(s.totalShards)}</span>`;
    return '';
  };

  const update = (): void => {
    if (!current || !body || !wallet) return;
    const html = walletHtml();
    if (wallet.dataset.v !== html) {
      wallet.dataset.v = html;
      wallet.innerHTML = html;
      wallet.hidden = !html;
    }
    const sig = computeSignature();
    if (sig === signature) return;
    const first = signature === '' && body.childElementCount === 0;
    signature = sig;
    const scroll = body.scrollTop;
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.testid;
    stopArt();
    body.textContent = '';
    body.classList.toggle('is-entering', first);
    renderers[current](body);
    body.scrollTop = scroll;
    if (focused) body.querySelector<HTMLElement>(`[data-testid="${focused}"]`)?.focus({ preventScroll: true });
  };

  const close = (): void => {
    if (!current || !wrap) return;
    const node = wrap;
    const oldStops = stops;
    stops = [];
    current = null;
    wrap = body = wallet = null;
    resetArmedUntil = 0;
    node.classList.add('closing');
    node.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
    window.setTimeout(() => {
      oldStops.forEach((f) => f());
      node.remove();
    }, 210);
    sound.ui('close');
    ui.lock('drawer', false);
    opener?.focus({ preventScroll: true });
    opener = null;
  };

  const open: Drawers['open'] = (kind, opts) => {
    const reopen = current !== null;
    if (reopen) close();
    current = kind;
    signature = '';
    if (kind === 'shelf') {
      const s = engine.state();
      shelfTab = opts?.tier ?? TIERS.find((t) => claimable(t.tier))?.tier ?? s.selectedTier;
    }
    opener = opts?.fromKeyboard ? (document.activeElement as HTMLElement | null) : null;
    const [title, icon] = TITLES[kind];
    wrap = el('div', 'drawer-layer');
    const scrim = el('div', 'scrim');
    scrim.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
    });
    scrim.addEventListener('click', close);
    const sheet = el('section', `sheet sheet-${kind}`, '', 'drawer');
    sheet.dataset.drawer = kind;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', title);
    sheet.tabIndex = -1;
    sheet.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    const head = el('header', 'sheet-head');
    head.appendChild(el('i', 'grip'));
    head.appendChild(el('span', 'sheet-icon', icon));
    head.appendChild(el('h2', '', title));
    wallet = el('span', 'wallet');
    head.appendChild(wallet);
    const x = button('icon-btn close-btn', closeIcon(), 'drawer-close', close);
    x.setAttribute('aria-label', 'Close');
    head.appendChild(x);
    body = el('div', 'sheet-body');
    sheet.append(head, body);
    wrap.append(scrim, sheet);
    layer.appendChild(wrap);
    enableDrag(head, sheet);
    ui.lock('drawer', true);
    sound.ui('open');
    update();
    sheet.focus({ preventScroll: true });
    animate(
      sheet,
      [
        { transform: 'translateY(104%)' },
        { transform: 'translateY(-10px)', offset: 0.7 },
        { transform: 'translateY(3px)', offset: 0.86 },
        { transform: 'translateY(0)' },
      ],
      { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
  };

  /** Swipe the header down to dismiss. */
  const enableDrag = (head: HTMLElement, sheet: HTMLElement): void => {
    let from: number | null = null;
    let dy = 0;
    head.addEventListener('pointerdown', (ev) => {
      if ((ev.target as Element).closest('button')) return;
      from = ev.clientY;
      dy = 0;
      head.setPointerCapture?.(ev.pointerId);
    });
    head.addEventListener('pointermove', (ev) => {
      if (from === null) return;
      dy = Math.max(0, ev.clientY - from);
      sheet.style.transform = `translateY(${dy}px)`;
    });
    const end = (): void => {
      if (from === null) return;
      from = null;
      if (dy > 80) close();
      else sheet.style.transform = '';
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  };

  return {
    open,
    close,
    update,
    get kind() {
      return current;
    },
  };
}
