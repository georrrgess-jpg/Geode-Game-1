/** The Crystal Museum: a lit gallery for every place, with a close-up view of each specimen. */
import { CRYSTALS, getTier, TIERS } from '../data/catalog';
import { rarityOdds, SHELF_BONUS, SHELF_GEMS } from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { CrystalDef } from '../shared/types';
import { glow, rays, sparkle, spriteImg } from './art';
import { button, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, coinIcon, crystalsIcon, gemIcon, lockIcon, toIcon, trophyIcon } from './icons';
import './shelf.css';

const RANK_PIPS: Record<CrystalDef['rarity'], number> = { COMMON: 1, RARE: 2, EPIC: 3, MYTHIC: 4 };

const pips = (c: CrystalDef): string =>
  `<span class="mu-pips" aria-hidden="true">${'<i></i>'.repeat(RANK_PIPS[c.rarity])}</span>`;

export const shelfSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;

  const count = (id: string): number => engine.state().discovered[id] ?? 0;
  const foundIn = (tier: number): number => getTier(tier).crystalIds.filter((id) => count(id) > 0).length;
  const sizeOf = (tier: number): number => getTier(tier).crystalIds.length;
  const claimable = (tier: number): boolean => !engine.state().shelfClaimed.includes(tier) && foundIn(tier) === sizeOf(tier);
  const totalFound = (): number => CRYSTALS.filter((c) => count(c.id) > 0).length;

  let tab = ctx.opts.tier ?? TIERS.find((t) => claimable(t.tier))?.tier ?? engine.state().selectedTier;
  let detail: CrystalDef | null = null;

  const inTier = (tier: number): CrystalDef[] => CRYSTALS.filter((c) => c.tier === tier).sort((a, b) => a.slot - b.slot);

  /** Roughly how many geodes at its place one of these turns up in. */
  const oneIn = (c: CrystalDef): number => {
    const s = engine.state();
    const share = rarityOdds(s.luckLevel, s.equippedHammer)[c.rarity] / inTier(c.tier).filter((x) => x.rarity === c.rarity).length;
    return Math.max(1, Math.round(1 / Math.max(1e-4, share)));
  };

  const show = (c: CrystalDef | null): void => {
    detail = c;
    if (c) tab = c.tier;
    ctx.refresh();
  };

  const summary = (): HTMLElement => {
    const s = engine.state();
    const found = totalFound();
    const box = el('div', 'mu-summary');
    box.innerHTML =
      `<span class="mu-trophy">${trophyIcon()}</span>` +
      `<div class="mu-sum-main"><h3>${found} of ${CRYSTALS.length} crystals</h3>` +
      `<span class="mu-meter"><i style="width:${(found / CRYSTALS.length) * 100}%"></i></span>` +
      `<p>${s.shelfClaimed.length} of ${TIERS.length} shelves complete: <b>+${Math.round(s.shelfClaimed.length * SHELF_BONUS * 100)}% coins</b></p></div>`;
    return box;
  };

  const tabs = (): HTMLElement => {
    const s = engine.state();
    const row = el('div', 'mu-tabs');
    row.setAttribute('role', 'tablist');
    for (const t of TIERS) {
      const locked = t.tier > s.unlockedTier;
      const n = foundIn(t.tier);
      const b = button(
        `mu-tab${t.tier === tab ? ' is-active' : ''}${n === sizeOf(t.tier) ? ' is-full' : ''}${locked ? ' is-locked' : ''}`,
        '',
        `shelf-tab-${t.tier}`,
        () => {
          if (tab === t.tier) return;
          tab = t.tier;
          sound.ui('tick');
          ctx.refresh();
        },
      );
      b.append(spriteImg(`map/${t.tier}`, 'mu-tab-pic', `<b>${t.tier}</b>`), el('span', 'mu-tab-count', `${n}/${sizeOf(t.tier)}`));
      if (locked) b.appendChild(el('span', 'mu-tab-lock', lockIcon()));
      if (claimable(t.tier)) b.appendChild(el('i', 'dot'));
      b.style.setProperty('--accent', t.accent);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t.tier === tab));
      b.setAttribute('aria-label', `${t.place}, ${n} of ${sizeOf(t.tier)} found`);
      row.appendChild(b);
    }
    return row;
  };

  const card = (c: CrystalDef, i: number): HTMLElement => {
    const n = count(c.id);
    const have = n > 0;
    const b = button(`mu-card r-${c.rarity.toLowerCase()}${have ? '' : ' is-locked'}`, '', 'pedestal', () => {
      sound.ui(have ? 'claim' : 'tick');
      show(c);
    });
    b.style.setProperty('--rar', RARITY_COLOR[c.rarity]);
    b.style.setProperty('--gem', c.color);
    b.setAttribute('aria-label', have ? `${c.name}, ${RARITY_LABEL[c.rarity]}, found ${n} times` : `Undiscovered ${RARITY_LABEL[c.rarity]} crystal`);
    b.append(
      el('span', 'mu-rar', `${pips(c)}${RARITY_LABEL[c.rarity]}`),
      ctx.canvas('mu-art', (g, time, w, h) => {
        const bob = have && !reducedMotion() ? Math.sin(time * 1.8 + i) * 2 : 0;
        drawCrystal(g, c, w / 2, h / 2 + bob, Math.min(w, h) * 0.98, time, { locked: !have, glow: have });
      }),
      el('span', 'mu-name', have ? c.name : '???'),
    );
    if (have) b.appendChild(el('span', 'mu-count', `×${formatNum(n)}`));
    return b;
  };

  const shelfBar = (): HTMLElement => {
    const found = foundIn(tab);
    const all = sizeOf(tab);
    const claimed = engine.state().shelfClaimed.includes(tab);
    const ready = claimable(tab);
    const bar = el('div', `mu-reward${ready ? ' is-ready' : ''}${claimed ? ' is-claimed' : ''}`);
    bar.appendChild(
      el(
        'div', 'mu-reward-info',
        `<strong>${claimed ? 'Shelf bonus active' : ready ? 'Shelf complete!' : `${all - found} more to fill this shelf`}</strong>` +
          `<span class="mu-prize"><b>${coinIcon()}+${Math.round(SHELF_BONUS * 100)}% forever</b><b>${gemIcon()}${SHELF_GEMS}</b></span>` +
          `<span class="mu-meter is-gold"><i style="width:${(found / all) * 100}%"></i></span>`,
      ),
    );
    const claim = button(
      `btn ${claimed ? 'btn-slate' : ready ? 'btn-gold can-buy' : 'btn-slate'} mu-claim`,
      claimed ? `${checkIcon()}<span>Claimed</span>` : 'Claim',
      'shelf-claim',
      () => {
        if (!engine.claimShelf(tab)) return;
        sound.ui('claim');
        ctx.refresh();
        const cab = ctx.root.querySelector('.mu-cabinet');
        if (cab) ctx.sparkle(cab, ['#FFD23F', '#FFF4DC', '#FF6AD5', '#2FE6C8']);
      },
    );
    claim.disabled = !ready;
    bar.appendChild(claim);
    return bar;
  };

  const gallery = (root: HTMLElement): void => {
    const tier = getTier(tab);
    const cabinet = el('div', 'mu-cabinet');
    cabinet.style.setProperty('--accent', tier.accent);
    const known = tab <= engine.state().unlockedTier;
    const plaque = el('div', 'mu-plaque', `<span><small>Gallery ${tab}</small><h3>${tier.place}</h3></span><b>${foundIn(tab)}/${sizeOf(tab)}</b>`);
    const grid = el('div', 'mu-grid');
    inTier(tab).forEach((c, i) => grid.appendChild(card(c, i)));
    cabinet.append(plaque, grid);
    if (!known) cabinet.appendChild(el('p', 'mu-hint', `${lockIcon()}<span>Unlock ${tier.place} on the Map to dig these up</span>`));
    root.append(summary(), tabs(), cabinet, shelfBar());
  };

  const closeUp = (root: HTMLElement, c: CrystalDef): void => {
    const n = count(c.id);
    const have = n > 0;
    const tier = getTier(c.tier);
    const siblings = inTier(c.tier);
    const at = siblings.findIndex((x) => x.id === c.id);
    const view = el('div', `mu-detail r-${c.rarity.toLowerCase()}${have ? '' : ' is-locked'}`);
    view.style.setProperty('--rar', RARITY_COLOR[c.rarity]);
    view.style.setProperty('--gem', c.color);

    const stage = el('div', 'mu-stage');
    stage.appendChild(
      ctx.canvas('mu-hero', (g, time, w, h, age) => {
        const cx = w / 2;
        const cy = h / 2;
        const R = Math.min(w, h) * 0.5;
        const turn = reducedMotion() ? 0 : time;
        rays(g, cx, cy, Math.max(w, h) * 0.6 * Math.min(1, age * 2.5), 14, turn * 0.18, have ? RARITY_COLOR[c.rarity] : '#8878B8', 0.45);
        glow(g, cx, cy, R * 1.05, have ? c.color : '#7A62C0', 0.65);
        g.save();
        g.translate(cx, cy + Math.sin(turn * 1.6) * 4);
        const grow = Math.min(1, 0.6 + age * 1.6);
        g.scale(grow, grow);
        drawCrystal(g, c, 0, 0, R * 1.7, time, { locked: !have, glow: have });
        g.restore();
        if (have) {
          for (let i = 0; i < 8; i++) {
            const a = turn * 0.6 + (i / 8) * Math.PI * 2;
            sparkle(g, cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.8, 3 + 4 * Math.abs(Math.sin(time * 2.6 + i)), '#FFFDF0');
          }
        }
      }),
    );
    const step = (d: number, label: string): HTMLElement => {
      const b = button(`icon-btn mu-step ${d < 0 ? 'is-prev' : 'is-next'}`, toIcon(), undefined, () => {
        sound.ui('tick');
        show(siblings[(at + d + siblings.length) % siblings.length]!);
      });
      b.setAttribute('aria-label', label);
      return b;
    };
    stage.append(step(-1, 'Previous crystal'), step(1, 'Next crystal'));

    const facts = el('dl', 'mu-facts');
    const fact = (k: string, v: string): void => {
      facts.appendChild(el('div', '', `<dt>${k}</dt><dd>${v}</dd>`));
    };
    fact('Dug at', tier.place);
    fact('Found', have ? `${formatNum(n)} ${n === 1 ? 'time' : 'times'}` : 'Not yet');
    fact('Odds', `about 1 in ${formatNum(oneIn(c))} geodes`);

    view.append(
      el('div', 'mu-title', `<span class="mu-rar">${pips(c)}${RARITY_LABEL[c.rarity]}</span><h3>${have ? c.name : 'Undiscovered'}</h3>`),
      stage,
      facts,
      el('p', 'mu-tip', have
        ? 'It sits safely on your shelf, even after Prestige.'
        : c.tier > engine.state().unlockedTier
          ? `Reach ${tier.place} on the Map, then keep cracking.`
          : 'Crack geodes here. Fortune raises the chance of rare shells.'),
      button('btn btn-violet mu-back', 'Back to the shelf', undefined, () => {
        sound.ui('tap');
        show(null);
      }),
    );
    root.appendChild(view);
  };

  return {
    title: 'Crystals',
    icon: crystalsIcon(),
    wallet: () => `<span>${totalFound()}/${CRYSTALS.length}</span>`,
    signature() {
      const s = engine.state();
      return [tab, detail?.id, s.unlockedTier, s.shelfClaimed.length, s.luckLevel, Object.values(s.discovered).join()].join('|');
    },
    render(root) {
      if (detail) closeUp(root, detail);
      else gallery(root);
    },
  };
};
