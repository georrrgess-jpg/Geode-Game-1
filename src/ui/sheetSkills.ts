/**
 * The Skills screen: a jeweller's bench with a tree of set stones. Skill points are cut into the
 * crystal at the root; brass wire runs from it up three branches. Pick a setting, read what it does
 * now and next, learn it, and a spark runs up the wire to wake the stone. Everything updates in
 * place, so the animation is never cut off by a redraw. Styles: skills.css.
 */
import './skills.css';
import { SKILL_BRANCHES, SKILLS } from '../data/skills';
import { SKILL_POINTS_MAX, SKILL_ROW_LEVELS, xpForLevel } from '../game/balance';
import { formatNum } from '../shared/theme';
import type { SkillBranch, SkillId, SkillsInfo, SkillView } from '../shared/types';
import { animate, burst, button, centreIn, el, floatLabel, pop, reducedMotion, setClass, setText, shake } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, gemIcon, lockIcon, skillIcon, skillsIcon, toIcon } from './icons';

const HUE: Record<SkillBranch, { hue: string; deep: string; burst: string[] }> = {
  strike: { hue: '#ff9440', deep: '#8f300d', burst: ['#FF9A4D', '#FFD23F', '#FFF4DC'] },
  fortune: { hue: '#4fe396', deep: '#0c6139', burst: ['#7CF29C', '#FFD23F', '#FFF4DC'] },
  workshop: { hue: '#4fd8ec', deep: '#0b5a74', burst: ['#7FE9FF', '#FFE27A', '#FFF4DC'] },
};

const NS = 'http://www.w3.org/2000/svg';

/** What each skill will do, in three words, so a locked stone still says something. */
const PROMISE: Record<SkillId, string> = {
  steady: 'Wider Perfect zone', heavy: 'Bigger Perfect pay', combo: 'Longer streaks',
  keen: 'More golden rocks', appraiser: 'Repeats pay more', hunter: 'Chests come sooner',
  scholar: 'Faster XP', fever: 'Longer Gold Fever', trainer: 'Faster buddies',
};

/** Kept between openings, so the player returns to the skill they were looking at. */
let lastPicked: SkillId | null = null;

const pipsHtml = (rank: number, max: number): string =>
  Array.from({ length: max }, (_, i) => `<i${i < rank ? ' class="on"' : ''}></i>`).join('');

interface Node {
  button: HTMLButtonElement;
  socket: HTMLElement;
  pips: HTMLElement;
  /** The wire that feeds this setting from below. */
  wire: SVGGElement;
  row: number;
  col: number;
}

export const skillsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let disarm = 0;
  let cheerTimer = 0;
  /** Takes down the learning show, if one is up. */
  let dismiss: (() => void) | null = null;
  let watch: ResizeObserver | null = null;

  return {
    title: 'Skills',
    icon: skillsIcon(),
    wallet: () => `${gemIcon()}<span>${formatNum(engine.state().gems)}</span>`,
    // The sheet redraws itself in place; only a level change from outside rebuilds it.
    signature: () => String(engine.state().artisanLevel),
    render(root) {
      root.classList.add('is-split', 'skills-body');
      window.clearTimeout(disarm);
      window.clearTimeout(cheerTimer);
      watch?.disconnect();

      let info: SkillsInfo = engine.skills();
      const view = (id: SkillId): SkillView => info.skills.find((s) => s.id === id)!;
      let picked: SkillId =
        lastPicked ?? info.skills.find((s) => s.canLearn)?.id ?? info.skills.find((s) => s.rank > 0)?.id ?? 'steady';

      // ---------- the bench and its tree ----------
      const bench = el('div', 'sk-bench');
      const tree = el('div', 'sk-tree scroller');
      tree.dataset.scroll = '';
      const grid = el('div', 'sk-grid');
      const wires = document.createElementNS(NS, 'svg');
      wires.setAttribute('class', 'sk-wires');
      wires.setAttribute('aria-hidden', 'true');
      grid.appendChild(wires);

      const heads = {} as Record<SkillBranch, HTMLElement>;
      SKILL_BRANCHES.forEach((b, col) => {
        const head = el('div', `sk-branch is-${b.id}`, `<b>${b.name}</b><small></small>`);
        head.style.setProperty('--hue', HUE[b.id].hue);
        head.style.setProperty('--deep', HUE[b.id].deep);
        head.style.gridArea = `1 / ${col + 1}`;
        head.title = b.blurb;
        heads[b.id] = head;
        grid.appendChild(head);
      });

      // the tree grows upward: the first row sits just above the root
      const gridRow = [6, 4, 2];
      const nodes = {} as Record<SkillId, Node>;
      SKILL_BRANCHES.forEach((b, col) => {
        for (let r = 0; r < 3; r++) {
          const def = SKILLS.find((s) => s.branch === b.id && s.row === r)!;
          const node = button(
            `sk-node row-${r}`,
            `<span class="sk-socket"><i class="sk-rays"></i><i class="sk-bezel"></i><span class="sk-art">${skillIcon(def.id)}</span>` +
              `<i class="sk-flash"></i><i class="sk-lock">${lockIcon()}</i><em class="sk-plus">+</em><em class="sk-crown">MAX</em></span>` +
              `<span class="sk-pips"></span><span class="sk-need">${lockIcon()}Level ${SKILL_ROW_LEVELS[r]}</span>` +
              `<span class="sk-name">${def.name}</span><span class="sk-promise">${PROMISE[def.id]}</span>`,
            `skill-${def.id}`,
            () => pick(def.id),
          );
          node.style.setProperty('--hue', HUE[b.id].hue);
          node.style.setProperty('--deep', HUE[b.id].deep);
          node.style.gridArea = `${gridRow[r]} / ${col + 1}`;
          grid.appendChild(node);
          const wire = document.createElementNS(NS, 'g');
          wire.setAttribute('class', 'sk-wire');
          wire.style.setProperty('--hue', HUE[b.id].hue);
          wire.innerHTML = '<path class="w-case"/><path class="w-core"/><path class="w-glow"/><path class="w-lit"/>';
          wires.appendChild(wire);
          nodes[def.id] = {
            button: node,
            socket: node.querySelector('.sk-socket')!,
            pips: node.querySelector('.sk-pips')!,
            wire,
            row: r,
            col,
          };
        }
      });

      const gates = [1, 2].map((r) => {
        const gate = el('div', 'sk-gate', '<span class="sk-gatetag"></span>');
        gate.style.gridArea = `${r === 1 ? 5 : 3} / 1 / auto / -1`;
        grid.appendChild(gate);
        return gate;
      });

      // ---------- the root: what there is to spend ----------
      const learned = el('div', 'sk-learned', '<b></b><small></small>');
      const points = el('div', 'sk-points', '<i class="sk-gemcut"></i><b></b><small></small>', 'skill-points');
      const reset = button('sk-reset', '', 'skills-reset', () => askReset());
      learned.style.gridArea = '7 / 1';
      points.style.gridArea = '7 / 2';
      reset.style.gridArea = '7 / 3';
      grid.append(learned, points, reset);
      tree.appendChild(grid);
      bench.append(tree);

      // ---------- the card that explains one ----------
      const detail = el('div', 'sk-detail');
      const dHead = el('div', 'sk-d-head');
      const dGem = el('span', 'sk-d-gem');
      const dName = el('div', 'sk-d-name', '<b></b><small></small>');
      const dPips = el('span', 'sk-pips is-big');
      dHead.append(dGem, dName, dPips);
      const compare = el('div', 'sk-compare');
      const nowBox = el('div', 'sk-now', '<small>Now</small><p></p>');
      const nextBox = el('div', 'sk-next', '<small></small><p></p>');
      compare.append(nowBox, el('span', 'sk-arrow', toIcon()), nextBox);
      const learn = button('btn sk-learn', '', 'skill-learn', () => learnPicked());
      detail.append(dHead, compare, learn);

      root.append(bench, detail);

      // ---------- the brass wire ----------
      const centre = (node: HTMLElement, inner: HTMLElement): { x: number; y: number } => ({
        x: node.offsetLeft + inner.offsetLeft + inner.offsetWidth / 2,
        y: node.offsetTop + inner.offsetTop + inner.offsetHeight / 2,
      });
      const rootPoint = (): { x: number; y: number } => ({
        x: points.offsetLeft + points.offsetWidth / 2,
        y: points.offsetTop + points.offsetHeight * 0.28,
      });
      const draw = (): void => {
        if (!grid.isConnected || !grid.offsetWidth) return;
        wires.setAttribute('viewBox', `0 0 ${grid.offsetWidth} ${grid.offsetHeight}`);
        wires.setAttribute('width', String(grid.offsetWidth));
        wires.setAttribute('height', String(grid.offsetHeight));
        const from = rootPoint();
        for (const n of Object.values(nodes)) {
          const to = centre(n.button, n.socket);
          let d: string;
          if (n.row === 0) {
            // out of the crystal, sideways first, then up into the setting
            const side = n.col - 1;
            d = side === 0
              ? `M${from.x} ${from.y}L${to.x} ${to.y}`
              : `M${from.x + side * 18} ${from.y + 4}C${to.x - side * 6} ${from.y + 2} ${to.x} ${from.y - 6} ${to.x} ${to.y}`;
          } else {
            const below = Object.values(nodes).find((o) => o.col === n.col && o.row === n.row - 1)!;
            const at = centre(below.button, below.socket);
            d = `M${at.x} ${at.y}L${to.x} ${to.y}`;
          }
          for (const p of n.wire.children) p.setAttribute('d', d);
        }
      };

      // ---------- keeping it in step ----------
      const syncDetail = (): void => {
        const s = view(picked);
        const branch = SKILL_BRANCHES.find((b) => b.id === s.branch)!;
        detail.style.setProperty('--hue', HUE[s.branch].hue);
        detail.style.setProperty('--deep', HUE[s.branch].deep);
        if (dGem.dataset.id !== s.id) {
          dGem.dataset.id = s.id;
          dGem.innerHTML = skillIcon(s.id);
        }
        dName.querySelector('b')!.textContent = s.name;
        dName.querySelector('small')!.textContent = `${branch.name} · Rank ${s.rank} of ${s.max}`;
        dPips.innerHTML = pipsHtml(s.rank, s.max);
        setClass(detail, 'is-max', s.rank >= s.max);
        nowBox.querySelector('p')!.textContent = s.now;
        nextBox.querySelector('small')!.textContent = s.next === null ? 'Mastered' : 'Next rank';
        const next = nextBox.querySelector('p')!;
        if (s.next === null) next.innerHTML = `${checkIcon()} Nothing left to learn`;
        else next.textContent = s.next;

        let tone = 'btn-slate';
        let html: string;
        if (s.rank >= s.max) {
          tone = 'btn-gold';
          html = `<span>${checkIcon()} Mastered</span>`;
        } else if (s.lockedReason) {
          html = `<span>${lockIcon()} Opens at artisan level ${s.minLevel}</span>`;
        } else if (s.canLearn) {
          tone = 'btn-green can-buy';
          html = `<span>${s.rank === 0 ? 'Learn' : 'Rank up'}</span><small>1 skill point</small>`;
        } else {
          const st = engine.state();
          const left = Math.max(1, Math.ceil(xpForLevel(st.artisanLevel) - st.artisanXp));
          tone = 'btn-wait';
          learn.style.setProperty('--p', String(st.artisanXp / xpForLevel(st.artisanLevel)));
          html = info.spent >= SKILL_POINTS_MAX
            ? '<span>No points</span>'
            : `<span>No points to spend</span><small>Next in ${formatNum(left)} XP (level ${st.artisanLevel + 1})</small>`;
        }
        learn.className = `btn ${tone} sk-learn pressable`;
        learn.innerHTML = html;
        learn.setAttribute('aria-disabled', String(!s.canLearn));
      };

      const sync = (): void => {
        info = engine.skills();
        const level = engine.state().artisanLevel;
        setText(points.querySelector('b')!, String(info.points));
        setText(points.querySelector('small')!, info.points === 1 ? 'point' : 'points');
        setClass(points, 'is-ready', info.points > 0);
        points.setAttribute('aria-label', `${info.points} skill points to spend`);
        learned.querySelector('b')!.textContent = `${info.spent}/${SKILL_POINTS_MAX}`;
        learned.querySelector('small')!.textContent = info.spent >= SKILL_POINTS_MAX ? 'all mastered' : 'learned';

        for (const b of SKILL_BRANCHES) {
          const own = info.skills.filter((s) => s.branch === b.id);
          const have = own.reduce((n, s) => n + s.rank, 0);
          const max = own.reduce((n, s) => n + s.max, 0);
          heads[b.id].querySelector('small')!.textContent = `${have}/${max}`;
          heads[b.id].style.setProperty('--p', (have / max).toFixed(3));
        }
        for (const s of info.skills) {
          const n = nodes[s.id];
          const locked = !!s.lockedReason;
          setClass(n.button, 'is-locked', locked);
          setClass(n.button, 'is-learned', s.rank > 0);
          setClass(n.button, 'is-max', s.rank >= s.max);
          setClass(n.button, 'can-learn', s.canLearn);
          setClass(n.button, 'is-picked', s.id === picked);
          n.button.setAttribute('aria-pressed', String(s.id === picked));
          n.button.setAttribute(
            'aria-label',
            `${s.name}, rank ${s.rank} of ${s.max}. ${s.lockedReason ?? (s.canLearn ? 'Can be learned.' : '')}`,
          );
          const pips = pipsHtml(s.rank, s.max);
          if (n.pips.innerHTML !== pips) n.pips.innerHTML = pips;
          n.wire.classList.toggle('is-open', !locked);
          n.wire.classList.toggle('is-live', s.rank > 0);
        }
        gates.forEach((gate, i) => {
          const need = SKILL_ROW_LEVELS[i + 1]!;
          const open = level >= need;
          setClass(gate, 'is-open', open);
          gate.querySelector('.sk-gatetag')!.innerHTML = open
            ? `${checkIcon()}<span>Level ${need}</span>`
            : `${lockIcon()}<span>Artisan level ${need}</span>`;
        });

        const can = info.spent > 0;
        setClass(reset, 'is-off', !can);
        reset.setAttribute('aria-disabled', String(!can));
        if (!reset.classList.contains('is-armed')) {
          reset.innerHTML = `<span>Reset</span><small>${gemIcon()}${info.respecCost}</small>`;
          reset.setAttribute('aria-label', `Reset all skills for ${info.respecCost} gems`);
        }
        syncDetail();
      };

      function pick(id: SkillId): void {
        sound.ui('tap');
        picked = lastPicked = id;
        sync();
        pop(nodes[id].socket, 1.14, 300);
        pop(detail, 1.02, 240);
      }

      /** A spark that runs from the root up the wire into the setting. */
      function spark(id: SkillId, done: () => void): void {
        const target = nodes[id];
        const chain = Object.values(nodes)
          .filter((n) => n.col === target.col && n.row <= target.row)
          .sort((a, b) => a.row - b.row)
          .map((n) => n.wire.lastElementChild as SVGPathElement);
        const spots: Array<{ x: number; y: number }> = [];
        for (const path of chain) {
          const len = path.getTotalLength?.() ?? 0;
          for (let i = 0; len && i <= 10; i++) spots.push(path.getPointAtLength((len * i) / 10));
        }
        if (reducedMotion() || spots.length < 2) return done();
        const frames = spots.map((p) => ({ transform: `translate(${p.x}px, ${p.y}px)` }));
        const time = 300 + target.row * 130;
        for (let i = 0; i < 5; i++) {
          const dot = el('i', `sk-spark${i ? ' is-tail' : ''}`);
          dot.style.setProperty('--hue', HUE[view(id).branch].hue);
          dot.style.setProperty('--s', String(1 - i * 0.16));
          grid.appendChild(dot);
          const run = dot.animate(frames, { duration: time, delay: i * 34, easing: 'cubic-bezier(.45,.05,.7,.6)', fill: 'both' });
          run.onfinish = () => {
            dot.remove();
            if (i === 0) done();
          };
        }
      }

      /**
       * The big moment: the screen dims, the stone flies out of its setting to the middle and is cut
       * to light, says what it now does, then flies home. A tap sends it home at once.
       */
      function celebrate(s: SkillView, first: boolean, landed: () => void): void {
        dismiss?.();
        window.clearTimeout(cheerTimer);
        const mastered = s.rank >= s.max;
        const calm = reducedMotion();
        const socket = nodes[s.id].socket;
        const shards = calm ? '' : Array.from({ length: 18 }, (_, i) =>
          `<i class="sk-shard" style="--a:${i * 20 + (i % 3) * 6}deg;--d:${118 + (i % 4) * 34}px;--t:${(i % 5) * 40}ms"></i>`).join('');
        const show = el('div', `sk-take${mastered ? ' is-max' : ''}`,
          `<div class="sk-take-stage"><i class="sk-take-rays"></i><i class="sk-take-ring"></i><i class="sk-take-ring is-2"></i>` +
            `<i class="sk-take-ring is-3"></i>${shards}<span class="sk-take-gem"><i></i>${skillIcon(s.id)}</span></div>` +
            `<div class="sk-take-words"><em>${mastered ? 'Mastered!' : first ? 'Skill learned!' : `Rank ${s.rank}!`}</em>` +
            `<b>${s.name}</b><p>${s.now}</p><span class="sk-pips">${pipsHtml(s.rank, s.max)}</span></div>`);
        show.setAttribute('aria-live', 'polite');
        show.style.setProperty('--hue', HUE[s.branch].hue);
        show.style.setProperty('--deep', HUE[s.branch].deep);
        ctx.fx.appendChild(show);
        const gem = show.querySelector<HTMLElement>('.sk-take-gem')!;
        /** The way from the middle of the show back to the setting in the tree. */
        const home = (): string => {
          const from = centreIn(ctx.root, gem);
          const to = centreIn(ctx.root, socket);
          return `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${socket.offsetWidth / gem.offsetWidth})`;
        };
        if (!calm) {
          animate(gem, [
            { transform: `${home()} rotate(-200deg)` },
            { transform: 'translate(0, 0) scale(1.28) rotate(8deg)', offset: 0.72 },
            { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
          ], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
        }
        let gone = false;
        const close = (): void => {
          if (gone) return;
          gone = true;
          window.clearTimeout(cheerTimer);
          dismiss = null;
          show.classList.add('is-leaving');
          const done = (): void => {
            show.remove();
            if (socket.isConnected) landed();
          };
          if (calm || !socket.isConnected) return done();
          animate(gem, [{ transform: 'translate(0, 0) scale(1)' }, { transform: home() }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
          window.setTimeout(done, 265);
        };
        dismiss = close;
        show.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        show.addEventListener('click', (ev) => {
          ev.stopPropagation();
          close();
        });
        cheerTimer = window.setTimeout(close, mastered ? 2300 : 1700);
      }

      function learnPicked(): void {
        const id = picked;
        const before = view(id);
        if (!before.canLearn) {
          shake(before.lockedReason ? nodes[id].button : points);
          sound.ui('denied');
          return;
        }
        if (!engine.learnSkill(id)) {
          shake(learn);
          return;
        }
        lastPicked = id;
        const node = nodes[id];
        sync();
        pop(points, 1.22, 380);
        const from = centreIn(ctx.root, points);
        floatLabel(ctx.fx, from.x + 26, from.y - 18, '-1', 'gain');
        const look = HUE[before.branch];
        spark(id, () => {
          if (!node.socket.isConnected) return;
          const after = view(id);
          const mastered = after.rank >= after.max;
          /** The setting erupts as the stone drops back into it. */
          const wake = (): void => {
            node.button.classList.remove('just-learned');
            void node.button.offsetWidth;
            node.button.classList.add('just-learned');
            const at = centreIn(ctx.root, node.socket);
            burst(ctx.fx, at.x, at.y, look.burst, mastered ? 44 : 30, mastered ? 150 : 115);
            const pip = node.pips.querySelectorAll('.on');
            const last = pip[pip.length - 1];
            if (last) pop(last, 2.6, 600);
            pop(compare, 1.06, 340);
          };
          celebrate(after, before.rank === 0, wake);
        });
      }

      function askReset(): void {
        if (info.spent === 0) {
          shake(reset);
          sound.ui('denied');
          return;
        }
        if (engine.state().gems < info.respecCost) {
          shake(reset);
          sound.ui('denied');
          const at = centreIn(ctx.root, reset);
          floatLabel(ctx.fx, at.x - 24, at.y - 30, `Needs ${info.respecCost} gems`, 'gain');
          return;
        }
        if (!reset.classList.contains('is-armed')) {
          sound.ui('tap');
          reset.classList.add('is-armed');
          reset.innerHTML = `<span>Sure?</span><small>${gemIcon()}${info.respecCost}</small>`;
          reset.setAttribute('aria-label', `Tap again to reset all skills for ${info.respecCost} gems`);
          disarm = window.setTimeout(() => {
            reset.classList.remove('is-armed');
            if (reset.isConnected) sync();
          }, 3200);
          return;
        }
        window.clearTimeout(disarm);
        reset.classList.remove('is-armed');
        if (!engine.respecSkills()) return;
        dismiss?.();
        sync();
        if (!reducedMotion()) {
          // every stone lets go of its light and the points fall back into the crystal
          for (const n of Object.values(nodes)) {
            animate(n.socket, [{ transform: 'scale(1.16)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 480, easing: 'ease-out' });
          }
        }
        const at = centreIn(ctx.root, points);
        burst(ctx.fx, at.x, at.y, ['#4FD8EC', '#FFD23F', '#FFF4DC'], 28, 100);
        pop(points, 1.4, 520);
      }

      sync();
      // the wire follows the settings wherever the layout puts them
      if (typeof ResizeObserver === 'function') {
        watch = new ResizeObserver(() => draw());
        watch.observe(grid);
      }
      requestAnimationFrame(draw);
    },
  };
};
