/**
 * The Skills screen: a map of crystal veins in dark rock. Skill points gather in the crystal at the
 * root; three veins climb from it, and every rank bought lights one more length of its vein and one
 * more notch on the brass dial round its stone. Pick a stone, read what it does now and next, learn
 * it: a spark runs up the vein, the stone wakes, and the light runs on to the next one. Everything
 * updates in place, so the animation is never cut off by a redraw. Styles: skills.css.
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

/** The dial round a stone: one notch of brass for every rank there is. */
const dialHtml = (max: number): string => {
  const span = 360 / max;
  const gap = max > 1 ? 13 : 0;
  const spot = (deg: number): string => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(50 + 44 * Math.cos(a)).toFixed(2)} ${(50 + 44 * Math.sin(a)).toFixed(2)}`;
  };
  const notches = Array.from({ length: max }, (_, i) => {
    const d = `M${spot(i * span + gap / 2)}A44 44 0 ${span - gap > 180 ? 1 : 0} 1 ${spot((i + 1) * span - gap / 2)}`;
    return `<g><path class="d-off" d="${d}"/><path class="d-on" d="${d}"/></g>`;
  }).join('');
  return `<svg class="sk-dial" viewBox="0 0 100 100" aria-hidden="true"><circle class="d-rim" cx="50" cy="50" r="44"/><circle class="d-bed" cx="50" cy="50" r="44"/>${notches}</svg>`;
};

/** Numbers are what a player compares: they stand out from the words round them. */
const loud = (text: string): string => text.replace(/[+]?x?[0-9]+(?:[.][0-9]+)?%?/g, '<b>$&</b>');

/** The same small unevenness every time, so a vein keeps its shape. */
const uneven = (n: number): number => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

interface Node {
  button: HTMLButtonElement;
  socket: HTMLElement;
  dial: SVGElement;
  /** The vein that feeds this stone from below. */
  wire: SVGGElement;
  /** Its whole length, for sparks to run along, and one lit length for every rank. */
  spine: SVGPathElement;
  lengths: SVGGElement[];
  glint: HTMLElement;
  max: number;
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
      const veils = {} as Record<SkillBranch, HTMLElement>;
      SKILL_BRANCHES.forEach((b, col) => {
        const veil = el('i', 'sk-veil');
        veil.style.setProperty('--hue', HUE[b.id].hue);
        veil.style.left = `${(col * 100) / 3}%`;
        veils[b.id] = veil;
        grid.appendChild(veil);
      });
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
            `<span class="sk-socket"><i class="sk-rays"></i>${dialHtml(def.max)}<i class="sk-call"></i><i class="sk-bezel"></i><span class="sk-art">${skillIcon(def.id)}</span>` +
              `<i class="sk-gloss"></i><i class="sk-flash"></i><i class="sk-lock">${lockIcon()}</i><em class="sk-plus">+</em><em class="sk-crown">MAX</em></span>` +
              `<span class="sk-need">${lockIcon()}Level ${SKILL_ROW_LEVELS[r]}</span>` +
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
          wire.innerHTML = '<path class="w-case"/><path class="w-core"/><path class="w-glow"/>' +
            '<g class="w-lit"><path class="w-body"/><path class="w-hot"/></g>'.repeat(def.max);
          wires.appendChild(wire);
          const glint = el('i', 'sk-glint');
          glint.style.setProperty('--hue', HUE[b.id].hue);
          glint.style.animationDelay = `${-(r * 0.7 + col * 0.45)}s`;
          grid.appendChild(glint);
          nodes[def.id] = {
            button: node,
            socket: node.querySelector('.sk-socket')!,
            dial: node.querySelector('.sk-dial')!,
            wire,
            spine: wire.querySelector('.w-core')!,
            lengths: [...wire.querySelectorAll<SVGGElement>('.w-lit')],
            glint,
            max: def.max,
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
      const points = el('div', 'sk-points', '<i class="sk-spur"></i><i class="sk-spur is-2"></i><i class="sk-spur is-3"></i><i class="sk-spur is-4"></i><i class="sk-gemcut"></i><b></b><small></small>', 'skill-points');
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

      // ---------- the veins ----------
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
        const root0 = rootPoint();
        const all = Object.values(nodes);
        // every place is read before anything is written, so the page is laid out once
        const spots = all.map((n) => centre(n.button, n.socket));
        all.forEach((n, k) => {
          const to = spots[k]!;
          const under = all.findIndex((o) => o.col === n.col && o.row === n.row - 1);
          const from = under < 0 ? root0 : spots[under]!;
          const steps = n.max * 2;
          const pts: string[] = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            // out of the crystal sideways first, then up into the stone
            const bend = n.row === 0 && n.col !== 1 ? Math.sin((t * Math.PI) / 2) : t;
            const rise = n.row === 0 && n.col !== 1 ? 1 - Math.cos((t * Math.PI) / 2) : t;
            const rough = i === 0 || i === steps ? 0 : 4.5;
            const x = from.x + (to.x - from.x) * bend + uneven(k * 31 + i) * rough;
            const y = from.y + (to.y - from.y) * rise + uneven(k * 17 + i * 3) * rough * 0.4;
            pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
          }
          const line = `M${pts.join('L')}`;
          for (const p of n.wire.querySelectorAll('.w-case, .w-core, .w-glow')) p.setAttribute('d', line);
          n.lengths.forEach((g, i) => {
            const d = `M${pts.slice(i * 2, i * 2 + 3).join('L')}`;
            for (const p of g.children) p.setAttribute('d', d);
          });
          n.glint.style.left = `${from.x}px`;
          n.glint.style.top = `${from.y}px`;
          n.glint.style.setProperty('--run', `${to.y - from.y}px`);
          setClass(n.glint, 'is-straight', Math.abs(to.x - from.x) < 4);
        });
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
        nowBox.querySelector('p')!.innerHTML = loud(s.now);
        nextBox.querySelector('small')!.textContent = s.next === null ? 'Mastered' : 'Next rank';
        const next = nextBox.querySelector('p')!;
        if (s.next === null) next.innerHTML = `${checkIcon()} Nothing left to learn`;
        else next.innerHTML = loud(s.next);

        let tone = 'btn-slate';
        let html: string;
        if (s.rank >= s.max) {
          tone = 'btn-state';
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
          setClass(heads[b.id], 'is-full', have >= max);
          veils[b.id].style.opacity = (0.16 + 0.84 * (have / max)).toFixed(3);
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
          n.dial.querySelectorAll('g').forEach((g, i) => g.classList.toggle('on', i < s.rank));
          n.lengths.forEach((g, i) => g.classList.toggle('on', i < s.rank));
          setClass(n.glint, 'is-live', s.rank > 0);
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

      /** A spark that runs up the vein into a stone, from the root or from the stone below it. */
      function spark(id: SkillId, done: () => void, fromBelow = false): void {
        const target = nodes[id];
        const chain = Object.values(nodes)
          .filter((n) => n.col === target.col && (fromBelow ? n.row === target.row : n.row <= target.row))
          .sort((a, b) => a.row - b.row)
          .map((n) => n.spine);
        const spots: Array<{ x: number; y: number }> = [];
        for (const path of chain) {
          const len = path.getTotalLength?.() ?? 0;
          for (let i = 0; len && i <= 10; i++) spots.push(path.getPointAtLength((len * i) / 10));
        }
        if (reducedMotion() || spots.length < 2) return done();
        const frames = spots.map((p) => ({ transform: `translate(${p.x}px, ${p.y}px)` }));
        const time = fromBelow ? 420 : 300 + target.row * 130;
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

      /** The light runs on: up to the next stone of the branch, or into its name once the top is reached. */
      function runOn(id: SkillId): void {
        const own = nodes[id];
        const up = info.skills.find((s) => nodes[s.id].col === own.col && nodes[s.id].row === own.row + 1);
        const arrive = (node: HTMLElement): void => {
          if (!node.isConnected) return;
          const hue = HUE[view(id).branch].burst;
          const p = centreIn(ctx.root, node);
          burst(ctx.fx, p.x, p.y, hue, 14, 62);
          pop(node, 1.2, 460);
          sound.ui('starLand');
        };
        if (up) spark(up.id, () => arrive(nodes[up.id].socket), true);
        else arrive(heads[view(id).branch]);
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
            `<b>${s.name}</b><p>${loud(s.now)}</p><span class="sk-pips">${pipsHtml(s.rank, s.max)}</span></div>`);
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
            pop(compare, 1.06, 340);
            window.setTimeout(() => {
              if (node.socket.isConnected) runOn(id);
            }, 260);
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
          // every stone lets go of its light and the points fall back into the root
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
