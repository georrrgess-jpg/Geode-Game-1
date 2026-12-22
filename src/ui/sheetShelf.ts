/**
 * The Crystal Museum: a collection ring and star tally, a wing for every place with its own
 * completion ring, lit display cases, and a close-up of each specimen with its star track.
 */
import { CRYSTALS, getTier, TIERS } from '../data/catalog';
import { CRYSTAL_STAR_AT, CRYSTAL_STAR_BONUS, rarityOdds, SHELF_BONUS, SHELF_GEMS } from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { CrystalDef } from '../shared/types';
import { spriteUrl } from '../render/sprites';
import { glow, rays, sparkle, spriteImg } from './art';
import { button, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, coinIcon, crystalsIcon, crystalStarIcon, gemIcon, lockIcon, toIcon } from './icons';
import { badge, bar } from './kit';
import './shelf.css';

const RANK_PIPS: Record<CrystalDef['rarity'], number> = { COMMON: 1, RARE: 2, EPIC: 3, MYTHIC: 4 };
const STAR_NAMES = ['bronze', 'silver', 'gold'];
/** Where each place's band sits on the painted world (map/backdrop), as a background position. */
const BAND = ['99%', '85%', '71%', '57%', '41%', '28%', '16%', '1%'];
type CaseSize = 'hero' | 'mid' | 'small';
/** A tenth-of-a-percent bonus, written without float noise. */
const percent = (ratio: number): string => `+${Math.round(ratio * 1000) / 10}%`;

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

  const starsOf = (id: string): number => (typeof engine.crystalStars === 'function' ? engine.crystalStars(id) : 0);

  /** Three star sockets, lit as far as this crystal has earned. */
  const starRow = (id: string): string => {
    const n = starsOf(id);
    return `<span class="mu-stars" aria-label="${n} of 3 stars">${
      [1, 2, 3].map((k) => crystalStarIcon(k, k <= n ? 'is-on' : 'is-off')).join('')}</span>`;
  };

  const show = (c: CrystalDef | null): void => {
    detail = c;
    if (c) tab = c.tier;
    ctx.refresh();
    const body = ctx.root.querySelector('.drawer-layer:not(.closing) .sheet-shelf .sheet-body');
    if (body) body.scrollTop = 0;
  };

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
    const box = el('div', 'mu-summary');
    box.innerHTML =
      `<span class="mu-ring" style="--p:${found / CRYSTALS.length}"><span><b>${found}</b><small>of ${CRYSTALS.length}</small></span></span>` +
      `<div class="mu-sum-main"><h3>Your collection</h3>` +
      `<p class="mu-tally">${tally.map((n, k) => `<span title="${STAR_NAMES[k]} stars">${crystalStarIcon(k + 1)}<b>${n}</b></span>`).join('')}</p>` +
      `<p class="mu-bonus">${coinIcon()}<span><b>${percent(stars * CRYSTAL_STAR_BONUS)}</b> stars</span><i></i>` +
      `<span><b>${percent(s.shelfClaimed.length * SHELF_BONUS)}</b> shelves</span></p></div>`;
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
      const ring = el('span', 'mu-tab-ring');
      ring.style.setProperty('--p', String(n / sizeOf(t.tier)));
      ring.append(spriteImg(`map/${t.tier}`, 'mu-tab-pic', `<b>${t.tier}</b>`));
      b.append(ring, el('span', 'mu-tab-count', n === sizeOf(t.tier) ? checkIcon() : `${n}/${sizeOf(t.tier)}`));
      if (locked) ring.appendChild(el('span', 'mu-tab-lock', lockIcon()));
      if (claimable(t.tier)) b.appendChild(el('i', 'dot'));
      b.style.setProperty('--accent', t.accent);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t.tier === tab));
      b.setAttribute('aria-label', `${t.place}, ${n} of ${sizeOf(t.tier)} found`);
      row.appendChild(b);
    }
    return row;
  };

  /** How close this crystal is to its next star. */
  const nextStar = (c: CrystalDef, size: CaseSize): HTMLElement => {
    const n = count(c.id);
    const won = starsOf(c.id);
    const next = CRYSTAL_STAR_AT[won];
    const box = el('span', 'mu-next');
    if (n === 0) {
      box.innerHTML = `<small>1 in ${formatNum(oneIn(c))}${size === 'small' ? '' : ' geodes'}</small>`;
    } else if (next === undefined) {
      box.innerHTML = '<small class="is-max">All 3 stars</small>';
    } else {
      const from = won > 0 ? CRYSTAL_STAR_AT[won - 1]! : 0;
      box.append(
        bar((n - from) / (next - from), { tone: 'gold' }).node,
        el('small', '', size === 'hero' ? `${n} / ${next} finds to ${STAR_NAMES[won]}` : `${n}/${next}`),
      );
    }
    return box;
  };

  /** One lit display case. The rarer the crystal, the bigger its case and the grander its light. */
  const card = (c: CrystalDef, i: number, size: CaseSize): HTMLElement => {
    const n = count(c.id);
    const have = n > 0;
    const rank = RANK_PIPS[c.rarity];
    const b = button(`mu-card is-${size} r-${c.rarity.toLowerCase()}${have ? '' : ' is-locked'}`, '', 'pedestal', () => {
      sound.ui(have ? 'claim' : 'tick');
      show(c);
    });
    b.style.setProperty('--rar', RARITY_COLOR[c.rarity]);
    b.style.setProperty('--gem', c.color);
    b.setAttribute('aria-label', have ? `${c.name}, ${RARITY_LABEL[c.rarity]}, found ${n} times` : `Undiscovered ${RARITY_LABEL[c.rarity]} crystal`);
    const glass = el('span', 'mu-glass');
    glass.append(
      ctx.canvas('mu-art', (g, time, w, h) => {
        const calm = reducedMotion();
        const cx = w / 2;
        const cy = h / 2;
        const R = Math.min(w, h) * 0.5;
        if (have) {
          if (rank >= 3) rays(g, cx, cy, Math.max(w, h) * 0.72, rank === 4 ? 16 : 11, calm ? 0.2 : time * 0.16, RARITY_COLOR[c.rarity], rank === 4 ? 0.75 : 0.5);
          glow(g, cx, cy, R * 1.15, c.color, 0.55);
        } else {
          // lit from behind, so the unknown shape stands out sharply
          glow(g, cx, cy, R * 1.2, '#E9DDFF', 0.95);
          glow(g, cx, cy, R * 0.85, RARITY_COLOR[c.rarity], 0.6);
        }
        const bob = have && !calm ? Math.sin(time * 1.8 + i) * 2 : 0;
        drawCrystal(g, c, cx, cy + bob, R * 1.98, time, { locked: !have, glow: have });
        if (have && rank >= 3 && !calm) {
          for (let k = 0; k < rank * 2; k++) {
            const at = time * 0.5 + (k / (rank * 2)) * Math.PI * 2;
            sparkle(g, cx + Math.cos(at) * R * 0.98, cy + Math.sin(at) * R * 0.82, 2 + 4 * Math.abs(Math.sin(time * 2.4 + k)), '#FFFDF0');
          }
        }
      }),
      el('span', 'mu-rar', `${pips(c)}${RARITY_LABEL[c.rarity]}`),
    );
    if (have) glass.appendChild(el('span', 'mu-count', `×${formatNum(n)}`));
    const plinth = el('span', 'mu-plinth', `<span class="mu-name">${have ? c.name : '???'}</span>${starRow(c.id)}`);
    plinth.appendChild(nextStar(c, size));
    b.append(glass, plinth);
    return b;
  };

  /** The head of a gallery: the place itself, and how far its set has come. */
  const scene = (tier: number): HTMLElement => {
    const t = getTier(tier);
    const known = tier <= engine.state().unlockedTier;
    const stars = t.crystalIds.reduce((sum, id) => sum + starsOf(id), 0);
    const box = el('div', `mu-scene${known ? '' : ' is-locked'}`);
    const backdrop = spriteUrl('map/backdrop');
    if (backdrop) {
      box.style.backgroundImage = `url("${backdrop}")`;
      box.style.backgroundPositionY = BAND[tier - 1]!;
    }
    const gems = inTier(tier)
      .map((c) => `<i class="${count(c.id) > 0 ? 'is-found' : ''}" style="--rar:${RARITY_COLOR[c.rarity]}"></i>`)
      .join('');
    const words = el(
      'div', 'mu-scene-words',
      `<small>Gallery ${tier}</small><h3>${t.place}</h3>` +
        `<p class="mu-set"><span>${gems}</span><b>${foundIn(tier)}/${sizeOf(tier)}</b></p>` +
        (known
          ? `<p class="mu-set-stars">${crystalStarIcon(3)}<span></span><b>${stars}/${sizeOf(tier) * 3}</b></p>`
          : `<p class="mu-hint">${lockIcon()}<span>Unlock it on the Map</span></p>`),
    );
    words.querySelector('.mu-set-stars span')?.appendChild(bar(stars / (sizeOf(tier) * 3), { tone: 'gold' }).node);
    box.append(spriteImg(`map/${tier}`, 'mu-scene-isle'), words);
    return box;
  };

  const shelfBar = (): HTMLElement => {
    const found = foundIn(tab);
    const all = sizeOf(tab);
    const claimed = engine.state().shelfClaimed.includes(tab);
    const ready = claimable(tab);
    const box = el('div', `mu-reward${ready ? ' is-ready' : ''}${claimed ? ' is-claimed' : ''}`);
    box.appendChild(
      el(
        'div', 'mu-reward-info',
        `<strong>${claimed ? 'Shelf bonus active' : ready ? 'Shelf complete!' : `${all - found} more to fill this shelf`}</strong>` +
          `<span class="mu-prize"><b>${coinIcon()}+${Math.round(SHELF_BONUS * 100)}% forever</b><b>${gemIcon()}${SHELF_GEMS}</b></span>`,
      ),
    );
    box.querySelector('.mu-reward-info')!.appendChild(bar(found / all, { tone: 'gold' }).node);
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
    box.appendChild(claim);
    return box;
  };

  const gallery = (root: HTMLElement): void => {
    const cabinet = el('div', 'mu-cabinet');
    cabinet.style.setProperty('--accent', getTier(tab).accent);
    const grid = el('div', 'mu-grid');
    // the rarest first: one centrepiece, two tall cases, three small ones
    inTier(tab).reverse().forEach((c, i) => grid.appendChild(card(c, i, i === 0 ? 'hero' : i < 3 ? 'mid' : 'small')));
    cabinet.append(scene(tab), grid);
    // a prize waiting to be claimed goes above the cases, so it never covers them
    const reward = shelfBar();
    root.append(summary(), tabs(), ...(claimable(tab) ? [reward, cabinet] : [cabinet, reward]));
  };

  /** The three stars of one crystal, how far along the next one is, and what each pays. */
  const starTrack = (c: CrystalDef): HTMLElement => {
    const n = count(c.id);
    const won = starsOf(c.id);
    const next = CRYSTAL_STAR_AT[won];
    const from = won > 0 ? CRYSTAL_STAR_AT[won - 1]! : 0;
    const part = next === undefined ? 0 : Math.max(0, Math.min(1, (n - from) / (next - from)));
    // the stars stand at a sixth, a half and five sixths of the track
    const width = next === undefined ? 100 : won === 0 ? part * 100 / 6 : 100 / 6 + (won - 1 + part) * 100 / 3;
    const box = el('div', 'mu-track');
    const list = el('ol', 'mu-marks');
    list.style.setProperty('--fill', `${width}%`);
    CRYSTAL_STAR_AT.forEach((at, i) => {
      list.appendChild(el(
        'li', i < won ? 'is-won' : i === won ? 'is-next' : '',
        `<i>${crystalStarIcon(i + 1)}</i><span>${at === 1 ? '1 find' : `${at} finds`}</span>`,
      ));
    });
    box.append(list, el('p', '', next === undefined
      ? `Gold! This crystal gives <b>${percent(won * CRYSTAL_STAR_BONUS)}</b> coins forever`
      : `<b>${next - n}</b> more ${next - n === 1 ? 'find' : 'finds'} for the ${STAR_NAMES[won]} star (${percent(CRYSTAL_STAR_BONUS)} coins)`));
    return box;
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
        const cy = h * 0.48;
        const R = Math.min(w, h) * 0.46;
        const turn = reducedMotion() ? 0 : time;
        rays(g, cx, cy, Math.max(w, h) * 0.66 * Math.min(1, age * 2.5), 14, turn * 0.18, have ? RARITY_COLOR[c.rarity] : '#8878B8', 0.45);
        glow(g, cx, cy, R * 1.15, have ? c.color : '#7A62C0', 0.65);
        // the turntable it stands on
        g.save();
        g.translate(cx, cy + R * 0.9);
        g.scale(1, 0.24);
        glow(g, 0, 0, R * 1.5, have ? RARITY_COLOR[c.rarity] : '#7A62C0', 0.9);
        g.strokeStyle = 'rgba(255,226,150,0.9)';
        g.lineWidth = 7;
        g.beginPath();
        g.arc(0, 0, R * 0.92, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        g.save();
        g.translate(cx, cy + Math.sin(turn * 1.6) * 4);
        const grow = Math.min(1, 0.6 + age * 1.6);
        g.scale(grow, grow);
        drawCrystal(g, c, 0, 0, R * 1.75, time, { locked: !have, glow: have });
        g.restore();
        if (have) {
          for (let i = 0; i < 8; i++) {
            const a = turn * 0.6 + (i / 8) * Math.PI * 2;
            sparkle(g, cx + Math.cos(a) * R * 1.05, cy + Math.sin(a) * R * 0.85, 3 + 4 * Math.abs(Math.sin(time * 2.6 + i)), '#FFFDF0');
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

    const facts = el('dl', 'mu-facts');
    const fact = (k: string, v: string): void => {
      facts.appendChild(el('div', '', `<dt>${k}</dt><dd>${v}</dd>`));
    };
    fact('Dug at', tier.place);
    fact('Found', have ? `${formatNum(n)} ${n === 1 ? 'time' : 'times'}` : 'Not yet');
    fact('Odds', `1 in ${formatNum(oneIn(c))}`);

    // the rest of this gallery, to hop between
    const strip = el('div', 'mu-strip');
    siblings.forEach((x) => {
      const mine = count(x.id) > 0;
      const b = button(`mu-thumb${x.id === c.id ? ' is-active' : ''}`, '', undefined, () => {
        if (x.id === c.id) return;
        sound.ui('tick');
        show(x);
      });
      b.style.setProperty('--rar', RARITY_COLOR[x.rarity]);
      b.setAttribute('aria-label', mine ? x.name : `Undiscovered ${RARITY_LABEL[x.rarity]} crystal`);
      b.appendChild(ctx.canvas('mu-thumb-art', (g, time, w, h) => {
        drawCrystal(g, x, w / 2, h / 2, Math.min(w, h) * 1.02, time, { locked: !mine });
      }));
      strip.appendChild(b);
    });

    const title = el('div', 'mu-title', `<h3>${have ? c.name : 'Undiscovered'}</h3>`);
    title.prepend(badge(`${pips(c)}${RARITY_LABEL[c.rarity]}`, 'slate', 'mu-rank'));
    view.append(
      title,
      stage,
      starTrack(c),
      facts,
      el('p', 'mu-tip', have
        ? 'It sits safely on your shelf, even after Prestige.'
        : c.tier > engine.state().unlockedTier
          ? `Reach ${tier.place} on the Map, then keep cracking.`
          : 'Crack geodes here. Fortune raises the chance of rare shells.'),
      strip,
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
