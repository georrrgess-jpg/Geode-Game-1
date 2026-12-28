/**
 * The Crystals menu, a small museum: one crystal at a time in a lit glass case that turns under the
 * finger, its place's carved shelf with what completing it pays, today's wanted crystal, the whole
 * collection's ring, and every other place's shelf below. Crystals not found yet stand behind frost.
 */
import { CRYSTALS, getCrystal, getTier, TIERS } from '../data/catalog';
import { RADIANT_FROM_PLACE, RADIANT_GRADE, RADIANT_PAY } from '../game/radiant';
import { CRYSTAL_STAR_AT, CRYSTAL_STAR_BONUS, RADIANT_ROW_BONUS, rarityOdds, SHELF_BONUS, SHELF_GEMS } from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { drawRadiantCrystal } from '../render/crystalRadiant';
import { RARITY_RANK, rarityIcon } from '../render/rarity';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { CrystalDef } from '../shared/types';
import { sparkle, spriteImg } from './art';
import { animate, button, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, coinIcon, crystalsIcon, crystalStarIcon, gemIcon, lockIcon, toIcon } from './icons';
import { bar } from './kit';
import { goldOutline, holdToTurn, specimenPic, turningCrystal } from './shelfCase';
import { gleamOf, storyOf } from './shelfStories';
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

  const shining = (id: string): number => engine.state().radiant[id] ?? 0;
  /** The odds are folded away until asked for. */
  let howOpen = false;

  let tab = ctx.opts.tier ?? TIERS.find((t) => claimable(t.tier))?.tier ?? engine.state().selectedTier;
  let pick: CrystalDef = starOf(tab);
  /** The crystal last seen in the case, so that a redraw does not replay its entrance, and the side the next comes from. */
  let shown = '';
  let came = 0;
  /** Shelves are built once and kept: choosing another crystal must not fetch their pictures again. */
  const kept = new Map<string, { key: string; node: HTMLElement }>();
  const keep = (name: string, key: string, make: () => HTMLElement): HTMLElement => {
    const hit = kept.get(name);
    if (hit?.key === key) return hit.node;
    const node = make();
    kept.set(name, { key, node });
    return node;
  };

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
  /** Only the sheet itself may scroll: scrollIntoView would shift the frame around it as well. */
  const bringUp = (sel: string): void => {
    const node = ctx.root.querySelector(sel);
    const body = node?.closest('.sheet-body');
    if (!node || !body) return;
    const a = node.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    body.scrollTo({
      top: body.scrollTop + a.top - b.top - Math.max(10, (b.height - a.height) / 2),
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  };

  /** Coins the museum adds today: full sets, crystal stars and full Radiant rows. */
  const bonus = (): { sets: number; stars: number; radiant: number; all: number } => {
    const sets = engine.state().shelfClaimed.length * SHELF_BONUS;
    const stars = CRYSTALS.reduce((n, c) => n + starsOf(c.id), 0) * CRYSTAL_STAR_BONUS;
    const radiant = engine.radiantInfo().rows.filter((r) => r.full).length * RADIANT_ROW_BONUS;
    return { sets, stars, radiant, all: (1 + sets + radiant) * (1 + stars) - 1 };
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
    const { rows } = engine.radiantInfo();
    for (const t of TIERS) {
      const locked = t.tier > s.unlockedTier;
      const n = foundIn(t.tier);
      const b = button(
        `mu-tab${t.tier === tab ? ' is-active' : ''}${n === sizeOf(t.tier) ? ' is-full' : ''}${locked ? ' is-locked' : ''}${rows[t.tier - 1]?.full ? ' is-gilded' : ''}`,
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
    // the free seat after the last place holds the whole museum
    const total = button('mu-total', `<i style="--p:${totalFound() / CRYSTALS.length}">${coinIcon()}</i><b>${percent(bonus().all)}</b>`, undefined, () => {
      sound.ui('tick');
      bringUp('.mu-summary');
    });
    total.setAttribute('aria-label', `Whole museum: ${totalFound()} of ${CRYSTALS.length} found, ${percent(bonus().all)} coins`);
    row.appendChild(total);
    return row;
  };

  // ---------- the display case ----------
  const showcase = (): HTMLElement => {
    const c = pick;
    const n = count(c.id);
    const have = n > 0;
    const shines = shining(c.id);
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

    const stage = el('div', `mu-stage${have ? ' has-twin' : ''}`);
    if (rank >= 2) stage.appendChild(el('i', 'mu-sun'));
    stage.append(el('i', 'mu-halo'), el('i', 'mu-floor'), el('i', 'mu-beam'));
    const scene = el('div', 'mu-scene');
    let twin: HTMLElement | null = null;
    if (have) {
      // its Radiant twin stands behind it: in its own light, or only as a golden outline
      twin = el('div', `mu-twin${shines ? ' is-found' : ''}`);
      twin.appendChild(shines
        ? ctx.canvas('mu-twin-art', (g, time, w, h) => drawRadiantCrystal(g, c, w / 2, h / 2, Math.min(w, h) * 0.9, time))
        : goldOutline(c, 'mu-twin-art'));
      scene.appendChild(twin);
    }
    const piece = turningCrystal(c, have);
    scene.append(el('i', 'mu-pool'), piece.node);
    const glass = el('i', 'mu-glass');
    stage.append(scene, glass, el('i', 'mu-lamp'));
    if (have) {
      for (let i = 0; i < 3 + rank; i++) {
        const mote = el('i', 'mu-mote');
        mote.style.left = `${42 + Math.sin(i * 2.39) * 30}%`;
        mote.style.animationDelay = `${-i * 1.31}s`;
        stage.appendChild(mote);
      }
      stage.appendChild(el('span', `mu-pair${shines ? ' is-radiant' : ''}`, shines ? `Radiant ${formatNum(shines)}×` : 'Radiant: not found'));
    }
    const go = (d: number, voice: 'tick' | 'cardFlip'): void => {
      sound.ui(voice);
      came = d;
      show(siblings[(at + d + siblings.length) % siblings.length]!);
    };
    holdToTurn(stage, piece, twin, glass, (d) => go(d, 'cardFlip'));
    const step = (d: number, label: string): HTMLElement => {
      const b = button(`mu-step ${d < 0 ? 'is-prev' : 'is-next'}`, toIcon(), undefined, () => go(d, 'tick'));
      b.setAttribute('aria-label', label);
      return b;
    };
    if (shown !== c.id) {
      const side = came * 74;
      animate(scene, [
        { transform: `translate3d(${side}px, ${side ? 0 : 22}px, 0) scale(${side ? 0.9 : 0.72})`, opacity: 0 },
        { transform: `translate3d(${-side * 0.09}px, -5px, 0) scale(1.045)`, opacity: 1, offset: 0.62 },
        { transform: 'none', opacity: 1 },
      ], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    shown = c.id;
    came = 0;

    const locked = c.tier > engine.state().unlockedTier;
    const best = engine.state().records.bestSize[c.id] ?? 0;
    const where = have
      ? `Dug at <b>${place.place}</b> · 1 in <b>${formatNum(oneIn(c))}</b> geodes${best ? ` · Best <b>${formatNum(best)} g</b>` : ''}`
      : locked
        ? `${lockIcon()}<span>Unlock <b>${place.place}</b> on the Map, then 1 in <b>${formatNum(oneIn(c))}</b></span>`
        : `Crack geodes at <b>${place.place}</b>: <b>1 in ${formatNum(oneIn(c))}</b>`;
    const plate = el('div', 'mu-plate',
      `<h3>${have ? c.name : '? ? ?'}</h3><q>${have ? storyOf(c) : `Something ${gleamOf(c)} gleams behind the frost.`}</q><p>${where}</p>`);
    // on the sill, so that they never cover the crystal or its twin
    plate.append(step(-1, 'Previous crystal'), step(1, 'Next crystal'));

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
    const full = found === all;
    box.classList.toggle('is-full', full);
    box.appendChild(el('div', 'mu-set-head', `<h3>${t.place}</h3>${full ? '<em class="mu-ribbon">Complete</em>' : ''}<b>${found}/${all}</b>`));
    const isWanted = (x: CrystalDef): boolean => !!w && !w.done && w.crystal.id === x.id;
    const seats = keep('seats', [tab, inTier(tab).map((x) => `${count(x.id)}${isWanted(x)}`)].join(), () => {
      const row = el('div', 'mu-seats');
      for (const x of inTier(tab)) {
        const mine = count(x.id) > 0;
        const b = button(`mu-seat ${rarCls(x)}${mine ? '' : ' is-locked'}`, '', 'pedestal', () => {
          sound.ui(mine ? 'claim' : 'tick');
          show(x);
        });
        b.dataset.id = x.id;
        b.style.setProperty('--gem', x.color);
        b.setAttribute('aria-label', mine
          ? `${x.name}, ${RARITY_LABEL[x.rarity]}, found ${count(x.id)} times`
          : `Undiscovered ${RARITY_LABEL[x.rarity]} crystal`);
        b.append(el('i', 'mu-cone'), specimenPic(x, mine, 'mu-seat-art'), el('i', 'mu-seat-rank', rarityIcon(x.rarity)));
        if (mine) b.appendChild(el('i', 'mu-glimmer'));
        if (isWanted(x)) b.appendChild(el('i', 'mu-seat-wanted', KEY_ICON));
        row.appendChild(b);
      }
      return row;
    });
    for (const b of seats.children) {
      const on = (b as HTMLElement).dataset.id === pick.id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const hall = el('div', 'mu-hall');
    if (full) hall.appendChild(el('i', 'mu-shimmer'));
    hall.appendChild(seats);
    box.append(hall);

    const foot = el('div', 'mu-reward');
    foot.appendChild(el('div', 'mu-reward-info',
      `<strong>${claimed ? 'Set complete: bonus active' : ready ? 'Set complete! Claim it' : `Find ${all - found} more to earn`}</strong>` +
      `<span class="mu-prize"><b>${coinIcon()}+${Math.round(SHELF_BONUS * 100)}% coins forever</b><b>${gemIcon()}${SHELF_GEMS}</b></span>`));
    foot.querySelector('.mu-reward-info')!.appendChild(bar(found / all, { tone: 'gold' }).node);
    const claim = button(
      `btn ${claimed ? 'btn-state' : ready ? 'btn-gold can-buy' : 'btn-wait'} mu-claim`,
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
    box.append(foot, radiantRow());
    return box;
  };

  // ---------- every other shelf ----------
  const wall = (): HTMLElement => {
    const s = engine.state();
    const { rows } = engine.radiantInfo();
    const box = el('section', 'mu-wall', '<h3 class="mu-wall-head"><span>More shelves</span></h3>');
    for (const t of TIERS) {
      if (t.tier === tab) continue;
      const n = foundIn(t.tier);
      const all = sizeOf(t.tier);
      const locked = t.tier > s.unlockedTier;
      const gilded = !!rows[t.tier - 1]?.full;
      box.appendChild(keep(`ledge${t.tier}`, [n, locked, gilded, claimable(t.tier)].join(), () => {
        const b = button(`mu-ledge${n === all ? ' is-full' : ''}${locked ? ' is-locked' : ''}${gilded ? ' is-gilded' : ''}`, '', undefined, () => {
          sound.ui('tick');
          show(starOf(t.tier));
          bringUp('.mu-case');
        });
        b.style.setProperty('--accent', t.accent);
        b.setAttribute('aria-label', `Show the ${t.place} shelf, ${n} of ${all} found`);
        b.appendChild(el('span', 'mu-ledge-head',
          `${locked ? lockIcon() : ''}<strong>${t.place}</strong>${n === all ? `<em class="mu-ribbon">${claimable(t.tier) ? 'Claim it' : 'Complete'}</em>` : ''}<b>${n}/${all}</b>`));
        const row = el('span', 'mu-ledge-row');
        for (const x of inTier(t.tier)) {
          const cell = el('span', `mu-ledge-cell ${rarCls(x)}`);
          cell.append(el('i', 'mu-cone'), specimenPic(x, count(x.id) > 0, 'mu-ledge-art', false));
          row.appendChild(cell);
        }
        b.append(row);
        return b;
      }));
    }
    return box;
  };

  // ---------- the shining row ----------
  const radiantRow = (): HTMLElement => {
    const info = engine.radiantInfo();
    const row = info.rows[tab - 1] ?? { found: 0, full: false };
    const box = el('div', `mu-radiants${row.full ? ' is-full' : ''}${info.open ? '' : ' is-asleep'}`);
    box.dataset.testid = 'radiant-row';
    const bonus = `+${Math.round(RADIANT_ROW_BONUS * 100)}% coins`;
    box.appendChild(el('div', 'mu-radiant-head',
      `<b>Radiant ${row.found}/${sizeOf(tab)}</b><span>${row.full ? `${checkIcon()}${bonus} forever` : info.open ? `Full row: ${coinIcon()}${bonus}` : engine.state().unlockedTier < RADIANT_FROM_PLACE ? `They wake at place ${RADIANT_FROM_PLACE}` : 'Complete any place to wake them'}</span>`));
    const slots = el('div', 'mu-slots');
    for (const x of inTier(tab)) {
      const n = shining(x.id);
      const slot = el('span', `mu-slot${n ? ' is-found' : ''}`);
      slot.title = n ? `Radiant ${x.name}, found ${n} times` : 'Radiant not found yet';
      slot.appendChild(ctx.canvas('mu-slot-art', (g, time, wd, h) => {
        const size = Math.min(wd, h);
        if (n) drawRadiantCrystal(g, x, wd / 2, h / 2, size * 1.08, time);
        else {
          g.globalAlpha = info.open && count(x.id) > 0 ? 0.62 : 0.3;
          sparkle(g, wd / 2, h / 2, size * 0.26, '#FFDE8A');
          g.globalAlpha = 1;
        }
      }));
      slots.appendChild(slot);
    }
    box.appendChild(slots);
    const how = button(`mu-how${howOpen ? ' is-open' : ''}`, `<span>How Radiants work</span>${toIcon()}`, 'radiant-how', () => {
      howOpen = !howOpen;
      sound.ui('tick');
      ctx.refresh();
    });
    how.setAttribute('aria-expanded', String(howOpen));
    box.appendChild(how);
    if (howOpen) {
      const odds = (['COMMON', 'RARE', 'EPIC', 'MYTHIC'] as const)
        .map((r) => `<li>${rarityIcon(r)}<small>${RARITY_LABEL[r]}</small><b>1 in ${Math.round(1 / info.odds[r])}</b></li>`).join('');
      box.appendChild(el('div', 'mu-odds',
        `<p>A crystal you own can come out Radiant and pay ${RADIANT_PAY}x. The chance on a Perfect:</p><ul>${odds}</ul>` +
        `<p>A Jackpot has ${RADIANT_GRADE.JACKPOT}x that chance, a Good half, a Miss none. A place where all six shine gives 3 vault keys, once.</p>` +
        `<p class="mu-sure"><b>${info.dry}/${info.sureAt}</b> cracks since your last one. At ${info.sureAt}, the next find still missing its Radiant is Radiant.</p>`));
    }
    return box;
  };

  // ---------- the whole collection ----------
  const summary = (): HTMLElement => {
    const found = totalFound();
    const tally = [0, 0, 0];
    for (const c of CRYSTALS) for (let k = 0; k < starsOf(c.id); k++) tally[k] = (tally[k] ?? 0) + 1;
    const pays = bonus();
    const byRarity = (['COMMON', 'RARE', 'EPIC', 'MYTHIC'] as const).map((r) => {
      const all = CRYSTALS.filter((c) => c.rarity === r);
      return `<li>${rarityIcon(r)}<b>${all.filter((c) => count(c.id) > 0).length}/${all.length}</b><small>${RARITY_LABEL[r]}</small></li>`;
    }).join('');
    const box = el('section', `mu-summary${found === CRYSTALS.length ? ' is-full' : ''}`);
    box.innerHTML =
      `<span class="mu-ring" style="--p:${found / CRYSTALS.length}"><span><b>${found}</b><small>of ${CRYSTALS.length}</small></span></span>` +
      `<div class="mu-sum-main"><h3>${coinIcon()}<b>${percent(pays.all)}</b><small>coins from your museum today</small></h3>` +
      `<p class="mu-bonus"><span><b>${percent(pays.sets)}</b> sets</span><i></i><span><b>${percent(pays.stars)}</b> stars</span><i></i>` +
      `<span><b>${percent(pays.radiant)}</b> Radiant</span></p>` +
      `<p class="mu-tally">${tally.map((n, k) => `<span title="${STAR_NAMES[k]} stars">${crystalStarIcon(k + 1)}<b>${n}</b></span>`).join('')}</p></div>` +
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
        Object.values(s.discovered).join(), Object.values(s.radiant).join(), howOpen, howOpen ? s.radiantDry : 0].join('|');
    },
    render(root) {
      const head = poster();
      if (head) root.appendChild(head);
      root.append(tabs(), showcase(), set(), summary(), wall());
    },
  };
};
