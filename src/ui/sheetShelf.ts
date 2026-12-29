/**
 * The Crystals page: lit cabinets of walnut, brass and velvet. Today's wanted crystal, then one cabinet of six niches for
 * each place that has been reached, all of one height, and one line for the places still to come. A tap takes a crystal out and shows its card.
 */
import { CRYSTALS, getCrystal, getTier, TIERS } from '../data/catalog';
import { CRYSTAL_STAR_AT, CRYSTAL_STAR_BONUS, crystalStarsFor, RADIANT_ROW_BONUS, rarityOdds, SHELF_BONUS, SHELF_GEMS } from '../game/balance';
import { RADIANT_FROM_PLACE, RADIANT_GRADE, RADIANT_PAY } from '../game/radiant';
import { drawRadiantCrystal } from '../render/crystalRadiant';
import { RARITY_RANK, rarityIcon } from '../render/rarity';
import { formatNum, RARITY_LABEL } from '../shared/theme';
import type { CrystalDef, Rarity } from '../shared/types';
import { animate, button as press, centreIn, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, crossIcon, crystalsIcon, gemIcon, keyIcon, lockIcon, toIcon } from './icons';
import { button, meter } from './kit';
import { freshFinds, prism, specimenPic, turningCrystal } from './shelfCase';
import { gleamOf, storyOf } from './shelfStories';
import './shelf.css';

const FRAMES = ['bronze', 'silver', 'gold'] as const;
const RARITIES: readonly Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];
/** Vault keys for a place whose six Radiants are all found (src/vault/model.ts pays them). */
const RADIANT_ROW_KEYS = 3;
/** Fixed in shelf.css too: the page knows its length before a single picture is there. */
const ROW_HEIGHT = 306;
/** Rows that are there in the first picture of the page; the rest follow between frames. */
const AT_ONCE = 3;
const TONGS_MS = 700;
/** A full cabinet lights up niche by niche, then its ribbon unrolls. */
const LIGHT_STEP = 150;
const RIBBON_MS = 3000;

/** A ratio as percent, without float noise. */
const percent = (ratio: number): string => `+${Math.round(ratio * 1000) / 10}%`;
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${formatNum(n)} times`);

export const shelfSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  const count = (id: string): number => engine.state().discovered[id] ?? 0;
  const shining = (id: string): number => engine.state().radiant[id] ?? 0;
  const inTier = (tier: number): CrystalDef[] => getTier(tier).crystalIds.map(getCrystal);
  const foundIn = (tier: number): number => inTier(tier).filter((c) => count(c.id) > 0).length;
  const isFull = (tier: number): boolean => foundIn(tier) === getTier(tier).crystalIds.length;
  const claimed = (tier: number): boolean => engine.state().shelfClaimed.includes(tier);
  const totalFound = (): number => CRYSTALS.filter((c) => count(c.id) > 0).length;
  const wanted = (): { crystal: CrystalDef; keys: number } | null => {
    const w = engine.vault?.view().wanted;
    return w && !w.done ? { crystal: getCrystal(w.crystalId), keys: w.keys } : null;
  };

  // Where you dig comes first, then the fullest, then the next place. Decided once: no row moves while the page is open.
  const { shown, hidden } = ((): { shown: number[]; hidden: number[] } => {
    const s = engine.state();
    const first = ctx.opts.tier ?? s.selectedTier;
    const next = s.unlockedTier + 1;
    // (after a new start, places with finds in them stay)
    const seen = TIERS.map((t) => t.tier).filter((t) => t <= next || foundIn(t) > 0);
    const rank = (t: number): number => (t === first ? -100 : t === next && !foundIn(t) ? 100 : -foundIn(t));
    return { shown: seen.sort((a, b) => rank(a) - rank(b) || a - b), hidden: TIERS.map((t) => t.tier).filter((t) => !seen.includes(t)) };
  })();

  /** Roughly how many rocks at its place one of these turns up in. */
  const oneIn = (c: CrystalDef): number => {
    const s = engine.state();
    const share = rarityOdds(s.luckLevel, s.equippedHammer)[c.rarity] / inTier(c.tier).filter((x) => x.rarity === c.rarity).length;
    return Math.max(1, Math.round(1 / Math.max(1e-4, share)));
  };

  // ---------------------------------------------------------------- what is new since the last visit
  /** New since the page was last open: their niches carry a tag while it stays open. */
  const arrived = new Set<string>();
  /** Those whose moment is still to come: they stand further down the list. */
  const waiting = new Set<string>();
  /** Places completed by one of them, and not yet celebrated. */
  const completed = new Set<number>();
  /** Places that had their ribbon in this visit. */
  const feted = new Set<number>();
  const timers: number[] = [];
  const later = (ms: number, act: () => void): void => {
    timers.push(window.setTimeout(act, ms));
  };
  ctx.onDrop(() => timers.forEach((t) => window.clearTimeout(t)));

  /** The lamp of a niche flares up once. */
  const glow = (seat: HTMLElement, colour: string): void => {
    const flare = el('i', 'cb-flare');
    flare.style.setProperty('--gem', colour);
    seat.appendChild(flare);
    const an = animate(flare, [{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 0.75, offset: 0.4 }, { opacity: 0 }], { duration: 1300, easing: 'ease-out' });
    if (an) an.onfinish = an.oncancel = () => flare.remove();
    else flare.remove();
  };
  const arrive = (seat: HTMLElement, c: CrystalDef): void => {
    glow(seat, c.color);
    ctx.sparkle(seat, ['#FFF4DC', '#FFD23F', c.color]);
    sound.ui('starLand');
    if (!seat.querySelector('.cb-new')) {
      const tag = el('i', 'cb-new', 'New');
      seat.appendChild(tag);
      animate(tag, [{ transform: 'scale(0)' }, { transform: 'scale(1.2)', offset: 0.6 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    }
  };

  /** A place's set is complete: its niches light up one after another and a ribbon unrolls across the cabinet. */
  const celebrate = (row: HTMLElement, tier: number): void => {
    completed.delete(tier);
    if (reducedMotion()) return;
    const seats = [...row.querySelectorAll<HTMLElement>('.cb-seat')];
    seats.forEach((seat, i) => later(i * LIGHT_STEP, () => {
      if (!seat.isConnected) return;
      glow(seat, '#FFD23F');
      animate(seat.querySelector('.cb-pic')!, [{ transform: 'none' }, { transform: 'translateY(-9px) scale(1.07)', offset: 0.4 }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' });
      sound.ui('sealStep');
    }));
    later(seats.length * LIGHT_STEP + 80, () => {
      if (!row.isConnected) return;
      const ribbon = el('div', 'cb-ribbon', `<i class="cb-tail"></i><i class="cb-tail is-right"></i><div class="cb-band"><b>${getTier(tier).place} complete</b></div>`);
      row.appendChild(ribbon);
      sound.ui('placeSeal');
      const o = { duration: RIBBON_MS, fill: 'both' as const };
      const roll = 'cubic-bezier(.2,.8,.3,1)';
      const shut = 'inset(-4px 50% -8px 50%)';
      const wide = 'inset(-4px 0% -8px 0%)';
      const an = animate(ribbon, [
        { clipPath: shut, easing: roll }, { clipPath: wide, offset: 0.16 }, { clipPath: wide, offset: 0.88, easing: 'ease-in' }, { clipPath: shut },
      ], o);
      later(260, () => ctx.sparkle(ribbon, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8']));
      if (an) an.onfinish = an.oncancel = () => ribbon.remove();
      else ribbon.remove();
    });
  };

  /** Further down the list a new crystal has its moment when its shelf comes into sight, and so has a full cabinet. */
  let eye: IntersectionObserver | null = null;
  const watch = (row: HTMLElement): void => {
    if (typeof IntersectionObserver === 'undefined') return;
    eye ??= new IntersectionObserver((seen) => {
      for (const e of seen) {
        if (!e.isIntersecting) continue;
        eye?.unobserve(e.target);
        const node = e.target as HTMLElement;
        const seats = [...node.querySelectorAll<HTMLElement>('.cb-seat[data-id]')].filter((b) => waiting.delete(b.dataset.id!));
        seats.forEach((seat, i) => {
          const pic = seat.querySelector('.cb-pic');
          const from = 120 + i * 220;
          if (pic) {
            animate(pic, [
              { transform: 'translateY(-70px) scale(1.25)', opacity: 0, easing: 'cubic-bezier(.4,0,.8,1)' },
              { transform: 'none', opacity: 1, offset: 0.7 }, { transform: 'translateY(-4px)', offset: 0.85 }, { transform: 'none' },
            ], { duration: 520, delay: from, fill: 'backwards' });
          }
          later(from + 360, () => seat.isConnected && arrive(seat, getCrystal(seat.dataset.id!)));
        });
        const tier = Number(node.dataset.tier);
        if (completed.has(tier)) later(seats.length ? seats.length * 220 + 900 : 200, () => node.isConnected && celebrate(node, tier));
      }
    }, { root: ctx.page.body, threshold: 0.75 });
    eye.observe(row);
  };
  ctx.onDrop(() => eye?.disconnect());

  // ---------------------------------------------------------------- the card
  let card: HTMLElement | null = null;
  let stopCard: (() => void) | null = null;
  const closeCard = (): void => {
    const node = card;
    if (!node) return;
    card = null;
    stopCard?.();
    stopCard = null;
    node.classList.add('is-leaving');
    window.setTimeout(() => node.remove(), 150);
  };

  /** One card at a time over the cabinet. A tap beside it puts the crystal back. */
  const lay = (label: string, testid: string, fill: (box: HTMLElement) => void): HTMLElement => {
    const again = !!card;
    stopCard?.();
    stopCard = null;
    card?.remove();
    const veil = el('div', `cb-veil${again ? ' is-swap' : ''}`);
    const box = el('div', 'cb-card', '', testid);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', label);
    const shut = (): void => {
      sound.ui('close');
      closeCard();
    };
    const x = press('cb-x', `<span>${crossIcon()}</span>`, 'crystal-close', shut);
    x.setAttribute('aria-label', 'Close');
    fill(box);
    box.appendChild(x);
    veil.appendChild(box);
    veil.tabIndex = -1;
    veil.addEventListener('click', (ev) => {
      if (ev.target === veil) shut();
    });
    veil.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      ev.stopPropagation();
      shut();
    });
    ctx.page.el.appendChild(veil);
    card = veil;
    veil.focus({ preventScroll: true });
    return box;
  };

  const openCrystal = (c: CrystalDef): void => {
    const n = count(c.id);
    const have = n > 0;
    const place = getTier(c.tier).place;
    const shines = shining(c.id);
    const row = inTier(c.tier);
    lay(have ? c.name : `${RARITY_LABEL[c.rarity]} crystal, not found yet`, 'crystal-card', (box) => {
      box.classList.add(`r-${c.rarity.toLowerCase()}`);
      const stage = el('div', 'cb-stage', '<i class="cb-beam"></i>');
      const piece = turningCrystal(c, have);
      stage.appendChild(piece.node);
      if (arrived.has(c.id)) stage.appendChild(el('i', 'cb-stamp', 'New for<br>your shelf'));
      for (const [d, name] of [[-1, 'Crystal before'], [1, 'Next crystal']] as const) {
        const b = press(`cb-step ${d < 0 ? 'is-prev' : 'is-next'}`, toIcon(), d < 0 ? 'crystal-prev' : 'crystal-next', () => {
          sound.ui('pageTurn');
          openCrystal(row[(row.indexOf(c) + d + row.length) % row.length]!);
        });
        b.setAttribute('aria-label', name);
        stage.appendChild(b);
      }

      const words = el('div', 'cb-words');
      words.appendChild(el('h3', '', have ? c.name : 'Not found yet'));
      words.appendChild(el('p', 'cb-kind', `${rarityIcon(c.rarity)}<span>${have
        ? `${RARITY_LABEL[c.rarity]}, ${place}`
        : `${place}, ${RARITY_LABEL[c.rarity]}, about 1 in ${formatNum(oneIn(c))}`}</span>`));
      words.appendChild(el('q', '', have ? storyOf(c) : `Something ${gleamOf(c)} gleams in the dark.`));
      if (have) {
        const best = engine.state().records.bestSize[c.id] ?? 0;
        words.appendChild(el('p', 'cb-facts', `Found <b>${times(n)}</b>${best ? `, heaviest <b>${formatNum(best)} g</b>` : ''}`));
        const won = crystalStarsFor(n);
        const goal = CRYSTAL_STAR_AT[won];
        const line = el('div', `cb-frame is-${FRAMES[won - 1] ?? 'none'}`, '<i></i>');
        const far = meter(n, goal ?? n);
        far.el.querySelector('small')!.textContent = goal === undefined ? 'Gold frame' : `${formatNum(goal - n)} more to ${FRAMES[won]}: ${percent(CRYSTAL_STAR_BONUS)} coins`;
        line.appendChild(far.el);
        words.appendChild(line);
      }
      if (shines) {
        let radiant = false;
        const swap = press('cb-shine', `${prism([true, true, true, true, true, true])}<span></span>`, 'crystal-radiant', () => {
          radiant = !radiant;
          show();
          sound.ui(radiant ? 'radiantChime' : 'tick');
        });
        const plain = piece.face.firstElementChild!;
        let art: HTMLElement | null = null;
        const show = (): void => {
          swap.querySelector('span')!.textContent = radiant ? 'See it plain' : `Radiant, found ${times(shines)}`;
          swap.setAttribute('aria-pressed', String(radiant));
          if (radiant && !art) {
            art = el('canvas', 'cb-big');
            stopCard = ctx.art.add(art as HTMLCanvasElement, (g, time, w, h) => drawRadiantCrystal(g, c, w / 2, h / 2, Math.min(w, h) * 0.94, time));
          }
          if (!radiant) {
            stopCard?.();
            stopCard = null;
            art = null;
          }
          piece.face.replaceChildren(radiant ? art! : plain);
          stage.classList.toggle('is-radiant', radiant);
        };
        show();
        words.appendChild(swap);
      }
      box.append(stage, words);
    });
  };

  const openRadiants = (tier: number): void => {
    const info = engine.radiantInfo();
    const all = inTier(tier);
    const n = all.filter((c) => shining(c.id) > 0).length;
    lay('Radiant crystals', 'radiant-card', (box) => {
      box.classList.add('is-radiants');
      const stage = el('div', 'cb-stage', `<i class="cb-beam"></i>${prism(all.map((c) => shining(c.id) > 0))}`);
      const words = el('div', 'cb-words');
      words.append(
        el('h3', '', `Radiant ${n} of ${all.length}`),
        el('p', 'cb-kind', `<span>${getTier(tier).place}</span>`),
        el('p', 'cb-prize', n === all.length
          ? `${checkIcon()}<span>All six shine: ${percent(RADIANT_ROW_BONUS)} coins</span>`
          : `<span>All six: ${RADIANT_ROW_KEYS} keys</span>${keyIcon()}<span>and ${percent(RADIANT_ROW_BONUS)} coins</span>`),
        el('p', 'cb-facts', info.open
          ? `A crystal you own can come out Radiant and pay ${RADIANT_PAY} times. On a Perfect:`
          : `A crystal you own can come out Radiant and pay ${RADIANT_PAY} times. They wake at place ${RADIANT_FROM_PLACE}.`),
        el('ul', 'cb-odds', RARITIES.map((r) => `<li>${rarityIcon(r)}<b>1 in ${Math.round(1 / info.odds[r])}</b></li>`).join('')),
        el('p', 'cb-small', `A Jackpot has ${RADIANT_GRADE.JACKPOT} times that chance, a Good half. After ${info.sureAt} rocks without one it is certain: ${info.dry} so far.`),
      );
      box.append(stage, words);
    });
  };

  // ---------------------------------------------------------------- today's wanted crystal
  const strip = (): HTMLElement | null => {
    const w = wanted();
    if (!w) return null;
    const c = w.crystal;
    const have = count(c.id) > 0;
    const pays = `${w.keys} ${w.keys === 1 ? 'key' : 'keys'}`;
    const b = press('cb-wanted', '', 'shelf-wanted', () => {
      sound.ui('pageTurn');
      openCrystal(c);
    });
    const art = el('span', 'cb-wanted-art');
    art.appendChild(specimenPic(c, have));
    b.append(art, el('span', 'cb-wanted-words', `<b>Wanted: ${c.name}</b><small>Today in ${getTier(c.tier).place}</small>`), el('i', 'cb-wanted-key', `${keyIcon()}<b>+${w.keys}</b>`));
    b.setAttribute('aria-label', `Wanted today: ${c.name} in ${getTier(c.tier).place}, pays ${pays}`);
    return b;
  };

  // ---------------------------------------------------------------- one shelf
  const fillRow = (node: HTMLElement, tier: number, at: number): void => {
    const s = engine.state();
    const place = getTier(tier);
    const all = inTier(tier);
    const found = foundIn(tier);
    const full = isFull(tier);
    const away = tier > s.unlockedTier && !found;
    const w = wanted()?.crystal.id;
    node.className = `cb-row${full ? ' is-full' : ''}${away ? ' is-away' : ''}`;
    node.dataset.testid = `shelf-row-${tier}`;
    node.dataset.tier = String(tier);
    node.style.setProperty('--place', place.accent);
    const head = el('header', 'cb-head', `<h3>${place.place}</h3>`);
    head.appendChild(full && claimed(tier) ? el('p', 'cb-plate', `${percent(SHELF_BONUS)}<small>coins</small>`) : el('p', 'cb-next', away ? 'Next' : ''));
    const bay = el('div', 'cb-bay');
    // the light walks over one crystal of the row: a Radiant one if there is any, else the rarest
    const best = all.filter((c) => count(c.id) > 0).sort((a, b) => +!!shining(b.id) - +!!shining(a.id) || RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity])[0];
    for (const c of all) {
      const n = count(c.id);
      const b = press(`cb-seat${n ? '' : ' is-missing'}`, '', 'pedestal', () => {
        sound.ui(c === best ? 'radiantChime' : 'pageTurn');
        openCrystal(c);
      });
      b.dataset.id = c.id;
      const won = crystalStarsFor(n);
      if (n) b.appendChild(el('i', 'cb-lit'));
      if (won) b.appendChild(el('i', `cb-ring is-${FRAMES[won - 1]}`));
      b.appendChild(specimenPic(c, n > 0));
      if (c === best) {
        const glint = el('i', 'cb-glint');
        glint.style.animationDelay = `${1.4 + at * 2.3}s`;
        b.appendChild(glint);
      }
      if (c.id === w) b.appendChild(el('i', 'cb-tag', keyIcon()));
      if (arrived.has(c.id) && !waiting.has(c.id)) b.appendChild(el('i', 'cb-new', 'New'));
      b.setAttribute('aria-label', n
        ? `${c.name}, ${RARITY_LABEL[c.rarity]}, found ${times(n)}, ${FRAMES[won - 1]} frame`
        : `${RARITY_LABEL[c.rarity]} crystal, not found yet`);
      bay.appendChild(b);
    }
    if (full) {
      const lit = all.map((c) => shining(c.id) > 0);
      const n = lit.filter(Boolean).length;
      const b = press(`cb-hole${n === lit.length ? ' is-lit' : ''}`, prism(lit), `radiant-${tier}`, () => {
        sound.ui(n ? 'radiantChime' : 'pageTurn');
        openRadiants(tier);
      });
      b.setAttribute('aria-label', `Radiant ${n} of ${lit.length}, all six: ${RADIANT_ROW_KEYS} keys`);
      head.appendChild(b);
    // (an empty place shows nothing: no "0/6")
    } else head.appendChild(el('span', 'cb-hole', away ? lockIcon() : found ? `<b>${found}/${all.length}</b>` : ''));
    node.replaceChildren(bay, head);
    if (completed.has(tier) || all.some((c) => waiting.has(c.id))) watch(node);
  };

  /** The places still to come: a closed door for each, its rarest crystal a dark shape behind the glass. */
  const doors = (): HTMLElement => {
    const list = el('ul', 'cb-doors', '', 'shelf-doors');
    list.setAttribute('aria-label', 'Places still to come');
    for (const tier of hidden) {
      const li = el('li', 'cb-door', `<i class="cb-pane"></i><b>${getTier(tier).place}</b>`);
      const rarest = inTier(tier).reduce((a, b) => (RARITY_RANK[b.rarity] > RARITY_RANK[a.rarity] ? b : a));
      li.firstElementChild!.appendChild(specimenPic(rarest, false));
      list.appendChild(li);
    }
    return list;
  };

  // ---------------------------------------------------------------- what a full shelf pays, at the foot
  const foot = (): void => {
    const tier = shown.find((t) => !claimed(t) && isFull(t));
    const { foot: node } = ctx.page;
    if (tier === undefined) return node.replaceChildren();
    const b = button({
      kind: 'claim', label: `Collect ${SHELF_GEMS}`, price: gemIcon(), note: `${getTier(tier).place} is complete: ${percent(SHELF_BONUS)} coins`, testid: 'shelf-claim',
      onClick: () => {
        const from = centreIn(ctx.root, b);
        if (!engine.claimShelf(tier)) return;
        sound.ui('claim');
        ctx.refresh();
        // a shelf that had no ribbon yet (full since long ago) gets it now
        const row = ctx.page.body.querySelector<HTMLElement>(`[data-testid="shelf-row-${tier}"]`);
        if (row && !feted.has(tier)) {
          feted.add(tier);
          celebrate(row, tier);
        }
        const lamp = ctx.page.body.querySelector(`[data-testid="shelf-row-${tier}"] .cb-head`);
        if (lamp && from) ctx.sparkle(lamp, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8']);
      },
    });
    b.classList.add('cb-claim');
    node.replaceChildren(b);
  };

  /** New finds come to their shelf in the smith's tongs, once. */
  const setDown = (root: HTMLElement): void => {
    const fresh = freshFinds(CRYSTALS.filter((c) => count(c.id) > 0).map((c) => c.id));
    if (!fresh.size) return;
    for (const id of fresh) arrived.add(id);
    if (reducedMotion()) return;
    for (const id of fresh) waiting.add(id);
    for (const tier of shown) {
      if (!isFull(tier) || !inTier(tier).some((c) => fresh.has(c.id))) continue;
      completed.add(tier);
      feted.add(tier);
    }
    const view = root.getBoundingClientRect();
    const seats = [...root.querySelectorAll<HTMLElement>('.cb-seat[data-id]')].filter((b) => {
      const r = b.getBoundingClientRect();
      return fresh.has(b.dataset.id!) && r.top >= view.top && r.bottom <= view.bottom;
    }).slice(0, 3);
    for (const seat of seats) waiting.delete(seat.dataset.id!);
    seats.forEach((seat, i) => {
      const pic = seat.querySelector('.cb-pic');
      if (!pic) return;
      const o = { duration: TONGS_MS, delay: 160 + i * 260, fill: 'backwards' as const, easing: 'linear' };
      const tongs = el('i', 'cb-tongs');
      // on the page, not in the list: over the first shelf they reach past the list's upper edge
      const at = seat.getBoundingClientRect();
      const whole = ctx.page.el.getBoundingClientRect();
      tongs.style.left = `${at.left - whole.left + at.width / 2}px`;
      tongs.style.top = `${at.bottom - whole.top}px`;
      ctx.page.el.appendChild(tongs);
      seat.classList.add('is-landing');
      animate(pic, [
        { transform: 'translateY(-64px)', opacity: 0, easing: 'cubic-bezier(.3,.1,.4,1)' },
        { transform: 'translateY(-44px)', opacity: 1, offset: 0.16, easing: 'cubic-bezier(.4,0,.7,1)' },
        { transform: 'translateY(0)', offset: 0.56, easing: 'ease-out' },
        { transform: 'translateY(-2px)', offset: 0.64, easing: 'ease-in' },
        { transform: 'translateY(0)', offset: 0.72 },
        { transform: 'translateY(0)' },
      ], o);
      const lift = animate(tongs, [
        { transform: 'translateY(-64px)', opacity: 0, easing: 'cubic-bezier(.3,.1,.4,1)' },
        { transform: 'translateY(-44px)', opacity: 1, offset: 0.16, easing: 'cubic-bezier(.4,0,.7,1)' },
        { transform: 'translateY(0)', opacity: 1, offset: 0.56 },
        { transform: 'translateY(0) scaleX(1.16)', opacity: 1, offset: 0.68, easing: 'ease-in' },
        { transform: 'translateY(-52px) scaleX(1.16)', opacity: 0 },
      ], o);
      later(o.delay + TONGS_MS * 0.6, () => seat.isConnected && arrive(seat, getCrystal(seat.dataset.id!)));
      const still = new AbortController();
      const done = (): void => {
        still.abort();
        tongs.remove();
        seat.classList.remove('is-landing');
      };
      if (lift) {
        lift.onfinish = lift.oncancel = done;
        // a list that moves takes the shelf from under them
        ctx.page.body.addEventListener('scroll', () => lift.cancel(), { signal: still.signal, passive: true });
        ctx.onDrop(done);
      } else done();
    });
    // the rest when their shelf comes into sight; a set they completed after the last has landed
    const landed = seats.length ? 160 + seats.length * 260 + TONGS_MS : 0;
    later(landed, () => root.querySelectorAll<HTMLElement>('.cb-row').forEach((row) => {
      if (completed.has(Number(row.dataset.tier)) || [...row.querySelectorAll<HTMLElement>('.cb-seat')].some((b) => waiting.has(b.dataset.id!))) watch(row);
    }));
  };

  return {
    title: 'Crystals',
    icon: crystalsIcon(),
    wallet: () => `<span>${totalFound()} of ${CRYSTALS.length}</span>`,
    signature() {
      const s = engine.state();
      return [s.unlockedTier, s.shelfClaimed.length, wanted()?.crystal.id, Object.values(s.discovered).join(), Object.values(s.radiant).join()].join('|');
    },
    render(root) {
      closeCard();
      const s = engine.state();
      const top = strip();
      if (top) root.appendChild(top);
      const list = el('div', 'cb-rows');
      shown.forEach((tier, i) => {
        if (i < AT_ONCE) {
          const node = el('section');
          fillRow(node, tier, i);
          list.appendChild(node);
        } else {
          list.appendChild(ctx.later(ROW_HEIGHT, (box) => {
            const node = el('section');
            fillRow(node, tier, i);
            box.appendChild(node);
          }));
        }
      });
      root.appendChild(list);
      if (hidden.length) root.appendChild(doors());
      const lines: string[] = [];
      const stars = CRYSTALS.reduce((n, c) => n + crystalStarsFor(count(c.id)), 0) * CRYSTAL_STAR_BONUS;
      if (stars) {
        const rows = engine.radiantInfo().rows.filter((r) => r.full).length * RADIANT_ROW_BONUS;
        const pays = (1 + s.shelfClaimed.length * SHELF_BONUS + rows) * (1 + stars) - 1;
        lines.push(`<span>Your crystals pay ${percent(pays)} coins</span>`);
      }
      if (lines.length) root.appendChild(el('p', 'cb-fold', lines.join('')));
      foot();
    },
    shown: setDown,
  };
};
