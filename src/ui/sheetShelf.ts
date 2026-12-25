/**
 * The Crystals menu: a great display case for one crystal at a time, framed by its rarity, the six
 * seats of its place's set with what completing it pays, today's wanted crystal, and the eight places.
 * Crystals not found yet stand as shadows that say where, and how often, they turn up.
 */
import { CRYSTALS, getCrystal, getTier, TIERS } from '../data/catalog';
import { CRYSTAL_STAR_AT, CRYSTAL_STAR_BONUS, rarityOdds, SHELF_BONUS, SHELF_GEMS } from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { RARITY_RANK, rarityIcon } from '../render/rarity';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { CrystalDef } from '../shared/types';
import { glow, rays, sparkle, spriteImg } from './art';
import { button, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, coinIcon, crystalsIcon, crystalStarIcon, gemIcon, lockIcon, toIcon } from './icons';
import { bar } from './kit';
import './shelf.css';

const STAR_NAMES = ['bronze', 'silver', 'gold'];
/** A tenth-of-a-percent bonus, written without float noise. */
const percent = (ratio: number): string => `+${Math.round(ratio * 1000) / 10}%`;

const KEY_ICON =
  '<svg class="mu-key" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2.5a5.5 5.5 0 0 1 5.2 7.3l8.3 8.3v3.4h-4v-2.6h-2.6v-2.6h-2.4l-1.9-1.9A5.5 5.5 0 1 1 8 2.5Z" fill="#ffd34d" stroke="#2b1a14" stroke-width="1.6" stroke-linejoin="round"/><circle cx="6.8" cy="7" r="1.8" fill="#2b1a14"/></svg>';

const rarCls = (c: CrystalDef): string => `r-${c.rarity.toLowerCase()}`;

export const shelfSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;

  const count = (id: string): number => engine.state().discovered[id] ?? 0;
  const foundIn = (tier: number): number => getTier(tier).crystalIds.filter((id) => count(id) > 0).length;
  const sizeOf = (tier: number): number => getTier(tier).crystalIds.length;
  const claimable = (tier: number): boolean => !engine.state().shelfClaimed.includes(tier) && foundIn(tier) === sizeOf(tier);
  const totalFound = (): number => CRYSTALS.filter((c) => count(c.id) > 0).length;
  const inTier = (tier: number): CrystalDef[] => CRYSTALS.filter((c) => c.tier === tier).sort((a, b) => a.slot - b.slot);
  /** Today's wanted crystal from the Treasure Vault, when there is one. */
  const wanted = (): { crystal: CrystalDef; done: boolean; keys: number } | null => {
    const w = engine.vault?.view().wanted;
    return w ? { crystal: getCrystal(w.crystalId), done: w.done, keys: w.keys } : null;
  };

  /** What a place shows off first: its rarest find, or failing that its greatest shadow. */
  const starOf = (tier: number): CrystalDef => {
    const all = inTier(tier).reverse();
    return all.find((c) => count(c.id) > 0) ?? all[0]!;
  };

  let tab = ctx.opts.tier ?? TIERS.find((t) => claimable(t.tier))?.tier ?? engine.state().selectedTier;
  let pick: CrystalDef = starOf(tab);
  /** Which crystal last made its entrance in the case, and when: a redraw does not replay it. */
  let entrance = { id: '', from: 0 };

  /** Roughly how many geodes at its place one of these turns up in. */
  const oneIn = (c: CrystalDef): number => {
    const s = engine.state();
    const share = rarityOdds(s.luckLevel, s.equippedHammer)[c.rarity] / inTier(c.tier).filter((x) => x.rarity === c.rarity).length;
    return Math.max(1, Math.round(1 / Math.max(1e-4, share)));
  };

  const starsOf = (id: string): number => (typeof engine.crystalStars === 'function' ? engine.crystalStars(id) : 0);

  const show = (c: CrystalDef): void => {
    pick = c;
    tab = c.tier;
    ctx.refresh();
  };

  // ---------- today's wanted crystal ----------
  const poster = (): HTMLElement | null => {
    const w = wanted();
    if (!w) return null;
    const c = w.crystal;
    const have = count(c.id) > 0;
    const locked = c.tier > engine.state().unlockedTier;
    const b = button(`mu-wanted ${rarCls(c)}${w.done ? ' is-done' : ''}`, '', 'shelf-wanted', () => {
      sound.ui('tick');
      show(c);
    });
    b.style.setProperty('--rar', RARITY_COLOR[c.rarity]);
    b.appendChild(ctx.canvas('mu-wanted-art', (g, time, wd, h) => {
      drawCrystal(g, c, wd / 2, h / 2, Math.min(wd, h) * 1.04, time, { locked: !have });
    }));
    const where = locked ? `Unlock ${getTier(c.tier).place}` : `${getTier(c.tier).place} · 1 in ${formatNum(oneIn(c))}`;
    b.appendChild(el('span', 'mu-wanted-words',
      `<small>${w.done ? 'Wanted: found today' : 'Wanted today'}</small><b>${c.name}</b>` +
      `<span>${rarityIcon(c.rarity)}${w.done ? 'A new one tomorrow' : where}</span>`));
    b.appendChild(el('span', 'mu-wanted-pay', w.done ? checkIcon() : `${KEY_ICON}<b>+${w.keys}</b>`));
    b.setAttribute('aria-label', w.done
      ? `Wanted crystal ${c.name} already found today`
      : `Wanted today: ${c.name}, ${where}, pays ${w.keys} vault keys`);
    return b;
  };

  // ---------- the places ----------
  const tabs = (): HTMLElement => {
    const s = engine.state();
    const row = el('div', 'mu-tabs');
    row.setAttribute('role', 'tablist');
    const w = wanted();
    for (const t of TIERS) {
      const locked = t.tier > s.unlockedTier;
      const n = foundIn(t.tier);
      const b = button(
        `mu-tab${t.tier === tab ? ' is-active' : ''}${n === sizeOf(t.tier) ? ' is-full' : ''}${locked ? ' is-locked' : ''}`,
        '',
        `shelf-tab-${t.tier}`,
        () => {
          if (tab === t.tier) return;
          sound.ui('tick');
          show(starOf(t.tier));
        },
      );
      const ring = el('span', 'mu-tab-ring');
      ring.style.setProperty('--p', String(n / sizeOf(t.tier)));
      ring.append(spriteImg(`map/${t.tier}`, 'mu-tab-pic', `<b>${t.tier}</b>`));
      b.append(ring, el('span', 'mu-tab-count', n === sizeOf(t.tier) ? checkIcon() : `${n}/${sizeOf(t.tier)}`));
      if (locked) ring.appendChild(el('span', 'mu-tab-lock', lockIcon()));
      if (claimable(t.tier)) b.appendChild(el('i', 'dot'));
      if (w && !w.done && w.crystal.tier === t.tier) b.appendChild(el('i', 'mu-tab-wanted', KEY_ICON));
      b.style.setProperty('--accent', t.accent);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t.tier === tab));
      b.setAttribute('aria-label', `${t.place}, ${n} of ${sizeOf(t.tier)} found`);
      row.appendChild(b);
    }
    return row;
  };

  // ---------- the display case ----------
  const showcase = (): HTMLElement => {
    const c = pick;
    const n = count(c.id);
    const have = n > 0;
    const rank = RARITY_RANK[c.rarity];
    const place = getTier(c.tier);
    const siblings = inTier(c.tier);
    const at = siblings.findIndex((x) => x.id === c.id);
    const box = el('section', `mu-case ${rarCls(c)}${have ? '' : ' is-locked'}`);
    box.style.setProperty('--rar', RARITY_COLOR[c.rarity]);
    box.style.setProperty('--gem', c.color);
    box.setAttribute('aria-live', 'polite');

    const head = el('header', 'mu-case-head',
      `<span class="mu-rank">${rarityIcon(c.rarity)}<b>${RARITY_LABEL[c.rarity]}</b></span>` +
      `<span class="mu-found">${have ? `Found ${formatNum(n)}×` : 'Not found yet'}</span>`);

    const stage = el('div', 'mu-stage');
    if (rank >= 2) stage.appendChild(el('i', 'mu-sun'));
    stage.appendChild(
      ctx.canvas('mu-hero', (g, time, w, h) => {
        if (entrance.id !== c.id) entrance = { id: c.id, from: time };
        const calm = reducedMotion();
        const age = calm ? 10 : time - entrance.from;
        const cx = w / 2;
        const cy = h * 0.5;
        const R = Math.min(w * 0.4, h * 0.48);
        const turn = calm ? 0 : time;
        if (have) {
          if (rank >= 1) {
            rays(g, cx, cy, R * (1.5 + rank * 0.12) * Math.min(1, 0.3 + age * 2), [0, 8, 12, 16][rank]!,
              turn * 0.16, RARITY_COLOR[c.rarity], 0.22 + rank * 0.09);
          }
          if (rank === 3) rays(g, cx, cy, R * 1.25, 10, -turn * 0.24, '#FFF3B0', 0.34);
          glow(g, cx, cy, R * 1.3, c.color, 0.5);
        } else {
          glow(g, cx, cy, R * 1.35, RARITY_COLOR[c.rarity], 0.42);
          glow(g, cx, cy, R * 0.8, '#BFFFF0', 0.3);
        }
        // the lit dais it stands on
        g.save();
        g.translate(cx, cy + R * 0.9);
        g.scale(1, 0.2);
        glow(g, 0, 0, R * 1.3, have ? RARITY_COLOR[c.rarity] : '#2FE6C8', 0.85);
        g.strokeStyle = 'rgba(255,218,130,0.95)';
        g.lineWidth = 8;
        g.beginPath();
        g.arc(0, 0, R * 0.82, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        const grow = age < 0.45 ? 0.55 + 0.45 * (1 - Math.exp(-9 * age) * Math.cos(15 * age)) : 1;
        g.save();
        g.translate(cx, cy + Math.sin(turn * 1.6) * 3);
        g.scale(grow, grow);
        drawCrystal(g, c, 0, 0, Math.min(h * 0.98, R * 2.1), time, { locked: !have, glow: have && rank >= 2 });
        g.restore();
        if (have && !calm) {
          const motes = 1 + rank * 2;
          for (let i = 0; i < motes; i++) {
            const p = (time * (0.22 + (i % 3) * 0.05) + i * 0.618) % 1;
            const sx = cx + Math.sin(i * 2.39) * R * (1.05 + (i % 2) * 0.25);
            sparkle(g, sx, cy + R - p * R * 2, Math.sin(p * Math.PI) * (3 + rank * 1.6), i % 2 ? '#FFFDF0' : RARITY_COLOR[c.rarity]);
          }
        }
      }),
    );
    const step = (d: number, label: string): HTMLElement => {
      const b = button(`mu-step ${d < 0 ? 'is-prev' : 'is-next'}`, toIcon(), undefined, () => {
        sound.ui('tick');
        show(siblings[(at + d + siblings.length) % siblings.length]!);
      });
      b.setAttribute('aria-label', label);
      return b;
    };
    stage.append(step(-1, 'Previous crystal'), step(1, 'Next crystal'));

    const locked = c.tier > engine.state().unlockedTier;
    const where = have
      ? `Dug at <b>${place.place}</b> · 1 in <b>${formatNum(oneIn(c))}</b> geodes`
      : locked
        ? `${lockIcon()}<span>Unlock <b>${place.place}</b> on the Map, then 1 in <b>${formatNum(oneIn(c))}</b></span>`
        : `Crack geodes at <b>${place.place}</b>: <b>1 in ${formatNum(oneIn(c))}</b>`;
    const plate = el('div', 'mu-plate', `<h3>${have ? c.name : '? ? ?'}</h3><p>${where}</p>`);

    const won = starsOf(c.id);
    const next = CRYSTAL_STAR_AT[won];
    const from = won > 0 ? CRYSTAL_STAR_AT[won - 1]! : 0;
    const starline = el('div', 'mu-starline',
      `<span class="mu-stars" aria-label="${won} of 3 stars">${
        [1, 2, 3].map((k) => crystalStarIcon(k, k <= won ? 'is-on' : 'is-off')).join('')}</span>`);
    const progress = el('span', 'mu-next');
    if (next === undefined) {
      progress.innerHTML = `<small class="is-max">All 3 stars: ${percent(won * CRYSTAL_STAR_BONUS)} coins forever</small>`;
    } else {
      progress.append(
        bar(Math.max(0, (n - from) / (next - from)), { tone: 'gold' }).node,
        el('small', '', `${next - n} more ${next - n === 1 ? 'find' : 'finds'} to the ${STAR_NAMES[won]} star (${percent(CRYSTAL_STAR_BONUS)} coins)`),
      );
    }
    starline.appendChild(progress);
    box.append(head, stage, plate, starline);
    return box;
  };

  // ---------- the set ----------
  const set = (): HTMLElement => {
    const t = getTier(tab);
    const found = foundIn(tab);
    const all = sizeOf(tab);
    const claimed = engine.state().shelfClaimed.includes(tab);
    const ready = claimable(tab);
    const w = wanted();
    const box = el('section', `mu-set${ready ? ' is-ready' : ''}${claimed ? ' is-claimed' : ''}`);
    box.appendChild(el('div', 'mu-set-head', `<h3>${t.place}</h3><b>${found}/${all}</b>`));
    const seats = el('div', 'mu-seats');
    for (const x of inTier(tab)) {
      const mine = count(x.id) > 0;
      const b = button(`mu-seat ${rarCls(x)}${mine ? '' : ' is-locked'}${x.id === pick.id ? ' is-active' : ''}`, '', 'pedestal', () => {
        sound.ui(mine ? 'claim' : 'tick');
        show(x);
      });
      b.style.setProperty('--rar', RARITY_COLOR[x.rarity]);
      b.setAttribute('aria-pressed', String(x.id === pick.id));
      b.setAttribute('aria-label', mine
        ? `${x.name}, ${RARITY_LABEL[x.rarity]}, found ${count(x.id)} times`
        : `Undiscovered ${RARITY_LABEL[x.rarity]} crystal`);
      b.appendChild(ctx.canvas('mu-seat-art', (g, time, wd, h) => {
        drawCrystal(g, x, wd / 2, h / 2, Math.min(wd, h) * 1.06, time, { locked: !mine });
      }));
      b.appendChild(el('i', 'mu-seat-rank', rarityIcon(x.rarity)));
      if (w && !w.done && w.crystal.id === x.id) b.appendChild(el('i', 'mu-seat-wanted', KEY_ICON));
      seats.appendChild(b);
    }
    box.appendChild(seats);

    const foot = el('div', 'mu-reward');
    foot.appendChild(el('div', 'mu-reward-info',
      `<strong>${claimed ? 'Set complete: bonus active' : ready ? 'Set complete! Claim it' : `Find ${all - found} more to earn`}</strong>` +
      `<span class="mu-prize"><b>${coinIcon()}+${Math.round(SHELF_BONUS * 100)}% coins forever</b><b>${gemIcon()}${SHELF_GEMS}</b></span>`));
    foot.querySelector('.mu-reward-info')!.appendChild(bar(found / all, { tone: 'gold' }).node);
    const claim = button(
      `btn ${claimed ? 'btn-slate' : ready ? 'btn-gold can-buy' : 'btn-wait'} mu-claim`,
      claimed ? `${checkIcon()}<span>Claimed</span>` : 'Claim',
      'shelf-claim',
      () => {
        if (!engine.claimShelf(tab)) return;
        sound.ui('claim');
        ctx.refresh();
        const node = ctx.root.querySelector('.mu-set');
        if (node) ctx.sparkle(node, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8']);
      },
    );
    claim.style.setProperty('--p', String(found / all));
    claim.disabled = !ready;
    foot.appendChild(claim);
    box.appendChild(foot);
    return box;
  };

  // ---------- the whole collection ----------
  const summary = (): HTMLElement => {
    const s = engine.state();
    const found = totalFound();
    const tally = [0, 0, 0];
    let stars = 0;
    for (const c of CRYSTALS) {
      const n = starsOf(c.id);
      stars += n;
      for (let k = 0; k < n; k++) tally[k] = (tally[k] ?? 0) + 1;
    }
    const byRarity = (['COMMON', 'RARE', 'EPIC', 'MYTHIC'] as const).map((r) => {
      const all = CRYSTALS.filter((c) => c.rarity === r);
      return `<li>${rarityIcon(r)}<b>${all.filter((c) => count(c.id) > 0).length}/${all.length}</b><small>${RARITY_LABEL[r]}</small></li>`;
    }).join('');
    const box = el('section', 'mu-summary');
    box.innerHTML =
      `<span class="mu-ring" style="--p:${found / CRYSTALS.length}"><span><b>${found}</b><small>of ${CRYSTALS.length}</small></span></span>` +
      `<div class="mu-sum-main"><p class="mu-tally">${tally.map((n, k) => `<span title="${STAR_NAMES[k]} stars">${crystalStarIcon(k + 1)}<b>${n}</b></span>`).join('')}</p>` +
      `<p class="mu-bonus">${coinIcon()}<span><b>${percent(stars * CRYSTAL_STAR_BONUS)}</b> stars</span><i></i>` +
      `<span><b>${percent(s.shelfClaimed.length * SHELF_BONUS)}</b> sets</span></p></div>` +
      `<ul class="mu-rarities">${byRarity}</ul>`;
    return box;
  };

  return {
    title: 'Crystals',
    icon: crystalsIcon(),
    wallet: () => `<span>${totalFound()}/${CRYSTALS.length}</span>`,
    signature() {
      const s = engine.state();
      const w = wanted();
      return [tab, pick.id, s.unlockedTier, s.shelfClaimed.length, s.luckLevel, w?.crystal.id, w?.done,
        Object.values(s.discovered).join()].join('|');
    },
    render(root) {
      const head = poster();
      if (head) root.appendChild(head);
      root.append(tabs(), showcase(), set(), summary());
    },
  };
};
