/**
 * Buddies: who comes along, and what the next one needs. One page that never scrolls: the chosen buddy alive on the
 * felt, the five steps of his mastery, what he does for you, everybody there is by rarity, and the egg in the nest.
 * A tap chooses, a second tap brings along. Nobody is named by hand here: the list is the roster, and whoever has
 * no module yet is shown by his egg and promised to nobody.
 */
import { castIds, buddyModule } from '../buddy/cast';
import { drawCushion, warmHatch } from '../buddy/hatch';
import { CRACK_AT, EGG_ODDS, EPIC_SURE_AFTER, FEATS, featProgress, isReady, nestEgg, rocksToEgg } from '../buddy/eggs';
import { lender, MASTERY_AT, masteryProgress, perkAmount, perkShare, perkText } from '../buddy/mastery';
import { buddyPortrait, createFigure, eggPicture, fitFigure, HUE, partsReady, perkIcon, RARITY_WORD, wearHue, type Figure } from '../buddy/portrait';
import { BUDDIES, getBuddy, HATCHABLE, OLD_FORMS, type BuddyDef, type BuddyId, type BuddyRarity } from '../buddy/roster';
import { borrow, TRICK_FROM } from '../buddy/stage';
import { TITANS } from '../titan/data';
import { preloadSprites } from '../render/sprites';
import { formatNum } from '../shared/theme';
import { seeHatchAgain } from './celebrate';
import { animate, button, el, pop, reducedMotion, setClass, setText } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, buddyIcon, replayIcon, starIcon, trophyIcon } from './icons';
import { button as action, stateLine } from './kit';
import './buddies.css';

/** What each step brings, as the end of "Next: ...". */
const GIFTS = ['a first skill', 'a trick', 'an outfit', 'the full skill', 'a golden glow'] as const;
/** "2 of 9 Titans": what a deed counts. */
const COUNTS = { furnace: '', deep15: 'floors', prism3: 'rows', titans3: 'Titans' } as const;
/** Where its Titan stands. */
const FURNACE_PLACE = 6;

/** Whoever can be in an egg today: he has a module, or an old form that stands in for one. */
const canHatch = (id: BuddyId): boolean => castIds().has(id) || OLD_FORMS.some((f) => f.id === id);

/** The odds as they are now: a rarity nobody can come from yet leaves its part to the others. */
export function oddsNow(kind: 'workshop' | 'place', can: (id: BuddyId) => boolean = canHatch): Array<{ rarity: BuddyRarity; percent: number }> {
  const open = (['COMMON', 'RARE', 'EPIC'] as const).filter((r) => EGG_ODDS[kind][r] > 0 && HATCHABLE.some((b) => b.rarity === r && can(b.id)));
  const all = open.reduce((sum, r) => sum + EGG_ODDS[kind][r], 0);
  return open.map((rarity) => ({ rarity, percent: Math.round((EGG_ODDS[kind][rarity] / all) * 100) }));
}

/** What the page says about how somebody still missing is met. */
export function wayTo(def: BuddyDef, can: (id: BuddyId) => boolean = canHatch): string {
  if (!can(def.id)) return 'Not in any egg yet';
  return def.feat ? FEATS[def.feat].line : 'Hatches from eggs';
}

export const buddiesSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  const calm = reducedMotion();
  const save = () => engine.state().buddies;
  let chosen: BuddyId = save().lead ?? 'pip';
  let led = save().lead;
  /** A step of the mastery whose gift is being read, or null for the skill. */
  let reading: number | null = null;
  let odds = false;
  let figure: Figure | null = null;
  let figureOf = '';
  let sync = (): void => undefined;
  /** Whose pictures the page keeps just now, and how to give them back. */
  let shown: BuddyId | null = null;
  let giveBack: Array<() => void> = [];
  const keepOnly = (id: BuddyId | null): void => {
    if (id === shown) return;
    const before = giveBack;
    shown = id;
    // a look around the grid should not leave everybody in a phone's memory
    giveBack = id ? [borrow(`buddy/${id}_`, 8), borrow('buddyhatch/stage_cushion', 8)] : [];
    for (const back of before) back();
    if (!id) return;
    void partsReady(id);
    void preloadSprites('buddyhatch/stage_cushion');
  };

  const choose = (id: BuddyId): void => {
    chosen = id;
    reading = null;
    odds = false;
    engine.meet(id);
    sync();
  };

  const bring = (id: BuddyId, slot: 0 | 1 | 2, from: Element): void => {
    if (!engine.bring(id, slot)) return;
    figure?.greet();
    if (slot === 0) sound.ui('buddyCall');
    ctx.sparkle(from, [HUE[getBuddy(id).rarity][1], '#FFF0B4', '#FFC53F']);
    ctx.refresh();
  };

  const go = (def: BuddyDef): void => {
    const s = engine.state();
    switch (def.feat) {
      case 'furnace': return ctx.open('map', { tier: FURNACE_PLACE });
      case 'prism3': return ctx.open('shelf');
      case 'titans3': return ctx.open('map', { tier: Math.min(s.unlockedTier, TITANS.find((t) => (s.titan.medals[t.tier - 1] ?? 0) < 3)?.tier ?? 1) });
      case 'deep15': return void ctx.root.dispatchEvent(new CustomEvent('go-dig'));
      default:
    }
  };

  return {
    title: 'Buddies',
    icon: '',
    signature: () => {
      const b = save();
      return JSON.stringify([b.lead, b.helpers, b.owned, b.meter, b.eggs, chosen]);
    },
    patch: () => sync(),
    away: () => {
      keepOnly(null);
      figure = null;
      figureOf = ''; // made anew at the next visit, with the gold edge a master lost meanwhile
    },
    render(root) {
      root.classList.add('bd-body');

      // ---------- the stage ----------
      const stage = el('div', 'bd-stage');
      const light = el('i', 'bd-light');
      const shape = el('div', 'bd-shape');
      const blurb = el('p', 'bd-blurb');
      const plate = el('div', 'bd-name', '<b></b><span class="bd-plate"></span>', 'buddy-name');
      const again = button('bd-again', `${replayIcon()}<span>See it hatch</span>`, 'buddy-again', () => {
        void warmHatch(chosen);
        seeHatchAgain(chosen);
      });
      let was = 0;
      let size = 0;
      let below = 58;
      let sizedFor = '';
      const canvas = ctx.canvas('bd-canvas', (c, _t, w, h, age) => {
        const dt = Math.min(0.05, Math.max(0, age - was));
        was = age;
        if (!figure) return;
        if (sizedFor !== `${chosen}|${w}|${h}`) {
          sizedFor = `${chosen}|${w}|${h}`;
          // his feet clear of his name, also where it takes two lines
          below = Math.max(h < 200 ? 50 : 58, plate.offsetHeight + (h < 200 ? 20 : 23));
          size = fitFigure(chosen, w - 40, h - below - (h < 200 ? 6 : 22), 260, masteryProgress(save().owned[chosen]?.rocks ?? 0).step >= TRICK_FROM);
        }
        const y = h - below;
        drawCushion(c, w / 2, y, size / 100);
        figure.draw(c, w / 2, y + 2, size, dt);
      });
      const spots = ([1, 2] as const).map((slot) => {
        const b = button(`bd-spot is-${slot === 1 ? 'left' : 'right'}`, '', `buddy-helper-${slot}`, () => {
          const s = save();
          const there = s.helpers[slot - 1];
          const free = !!s.owned[chosen] && s.lead !== chosen && !s.helpers.includes(chosen);
          if (free) bring(chosen, (there ? slot : s.helpers.length + 1) as 1 | 2, b);
          else if (there) {
            sound.ui('tap');
            choose(there);
          } else {
            ctx.denied(b);
            fact.querySelector('b')!.textContent = s.lead === chosen ? 'Choose a second buddy first' : 'Hatch this one first';
          }
        });
        return b;
      });
      stage.append(light, shape, canvas, blurb, again, ...spots, plate);
      const near = (ev: PointerEvent): void => {
        const box = stage.getBoundingClientRect();
        figure?.look((ev.clientX - box.left - box.width / 2) / (box.width * 0.45));
      };
      ctx.page.el.addEventListener('pointermove', near);
      ctx.onDrop(() => {
        ctx.page.el.removeEventListener('pointermove', near);
        keepOnly(null);
      });
      stage.addEventListener('pointerdown', (ev) => {
        near(ev);
        if ((ev.target as Element).closest('button') || !figure) return;
        figure.greet();
        sound.ui('buddyCall');
      });

      // ---------- mastery ----------
      const track = el('div', 'bd-track', '<span class="bd-rail"><i></i></span>', 'buddy-mastery');
      const rail = track.querySelector<HTMLElement>('.bd-rail > i')!;
      const steps = MASTERY_AT.map((_, i) => {
        const b = button('bd-step', '<i></i>', `buddy-step-${i + 1}`, () => {
          sound.ui('tap');
          reading = reading === i ? null : i;
          sync();
          pop(b, 1.12, 240);
        });
        track.append(b);
        return b;
      });
      const count = el('p', 'bd-count');
      const fact = el('div', 'bd-fact', '<i></i><b></b><em></em>', 'buddy-perk');

      // ---------- everybody ----------
      const grid = el('div', 'bd-grid', '', 'buddy-grid');
      const cells = BUDDIES.map((def) => {
        const c = button('bd-cell', '', `buddy-${def.id}`, () => {
          const mine = save().owned[def.id];
          if (chosen === def.id && mine && save().lead !== def.id) return bring(def.id, 0, c);
          sound.ui('tap');
          choose(def.id);
          if (mine) figure?.greet();
        });
        wearHue(c, def.rarity);
        grid.append(c);
        return { def, c, drawn: '' };
      });
      const eggCell = button('bd-cell is-nest', '', 'buddy-eggs', () => {
        sound.ui('tap');
        odds = !odds;
        sync();
      });
      grid.append(eggCell);
      const table = el('div', 'bd-odds', '', 'buddy-odds');

      const eggLine = el('div', 'bd-next', '<b></b>', 'buddy-next-egg');
      const oddsBtn = button('bd-link', 'Odds', 'buddy-odds-btn', () => {
        const ready = save().eggs.some(isReady);
        if (ready) {
          ctx.close();
          engine.hatch();
          return;
        }
        sound.ui('tap');
        odds = !odds;
        sync();
      });
      eggLine.append(oddsBtn);
      const board = el('div', 'bd-board');
      board.append(grid, table);
      root.append(stage, track, count, fact, board, eggLine);

      const foot = el('div', 'bd-foot');
      ctx.page.foot.replaceChildren(foot);
      let footSig = '';
      let nestSig = '';

      const syncFoot = (def: BuddyDef, owned: boolean): void => {
        const s = save();
        const state = engine.state();
        const laid = !!def.feat && s.feats.includes(def.feat);
        const can = canHatch(def.id);
        const p = def.feat ? featProgress(state, def.feat) : null;
        const sig = [def.id, owned, s.lead === def.id, laid, p?.have].join();
        if (sig === footSig) return;
        footSig = sig;
        foot.replaceChildren();
        if (owned && s.lead === def.id) foot.append(stateLine('At your bench'));
        else if (owned) {
          const b = action({ kind: 'go', label: 'Bring to the bench', testid: 'buddy-bring', onClick: () => bring(chosen, 0, b) });
          foot.append(b);
        } else if (laid) foot.append(el('p', 'bd-way', `<b>In your nest</b><small>Open rocks to warm the egg</small>`));
        else {
          const count = p && COUNTS[def.feat!] && can ? `${formatNum(p.have)} of ${formatNum(p.need)} ${COUNTS[def.feat!]}` : '';
          const more = !can ? 'Its egg is still to come' : def.feat ? count : 'A new one every 400 rocks';
          const way = el('p', 'bd-way', '<b></b><small></small>');
          way.querySelector('b')!.textContent = wayTo(def);
          way.querySelector('small')!.textContent = more;
          foot.append(way);
          const open = def.feat !== 'deep15' || engine.dig.view().unlocked;
          if (def.feat && can && open) foot.append(action({ kind: 'go', label: 'Go', testid: 'buddy-go', onClick: () => go(def) }));
        }
      };

      const syncEggs = (): void => {
        const s = save();
        const egg = nestEgg(s);
        const ready = !!egg && isReady(egg);
        const left = egg ? Math.max(1, egg.need - egg.rocks) : 0;
        const next = rocksToEgg(s);
        const rocks = (n: number): string => `${n} ${n === 1 ? 'rock' : 'rocks'}`;
        const more = s.eggs.length - 1;
        setText(eggLine.querySelector('b')!, ready ? 'Your egg is ready'
          : egg ? `Egg hatches in ${rocks(left)}${more > 0 ? `, ${more} more` : ''}` : `Next egg in ${rocks(next)}`);
        setText(oddsBtn, ready ? 'Hatch it' : odds ? 'Close' : 'Odds');
        setClass(oddsBtn, 'is-go', ready);
        setClass(board, 'is-odds', odds);
        table.inert = !odds;
        grid.inert = odds;
        const rarity = egg?.holds ? getBuddy(egg.holds).rarity : 'COMMON';
        const cracks = egg ? CRACK_AT.filter((at) => egg.rocks >= Math.round(at * egg.need)).length : 0;
        const sig = `${egg ? rarity : ''}|${s.eggs.length}|${cracks}`;
        if (sig !== nestSig) {
          nestSig = sig;
          eggCell.replaceChildren(eggPicture(rarity));
          eggCell.dataset.cracks = String(cracks);
          setClass(eggCell, 'is-empty', !egg);
          if (s.eggs.length > 1) eggCell.append(el('em', 'bd-many', String(s.eggs.length)));
          wearHue(eggCell, rarity);
        }
        eggCell.setAttribute('aria-label', `The nest: ${eggLine.querySelector('b')!.textContent}. Show the odds`);
        if (!odds) return;
        const row = (kind: 'workshop' | 'place'): string => oddsNow(kind).map(({ rarity: r, percent }) =>
          `<li style="--hue:${HUE[r][1]};--hue-dark:${HUE[r][0]}"><b>${percent}%</b>${RARITY_WORD[r]}</li>`).join('');
        table.innerHTML = `<h4>What is in an egg?</h4><ul>${row('workshop')}</ul>
          <p>From a full shelf or a finished place:</p><ul>${row('place')}</ul>
          <p>Epic for sure after ${EPIC_SURE_AFTER} eggs without (now ${s.sinceEpic}).<br>No repeats until a rarity is complete.</p>`;
      };

      sync = (): void => {
        const s = save();
        if (s.lead !== led) {
          led = s.lead;
          if (led) chosen = led;
          reading = null;
        }
        const def = getBuddy(chosen);
        const mine = s.owned[chosen];
        const rocks = mine?.rocks ?? 0;
        const p = masteryProgress(rocks);
        wearHue(root, def.rarity);
        setClass(root, 'is-missing', !mine);

        // who stands there
        keepOnly(mine ? chosen : null);
        const who = `${chosen}|${mine ? p.step : 'x'}`;
        if (who !== figureOf) {
          const changed = figureOf !== '';
          figureOf = who;
          figure = mine ? createFigure(chosen, rocks, calm) : null;
          shape.replaceChildren(...(mine ? [] : [buddyPortrait(chosen, 200, { shade: true })]));
          if (changed) {
            animate(mine ? canvas : shape, [{ transform: 'translateY(16px) scale(0.94)', opacity: 0.2 }, { transform: 'none', opacity: 1 }],
              { duration: 240, easing: 'cubic-bezier(.3,1.3,.5,1)' });
          }
          plate.querySelector('b')!.textContent = def.name;
          setClass(plate, 'is-long', def.name.length > 16);
          plate.querySelector('span')!.textContent = RARITY_WORD[def.rarity];
          blurb.textContent = mine ? def.blurb : '';
        }
        again.hidden = !mine || !buddyModule(chosen);

        // helpers
        spots.forEach((b, i) => {
          const there = s.helpers[i];
          const free = !!mine && s.lead !== chosen && !s.helpers.includes(chosen);
          const sig = `${there ?? ''}|${free}`;
          if (b.dataset.who === sig) return;
          b.dataset.who = sig;
          b.replaceChildren(there ? buddyPortrait(there, 46) : el('i', 'bd-plus', '+'), el('small', '', free && there ? 'Swap' : 'Helper'));
          setClass(b, 'is-taken', !!there);
          setClass(b, 'is-open', free);
          b.setAttribute('aria-label', free ? `${def.name} comes along as a helper${there ? ` instead of ${getBuddy(there).name}` : ''}`
            : there ? `Helper: ${getBuddy(there).name}` : 'Room for a helper');
        });

        // mastery
        const pics = [perkIcon(chosen), starIcon(), buddyIcon(), perkIcon(chosen), trophyIcon()];
        steps.forEach((b, i) => {
          const face = b.firstElementChild!;
          if (b.dataset.of !== `${chosen}`) {
            b.dataset.of = chosen;
            face.innerHTML = pics[i]!;
          }
          setClass(b, 'is-got', !!mine && p.step > i);
          setClass(b, 'is-next', !!mine && p.step === i);
          setClass(b, 'is-read', reading === i);
          b.setAttribute('aria-label', `Step ${i + 1}, ${formatNum(MASTERY_AT[i]!)} rocks: ${GIFTS[i]}${mine && p.step > i ? ', reached' : ''}`);
        });
        rail.style.transform = `translateX(${(mine ? ((p.step + (p.step < 5 ? p.ratio : 0)) / 5) * 100 : 0) - 100}%)`;
        setText(count, !mine ? 'Learns with every rock you open together'
          : p.next === null ? `Mastered, with ${formatNum(rocks)} rocks` : `${formatNum(p.have)} of ${formatNum(p.next)} rocks. Next: ${GIFTS[p.step as 0 | 1 | 2 | 3 | 4]}`);

        // what he does, or what the step you tapped gives
        const { kind, full, line } = def.perk;
        const at = (share: number): string => perkText(kind, perkAmount(kind, full, share));
        const [icon, words] = [fact.children[0]!, fact.children[1]!];
        if (fact.dataset.of !== `${chosen}|${reading}`) {
          fact.dataset.of = `${chosen}|${reading}`;
          icon.innerHTML = pics[reading ?? 0]!;
          if (reading !== null) animate(fact, [{ transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 200 });
        }
        const lent = kind === 'borrow' ? lender(s) : null;
        const said: Array<[string, string]> = [
          [line, at(0.6)], [`Trick: ${def.trick}`, ''], ['Puts on a new outfit', ''], [line, at(1)], ['Glows golden, a true master', ''],
        ];
        const [text, amount] = reading !== null ? said[reading]!
          : [lent ? `${line}: ${getBuddy(lent).name}` : line, p.step > 0 && mine ? at(perkShare(p.step)) : at(1)];
        setText(words, text);
        setText(fact.children[2]!, reading !== null ? `${formatNum(MASTERY_AT[reading]!)} rocks${amount ? `: ${amount}` : ''}`
          : amount ? (mine && p.step >= 1 ? amount : /^\+/.test(amount) ? `up to ${amount}` : amount) : '');
        setClass(fact, 'is-asleep', reading === null && (!mine || p.step === 0));

        // everybody
        for (const cell of cells) {
          const { def: d, c } = cell;
          const have = s.owned[d.id];
          const step = have ? masteryProgress(have.rocks).step : 0;
          const sig = `${!!have}|${step}|${have?.seen}`;
          if (sig !== cell.drawn) {
            cell.drawn = sig;
            c.replaceChildren(buddyPortrait(d.id, 53, { shade: !have }));
            if (have) c.append(el('span', 'bd-pips', Array.from({ length: 5 }, (_, i) => `<i${i < step ? ' class="on"' : ''}></i>`).join('')));
            c.append(el('span', 'bd-tick', checkIcon()));
            if (have && !have.seen) c.append(el('em', 'bd-new', 'New'));
          }
          setClass(c, 'is-owned', !!have);
          setClass(c, 'is-picked', d.id === chosen);
          setClass(c, 'is-lead', s.lead === d.id);
          setClass(c, 'is-helper', s.helpers.includes(d.id));
          c.setAttribute('aria-pressed', String(d.id === chosen));
          c.setAttribute('aria-label', `${d.name}, ${RARITY_WORD[d.rarity]}${have
            ? s.lead === d.id ? ', at your bench' : s.helpers.includes(d.id) ? ', helper' : '' : `, ${wayTo(d)}`}`);
        }
        syncEggs();
        syncFoot(def, !!mine);
      };
      if (save().owned[chosen]) engine.meet(chosen);
      sync();
    },
  };
};
