/** The Crystal Shelf: a lit museum case for every place. */
import { CRYSTALS, getTier, TIERS } from '../data/catalog';
import { SHELF_BONUS, SHELF_GEMS } from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import { button, el } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, coinIcon, crystalsIcon, gemIcon, lockIcon } from './icons';

export const shelfSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;

  const foundIn = (tier: number): number => {
    const s = engine.state();
    return getTier(tier).crystalIds.filter((id) => (s.discovered[id] ?? 0) > 0).length;
  };
  const claimable = (tier: number): boolean => !engine.state().shelfClaimed.includes(tier) && foundIn(tier) === 6;

  let tab = ctx.opts.tier ?? TIERS.find((t) => claimable(t.tier))?.tier ?? engine.state().selectedTier;

  return {
    title: 'Crystals',
    icon: crystalsIcon(),
    wallet: () => `<span>${Object.values(engine.state().discovered).filter((n) => n > 0).length}/${CRYSTALS.length}</span>`,
    signature() {
      const s = engine.state();
      return [tab, s.unlockedTier, s.shelfClaimed.length, Object.values(s.discovered).join()].join('|');
    },
    render(root) {
      const s = engine.state();
      const tabs = el('div', 'tabs');
      tabs.setAttribute('role', 'tablist');
      for (const t of TIERS) {
        const locked = t.tier > s.unlockedTier;
        const n = foundIn(t.tier);
        const b = button(
          `tab${t.tier === tab ? ' is-active' : ''}${n === 6 ? ' is-full' : ''}`,
          `<span class="tab-gem" style="--c:${t.accent}">${locked ? lockIcon() : t.tier}</span><span class="tab-count">${n}/6</span>` +
            (claimable(t.tier) ? '<i class="dot"></i>' : ''),
          `shelf-tab-${t.tier}`,
          () => {
            if (tab === t.tier) return;
            tab = t.tier;
            sound.ui('tick');
            ctx.refresh();
          },
        );
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(t.tier === tab));
        b.setAttribute('aria-label', `${t.place}, ${n} of 6 found`);
        tabs.appendChild(b);
      }

      const tier = getTier(tab);
      const found = foundIn(tab);
      const cabinet = el('div', 'cabinet');
      cabinet.style.setProperty('--accent', tier.accent);
      cabinet.appendChild(el('div', 'cabinet-title', `<span>${tier.place}</span><b>${found}/6</b>`));
      const grid = el('div', 'pedestals');
      CRYSTALS.filter((c) => c.tier === tab)
        .sort((a, b) => a.slot - b.slot)
        .forEach((c, i) => {
          const count = s.discovered[c.id] ?? 0;
          const have = count > 0;
          let spin = 0;
          let now = 0;
          const ped = button(`pedestal${have ? '' : ' is-locked'} r-${c.rarity.toLowerCase()}`, '', 'pedestal', () => {
            if (!have) {
              ctx.denied(ped);
              return;
            }
            spin = now + 0.6;
            sound.ui('claim');
            ctx.sparkle(ped, [RARITY_COLOR[c.rarity], '#FFFFFF', c.color]);
          });
          ped.style.setProperty('--rar', RARITY_COLOR[c.rarity]);
          ped.style.setProperty('--i', String(i));
          ped.appendChild(
            ctx.canvas('ped-art', (g, time, w, h) => {
              now = time;
              const left = Math.max(0, spin - time) / 0.6;
              g.translate(w / 2, h / 2 + (have ? Math.sin(time * 1.8 + i) * 2 - Math.sin(left * Math.PI) * 6 : 2));
              if (left > 0) g.scale(Math.cos(left * Math.PI * 4) * 0.35 + 0.65, 1 + Math.sin(left * Math.PI) * 0.15);
              drawCrystal(g, c, 0, 0, Math.min(w, h) * 0.96, time, { locked: !have, glow: have });
            }),
          );
          ped.appendChild(el('span', 'ped-velvet'));
          ped.appendChild(el('span', 'ped-name', have ? c.name : 'Not found'));
          ped.appendChild(el('span', 'ped-tag', `${RARITY_LABEL[c.rarity]}${have ? ` <em>×${formatNum(count)}</em>` : ''}`));
          grid.appendChild(ped);
        });
      cabinet.appendChild(grid);

      const claimed = s.shelfClaimed.includes(tab);
      const ready = claimable(tab);
      const bar = el('div', `claim-bar${ready ? ' is-ready' : ''}${claimed ? ' is-claimed' : ''}`);
      bar.appendChild(
        el(
          'div', 'claim-info',
          `<strong>${claimed ? 'Set bonus active' : ready ? 'Set complete!' : 'Find all 6 for a bonus'}</strong>` +
            `<span class="claim-reward"><b>${coinIcon()}+${Math.round(SHELF_BONUS * 100)}% forever</b><b>${gemIcon()}${SHELF_GEMS}</b></span>` +
            `<span class="meter"><i style="width:${(found / 6) * 100}%"></i></span>`,
        ),
      );
      const claim = button(
        `btn ${claimed ? 'btn-slate' : 'btn-gold'} claim-btn`,
        claimed ? `${checkIcon()}<span>Claimed</span>` : 'Claim',
        'shelf-claim',
        () => {
          if (engine.claimShelf(tab)) {
            sound.ui('claim');
            ctx.refresh();
          }
        },
      );
      claim.disabled = !ready;
      bar.appendChild(claim);
      root.append(tabs, cabinet, bar);
    },
  };
};
