/**
 * The Skills page: a velvet tray of nine cut gems, one card, one button. Touch a stone, read what it gives, press
 * Learn, and it lights up where it lies. Holding the button keeps learning until the
 * stone is mastered; after its show the next good stone lies on the card.
 *
 * The nodes are made once and only patched. The engine learns at once; the picture follows it by 430 ms (the point
 * flies, the gem flashes, the pip fills), so `seen` holds the rank each stone shows. Styles: skills.css.
 */
import './skills.css';
import { getSkill, SKILL_BRANCHES, SKILLS } from '../data/skills';
import { SKILL_ROW_LEVELS } from '../game/balance';
import type { SkillBranch, SkillId, SkillsInfo, SkillView } from '../shared/types';
import { spriteImg } from './art';
import { animate, button as press, centreIn, el, pop, reducedMotion, setClass, setText, slam } from './dom';
import type { SheetFactory } from './drawers';
import { skillIcon, skillsIcon, toIcon } from './icons';
import { button } from './kit';

/** From the press: the point has landed, the gem flashes; then the pip fills and the number moves. */
const LAND_MS = 180;
const FILL_MS = 430;
/** Holding: the first repeat, and every one after it. */
const HOLD_MS = 320;
const BEAT_MS = 260;
/** The button answers again this soon after a press. */
const AGAIN_MS = 150;
const SHOW_MS = 1600;
const ROLL_MS = 250;
/** From this many points on, the button says that it can be held. */
const MANY = 3;
/** Until this many points are spent, the page says which stone is a good one. */
const GUIDED = 5;

const pointsText = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;

/** The stone the page opens with, for whoever sends the player here: `wantStone('steady')`, then open the drawer. */
let wanted: SkillId | null = null;
export const wantStone = (id?: SkillId): void => void (wanted = id ?? null);

/** Where the glint of a stone sits: on its rim at the upper right, in hundredths of the picture. */
const GLINT: Record<SkillId, [number, number]> = {
  steady: [77, 18], heavy: [79, 16], combo: [75, 20], keen: [70, 26], appraiser: [75, 21], hunter: [73, 23], scholar: [81, 13], fever: [80, 15], trainer: [70, 26],
};

/**
 * One gem in two pictures that lie exactly on each other: the cut stone, and over it the same stone alight. The
 * light is in a box of its own, because a picture that arrives late replaces the node that stood in for it.
 */
const gemOf = (id: SkillId): { pic: HTMLElement; light: HTMLElement } => {
  const light = el('span', 'sg-fire');
  light.append(spriteImg(`skillgem/gem_lit_${id}`, 'sg-light'));
  return { pic: spriteImg(`skillgem/gem_${id}`, 'sg-pic', skillIcon(id)), light };
};

interface Stone {
  node: HTMLButtonElement;
  gem: HTMLElement;
  cut: HTMLElement;
  flash: HTMLElement;
  fire: HTMLElement;
  halo: HTMLElement;
  dots: HTMLElement[];
  run: HTMLElement;
}

export const skillsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let sync: () => void = () => undefined;
  let arrive: () => void = () => undefined;

  return {
    title: 'Skills',
    icon: skillsIcon(),
    wallet: () => `${skillsIcon()}<span data-testid="skill-points">${pointsText(engine.skills().points)}</span>`,
    signature: () => {
      const { points, spent } = engine.skills();
      const s = engine.state();
      return `${s.artisanLevel}|${points}|${spent}|${s.gems}`;
    },
    patch: () => sync(),
    shown: () => arrive(),
    render(root) {
      root.classList.add('skills-body');
      let info: SkillsInfo = engine.skills();
      let picked: SkillId = 'steady';
      const view = (id: SkillId): SkillView => info.skills.find((s) => s.id === id)!;
      const seen = Object.fromEntries(info.skills.map((s) => [s.id, s.rank])) as Record<SkillId, number>;

      // ---------------------------------------------------------------- the tray
      const tray = el('div', 'sg-tray');
      const heads = el('div', 'sg-heads');
      SKILL_BRANCHES.forEach((b) => {
        const beam = el('i', `sg-beam is-${b.id}`);
        tray.append(beam);
        heads.append(el('h3', `sg-head is-${b.id}`, b.name));
      });
      tray.append(heads);
      const stones = {} as Record<SkillId, Stone>;
      const rows = SKILL_ROW_LEVELS.map((level, r) => {
        const row = el('div', 'sg-row', `<b class="sg-ribbon">Level ${level}</b>`);
        for (const b of SKILL_BRANCHES) {
          const def = SKILLS.find((s) => s.branch === b.id && s.row === r)!;
          const node = press(`sg-stone is-${b.id}`, '', `skill-${def.id}`, () => pick(def.id));
          const gem = el('span', 'sg-gem', '<i class="sg-halo"></i>');
          const cut = el('span', 'sg-cut');
          const { pic, light: fire } = gemOf(def.id);
          const flash = el('i', 'sg-flash');
          const glint = el('i', 'sg-glint');
          glint.style.left = `${GLINT[def.id][0]}%`;
          glint.style.top = `${GLINT[def.id][1]}%`;
          cut.append(pic, fire, flash);
          gem.append(spriteImg('skillgem/gem_claw', 'sg-mount'), spriteImg(`skillgem/gem_rough_${def.id}`, 'sg-rough'), cut,
            el('i', 'sg-ring'), glint);
          const name = el('span', 'sg-name');
          name.textContent = def.name;
          const pips = el('span', 'sg-dots', '<i><b></b></i>'.repeat(def.max));
          const run = el('i', 'sg-run');
          node.append(run, gem, name, pips);
          row.append(node);
          stones[def.id] = {
            node, gem, cut, flash, fire, run, halo: gem.querySelector('.sg-halo')!, dots: [...pips.querySelectorAll<HTMLElement>('b')],
          };
        }
        tray.append(row);
        return row;
      });

      // ---------------------------------------------------------------- the card
      const card = el('div', 'sg-card');
      const face = el('div', 'sg-face');
      const flag = el('span', 'sg-flag', 'Good first pick');
      const art = el('span', 'sg-art');
      const title = el('h3', 'sg-title');
      const verb = el('p', 'sg-verb');
      const more = press('sg-more', '<i></i><i></i><i></i>', 'skills-more', () => ask(true));
      more.setAttribute('aria-label', 'Start over');
      const numbers = el('div', 'sg-numbers', `<b class="sg-now"></b><span class="sg-to">${toIcon()}</span><b class="sg-next"></b>`);
      const nowNo = numbers.querySelector<HTMLElement>('.sg-now')!;
      const nextNo = numbers.querySelector<HTMLElement>('.sg-next')!;
      const learn = button({ kind: 'go', label: 'Learn, 1 point', note: 'Hold to learn more', testid: 'skill-learn' });
      const learnMore = learn.querySelector('small')!;
      const level = button({ kind: 'later', label: 'No points', testid: 'skill-road', onClick: () => ctx.open('road') });
      const locked = el('p', 'sg-locked');
      const act = el('div', 'sg-act');
      act.append(learn, level, locked);
      const words = el('div', 'sg-words');
      words.append(title, verb);
      face.append(art, words, more, numbers, act);
      const over = el('div', 'sg-over', '<h3>Start over?</h3><p></p>');
      const overActs = el('div', 'sg-over-acts');
      const reset = button({ kind: 'go', label: 'Reset, 100 gems', testid: 'skills-reset', onClick: () => startOver() });
      const poor = button({ kind: 'later', label: 'Reset, 100 gems', note: ' ', testid: 'skills-poor', onClick: () => ctx.open('goals') });
      overActs.append(button({ kind: 'quiet', label: 'Keep them', testid: 'skills-keep', onClick: () => ask(false) }), reset, poor);
      over.append(overActs);
      over.inert = true;
      card.append(flag, face, over);
      root.append(tray, card);

      /** The points on their way to a stone. Two are in the air at most. */
      const chips = [el('i', 'sg-chip'), el('i', 'sg-chip')];
      ctx.page.el.append(...chips);
      let chip = 0;

      // ---------------------------------------------------------------- in step with the engine
      /** Each in a box of its own: a picture that arrives late takes the place of its stand-in there, shown or not. */
      const boxed = (...inside: HTMLElement[]): HTMLElement => {
        const box = el('span');
        box.append(...inside);
        return box;
      };
      const small = Object.fromEntries(SKILLS.map((s) => {
        const { pic, light } = gemOf(s.id);
        return [s.id, { box: boxed(spriteImg('skillgem/gem_claw', 'sg-mount'), pic, light), light, rough: boxed(spriteImg(`skillgem/gem_rough_${s.id}`, 'sg-pic sg-raw')) }];
      })) as Record<SkillId, { box: HTMLElement; light: HTMLElement; rough: HTMLElement }>;
      let artOf = '';

      /** The stone to go on with: the least learned one of the first row that has any. */
      const recommend = (): SkillId | null => {
        const open = info.skills.filter((s) => s.canLearn);
        const row = Math.min(...open.map((s) => s.row));
        return open.filter((s) => s.row === row).sort((a, b) => a.rank - b.rank)[0]?.id ?? null;
      };

      /** The timer of a hold; 0 when nobody is holding. */
      let beat = 0;
      let rolling = 0;
      /** Both numbers of the card, rolled over from the rank before. */
      const showNumbers = (id: SkillId, rank: number, roll: boolean): void => {
        cancelAnimationFrame(rolling);
        const def = getSkill(id);
        const done = rank >= def.max;
        const put = (r: number): void => {
          setText(nowNo, done && r === rank ? `Mastered: ${def.show(def.amount(rank))}` : def.show(def.amount(r)));
          if (!done) setText(nextNo, def.show(def.amount(r + 1)));
        };
        setClass(card, 'is-done', done);
        if (!roll || done || reducedMotion()) return put(rank);
        const from = performance.now();
        const step = (t: number): void => {
          const k = Math.min(1, Math.max(0, (t - from) / ROLL_MS));
          put(rank - 1 + k);
          if (k < 1) rolling = requestAnimationFrame(step);
          else put(rank);
        };
        put(rank - 1);
        rolling = requestAnimationFrame(step);
      };

      const showStone = (id: SkillId): void => {
        const s = view(id);
        const st = stones[id];
        const rank = seen[id];
        const full = rank >= s.max;
        setClass(st.node, 'is-locked', !!s.lockedReason);
        setClass(st.node, 'is-lit', rank > 0);
        setClass(st.node, 'is-full', full);
        setClass(small[id].box, 'is-full', full);
        setClass(st.node, 'can-learn', s.canLearn);
        setClass(st.node, 'is-picked', id === picked);
        st.dots.forEach((d, i) => setClass(d, 'on', i < rank));
        const glow = rank ? (0.55 + (0.45 * rank) / s.max).toFixed(2) : '0';
        if (st.halo.style.opacity !== glow) st.fire.style.opacity = st.halo.style.opacity = small[id].light.style.opacity = glow;
        st.node.setAttribute('aria-pressed', String(id === picked));
        st.node.setAttribute('aria-label',
          `${s.name}, ${s.rank} of ${s.max} points. ${s.lockedReason ? `Opens at level ${s.minLevel}.` : s.canLearn ? 'Can be learned.' : ''}`);
      };

      const showCard = (roll = false): void => {
        const s = view(picked);
        const def = getSkill(picked);
        const rank = seen[picked];
        const full = s.rank >= s.max;
        card.dataset.branch = s.branch;
        const pic = `${picked}${s.lockedReason ? ' rough' : ''}`;
        if (artOf !== pic) {
          artOf = pic;
          art.replaceChildren(small[picked][s.lockedReason ? 'rough' : 'box']);
        }
        setText(title, s.name);
        setText(verb, def.verb(Math.min(s.max, rank + 1)));
        showNumbers(picked, rank, roll);
        setText(flag, info.spent ? 'Good next pick' : 'Good first pick');
        setClass(card, 'is-guided', info.spent < GUIDED && s.canLearn && picked === recommend());
        setClass(card, 'has-spent', info.spent > 0);
        // the button stays under the thumb: until the last rank is seen to land, and while a hold has more to learn
        const busy = rank < s.rank || (beat > 0 && recommend() !== null);
        setClass(card, 'is-busy', busy);
        learn.hidden = !s.canLearn && !busy;
        learnMore.hidden = info.points < MANY || s.max - s.rank < 2;
        level.hidden = full || !!s.lockedReason || !learn.hidden;
        if (!level.hidden) setText(level.querySelector('b')!, `Level ${engine.state().artisanLevel + 1} gives a point`);
        locked.hidden = !s.lockedReason;
        if (s.lockedReason) setText(locked, `Opens at level ${s.minLevel}. You are level ${engine.state().artisanLevel}`);
      };

      /** Ranks that are bought but not shown yet. */
      const landing: Array<{ id: SkillId; timers: number[] }> = [];
      const settle = (): void => {
        for (const l of landing.splice(0)) l.timers.forEach((t) => window.clearTimeout(t));
      };

      sync = (): void => {
        info = engine.skills();
        for (const s of info.skills) {
          if (!landing.some((l) => l.id === s.id)) seen[s.id] = s.rank;
          showStone(s.id);
        }
        rows.forEach((row, r) => setClass(row, 'is-locked', engine.state().artisanLevel < SKILL_ROW_LEVELS[r]!));
        // one light at a time: the mastered stone in view that was looked at last, or the first there is
        const gleam = [picked, ...info.skills.map((s) => s.id)].find((id) => seen[id] >= view(id).max);
        for (const s of info.skills) setClass(stones[s.id].node, 'is-gleaming', s.id === gleam);
        showCard();
        setText(over.querySelector('p')!, info.spent === 1 ? 'Your 1 point comes back.' : `All ${info.spent} points come back.`);
        const short = info.respecCost - engine.state().gems;
        reset.hidden = short > 0;
        poor.hidden = short <= 0;
        if (short > 0) setText(poor.querySelector('small')!, `${short} short, see Goals`);
        if (!info.spent) ask(false);
      };

      const choose = (id: SkillId): void => {
        const was = picked;
        picked = id;
        showStone(was);
        showStone(id);
        showCard();
      };

      function pick(id: SkillId): void {
        sound.ui('tap');
        ask(false);
        choose(id);
        animate(stones[id].cut, [{ transform: 'scale(1)' }, { transform: 'scale(1.06)', offset: 0.5 }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
        animate(face, [{ opacity: 0.35, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
      }

      /** From the options of a page built for this visit; a page that was kept hears of a stone by wantStone(). */
      let given = (ctx.opts as { stone?: SkillId }).stone;
      arrive = (): void => {
        const asked = wanted ?? given;
        const first = info.skills.find((s) => !s.lockedReason && s.rank < s.max);
        ask(false);
        choose(asked && stones[asked] ? asked : recommend() ?? first?.id ?? picked);
      };

      // ---------------------------------------------------------------- learning
      let takeDown: (() => void) | null = null;

      function fly(id: SkillId): void {
        const purse = ctx.page.el.querySelector('.wallet .ico') ?? ctx.page.el;
        const from = centreIn(ctx.page.el, purse);
        const to = centreIn(ctx.page.el, stones[id].gem);
        const node = chips[chip++ % chips.length]!;
        const mid = { x: from.x + (to.x - from.x) * 0.4 + 26, y: from.y + (to.y - from.y) * 0.55 };
        animate(node, [
          { transform: `translate(${from.x}px, ${from.y}px) scale(0.7)`, opacity: 1 },
          { transform: `translate(${mid.x}px, ${mid.y}px) scale(1.25)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${to.x}px, ${to.y}px) scale(0.6)`, opacity: 1 },
        ], { duration: LAND_MS, easing: 'cubic-bezier(.45,.05,.8,.7)' });
      }

      /** The gem catches the point: a flash, and it turns once round in its socket. */
      function wake({ cut, flash }: Stone): void {
        animate(flash, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 250, easing: 'ease-out' });
        animate(cut, [
          { transform: 'scale(1) rotateY(0deg)' },
          { transform: 'scale(1.2) rotateY(200deg)', offset: 0.45 },
          { transform: 'scale(1) rotateY(360deg)' },
        ], { duration: 640, easing: 'cubic-bezier(.3,.6,.3,1)' });
      }

      function fill(id: SkillId, rank: number): void {
        const st = stones[id];
        seen[id] = Math.max(seen[id], rank);
        showStone(id);
        if (id === picked) showCard(true);
        const dot = st.dots[rank - 1];
        if (dot) pop(dot, 1.9, 260);
        animate(st.run, [{ transform: 'scale(0.25, 0.6)', opacity: 0.95 }, { transform: 'scale(1, 1)', opacity: 0 }],
          { duration: 220, easing: 'cubic-bezier(.1,.6,.4,1)' });
        sound.ui('starLand');
      }

      /** Buys one rank of the picked stone. The big show it earned, if any, is returned: it waits while the button is held. */
      function learnOne(): (() => void) | null | false {
        const id = picked;
        const before = view(id);
        if (!before.canLearn || !engine.learnSkill(id)) return false;
        const first = info.spent === 0;
        const rank = before.rank + 1;
        const mastered = rank >= before.max;
        const job = { id, timers: [] as number[] };
        const later = (ms: number, fn: () => void): void => void job.timers.push(window.setTimeout(fn, ms));
        landing.push(job);
        fly(id);
        const calm = reducedMotion();
        if (!calm) later(LAND_MS, () => wake(stones[id]));
        later(calm ? 0 : FILL_MS, () => {
          landing.splice(landing.indexOf(job), 1);
          fill(id, rank);
          if (mastered) sync();
        });
        sync();
        return mastered || first ? () => celebrate(id, mastered) : null;
      }

      let waiting: (() => void) | null = null;
      /** A show that a press has earned and that waits for its pip to fill. */
      let coming = 0;
      let held = false;
      let last = 0;
      const release = (): void => {
        if (!beat) return;
        window.clearTimeout(beat);
        beat = 0;
        const show = waiting;
        waiting = null;
        showCard();
        if (show) show();
      };
      const keepOn = (): void => {
        held = true;
        if (!learn.isConnected) return release();
        const show = learnOne();
        if (show === false) return release();
        if (show) waiting = show;
        // a mastered stone, or the last point, ends the hold: the pip is seen to fill, then its show comes
        beat = view(picked).canLearn ? window.setTimeout(keepOn, BEAT_MS) : window.setTimeout(release, FILL_MS);
      };
      learn.addEventListener('pointerdown', (ev) => {
        if (ev.button > 0) return;
        held = false;
        window.clearTimeout(beat);
        beat = window.setTimeout(keepOn, HOLD_MS);
      });
      // the button is hidden, not gone, when the points run out: whoever lets go anywhere has let go
      for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) learn.addEventListener(type, release);
      learn.addEventListener('click', (ev) => {
        // the click that ends a hold buys nothing (detail 0 is the keyboard, which never holds)
        if (held && ev.detail !== 0) return void (held = false);
        const now = performance.now();
        if (now - last < AGAIN_MS) return;
        last = now;
        if (!view(picked).canLearn && landing.length) return;
        const show = learnOne();
        if (show === false) ctx.denied(learn);
        else if (show) {
          window.clearTimeout(coming);
          coming = window.setTimeout(show, reducedMotion() ? 0 : FILL_MS);
        }
      });

      // ---------------------------------------------------------------- the big show: the first rank ever, and a mastery
      function celebrate(id: SkillId, mastered: boolean): void {
        // never over the bench: the page may have been closed since the press
        if (ctx.page.el.dataset.drawer !== 'skills') return;
        takeDown?.();
        const s = view(id);
        const def = getSkill(id);
        const show = el('div', `sg-show is-${s.branch}`, '<i class="sg-show-room"></i>');
        show.dataset.testid = 'skill-show';
        const stage = el('div', 'sg-show-stage');
        stage.append(...SCENES[s.branch]());
        const gem = el('span', 'sg-show-gem', '<i class="sg-show-glow"></i>');
        if (mastered) gem.append(spriteImg('skillgem/gem_claw', 'sg-show-mount'));
        const { pic, light } = gemOf(id);
        light.style.opacity = '1';
        gem.append(pic, light);
        stage.append(gem);
        const text = el('div', 'sg-show-words', '<em></em><b></b>');
        text.querySelector('em')!.textContent = mastered ? 'Mastered!' : 'First skill!';
        text.querySelector('b')!.textContent = `${def.name} ${def.show(def.amount(s.rank))}`;
        show.append(stage, text);
        show.setAttribute('role', 'status');
        ctx.fx.append(show);
        slam(text.querySelector('em')!, { delay: 420, ring: '#fff0b4' });
        if (mastered) sound.ui('learnMaster');
        const timer = window.setTimeout(() => close(), SHOW_MS);
        const close = (): void => {
          if (takeDown !== close) return;
          takeDown = null;
          window.clearTimeout(timer);
          show.classList.add('is-leaving');
          window.setTimeout(() => show.remove(), 160);
          // points left and a stone that takes no more: the next good one, with its button, unless another was picked
          const next = mastered && picked === id ? recommend() : null;
          if (next) choose(next);
        };
        takeDown = close;
        const born = performance.now();
        show.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          // the last of a few quick presses on Learn is not a wish to skip
          if (performance.now() - born > 250) close();
        });
        show.addEventListener('click', (ev) => ev.stopPropagation());
      }

      // ---------------------------------------------------------------- starting over
      function ask(on: boolean): void {
        if (over.inert !== on) return;
        over.inert = !on;
        face.inert = on;
        if (on) sound.ui('tap');
        setClass(card, 'is-asking', on);
      }

      function startOver(): void {
        settle();
        if (!engine.respecSkills()) return ctx.denied(reset);
        window.clearTimeout(coming);
        ask(false);
        sync();
        choose(recommend() ?? 'steady');
        for (const st of Object.values(stones)) {
          animate(st.cut, [{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
        }
        const purse = ctx.page.el.querySelector('.wallet');
        if (purse) pop(purse, 1.14, 320);
      }

      // the page is kept when it closes: what was under way is put down, and it opens with a fresh pick
      let there = true;
      const watch = new MutationObserver(() => {
        const on = ctx.page.el.dataset.drawer === 'skills';
        if (on === there) return;
        there = on;
        if (on) {
          sync();
          return arrive();
        }
        wanted = null;
        given = undefined;
        window.clearTimeout(beat);
        beat = 0;
        window.clearTimeout(coming);
        waiting = null;
        settle();
        takeDown?.();
      });
      there = ctx.page.el.dataset.drawer === 'skills';
      watch.observe(ctx.page.el, { attributes: true, attributeFilter: ['data-drawer'] });
      ctx.onDrop(() => {
        watch.disconnect();
        window.clearTimeout(beat);
        window.clearTimeout(coming);
        cancelAnimationFrame(rolling);
        settle();
        takeDown?.();
        chips.forEach((c) => c.remove());
      });

      sync();
      arrive();
    },
  };
};

const bits = (n: number, cls: string, style: (i: number) => string): HTMLElement =>
  el('span', 'sg-bits', Array.from({ length: n }, (_, i) => `<i class="${cls}" style="${style(i)}"></i>`).join(''));
/** The same scatter every time: 0 to 1. */
const spread = (i: number, salt = 0): number => {
  const v = Math.sin(i * 12.9898 + salt * 78.233 + 1) * 43758.5453;
  return v - Math.floor(v);
};

/** What each colour builds around the gem. Everything in it moves by transform and opacity (skills.css). */
const SCENES: Record<SkillBranch, () => HTMLElement[]> = {
  strike: () => [
    spriteImg('skillgem/gem_anvil', 'sg-anvil'),
    el('i', 'sg-blow'),
    el('i', 'sg-blow is-2'),
    bits(26, 'sg-ember', (i) => `left:${(spread(i) * 100).toFixed(1)}%;--d:${(300 + spread(i, 1) * 620).toFixed(0)}ms;--s:${(0.5 + spread(i, 2) * 0.8).toFixed(2)}`),
    bits(14, 'sg-shard', (i) => `--a:${(-170 + (i * 160) / 13).toFixed(0)}deg;--l:${(120 + spread(i, 3) * 90).toFixed(0)}px`),
  ],
  fortune: () => [
    spriteImg('skillgem/gem_tree', 'sg-tree'),
    bits(18, 'sg-leaf', (i) => `left:${(8 + spread(i) * 84).toFixed(1)}%;top:${(4 + spread(i, 1) * 34).toFixed(1)}%;--d:${(420 + spread(i, 2) * 560).toFixed(0)}ms;--x:${((spread(i, 3) - 0.5) * 90).toFixed(0)}px`),
  ],
  workshop: () => [
    ...[1, 2, 3].map((k) => {
      const box = el('span', `sg-gear is-${k}`);
      box.append(spriteImg('skillgem/gem_gear', 'sg-gear-pic'));
      return box;
    }),
    el('i', 'sg-blow is-lock'),
  ],
};
