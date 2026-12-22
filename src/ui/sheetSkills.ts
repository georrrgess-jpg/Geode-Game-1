/**
 * The Skills screen: three branches, three rows, one point per artisan level. Pick a gem in the
 * tree, read what it does now and next, learn it. Everything updates in place, so the unlock
 * animation is never cut off by a re-render. Styles: skills.css.
 */
import './skills.css';
import { SKILL_BRANCHES, SKILLS } from '../data/skills';
import { SKILL_POINTS_MAX, SKILL_ROW_LEVELS, xpForLevel } from '../game/balance';
import { formatNum } from '../shared/theme';
import type { SkillBranch, SkillId, SkillsInfo, SkillView } from '../shared/types';
import { animate, burst, button, centreIn, el, floatLabel, orb, pop, reducedMotion, setClass, setText, shake } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, gemIcon, lockIcon, skillIcon, skillsIcon } from './icons';
import { bar, medal } from './kit';

const HUE: Record<SkillBranch, { hue: string; deep: string; burst: string[] }> = {
  strike: { hue: '#ff8a4c', deep: '#8c2a12', burst: ['#FF9A4D', '#FFD23F', '#FFF4DC'] },
  fortune: { hue: '#44e08c', deep: '#0d5c3f', burst: ['#7CF29C', '#FFD23F', '#FFF4DC'] },
  workshop: { hue: '#55c2ff', deep: '#153f8c', burst: ['#7FE9FF', '#C98BFF', '#FFF4DC'] },
};

/** Kept between openings, so the player returns to the skill they were looking at. */
let lastPicked: SkillId | null = null;

const pipsHtml = (rank: number, max: number): string =>
  Array.from({ length: max }, (_, i) => `<i${i < rank ? ' class="on"' : ''}></i>`).join('');

interface Node {
  button: HTMLButtonElement;
  orb: HTMLElement;
  pips: HTMLElement;
  /** The line running down to this gem from the one above (rows 2 and 3). */
  link: HTMLElement | null;
}

export const skillsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let disarm = 0;

  return {
    title: 'Skills',
    icon: skillsIcon(),
    wallet: () => `${gemIcon()}<span>${formatNum(engine.state().gems)}</span>`,
    // The sheet redraws itself in place; only a level change from outside rebuilds it.
    signature: () => String(engine.state().artisanLevel),
    render(root) {
      root.classList.add('is-split', 'skills-body');
      window.clearTimeout(disarm);

      let info: SkillsInfo = engine.skills();
      const view = (id: SkillId): SkillView => info.skills.find((s) => s.id === id)!;
      let picked: SkillId =
        lastPicked ?? info.skills.find((s) => s.canLearn)?.id ?? info.skills.find((s) => s.rank > 0)?.id ?? 'steady';

      // ---------- points and reset ----------
      const top = el('div', 'sk-top');
      const points = el('div', 'sk-points', `<b></b>`, 'skill-points');
      const words = el('div', 'sk-words', '<b></b><small></small>');
      const spent = bar(0, { tone: 'gold' });
      words.appendChild(spent.node);
      const reset = button('sk-reset', '', 'skills-reset', () => askReset());
      top.append(points, words, reset);

      // ---------- the tree ----------
      const tree = el('div', 'sk-tree scroller');
      tree.dataset.scroll = '';
      const grid = el('div', 'sk-grid');
      const heads = {} as Record<SkillBranch, HTMLElement>;
      SKILL_BRANCHES.forEach((b) => {
        const head = el('div', `sk-branch is-${b.id}`, `<b>${b.name}</b><small></small>`);
        head.style.setProperty('--hue', HUE[b.id].hue);
        head.style.setProperty('--deep', HUE[b.id].deep);
        head.title = b.blurb;
        heads[b.id] = head;
        grid.appendChild(head);
      });

      const nodes = {} as Record<SkillId, Node>;
      const gates: HTMLElement[] = [];
      for (let r = 0; r < 3; r++) {
        if (r > 0) {
          const gate = el('div', 'sk-gate');
          for (const b of SKILL_BRANCHES) {
            const link = el('i', 'sk-link');
            link.style.setProperty('--hue', HUE[b.id].hue);
            gate.appendChild(link);
          }
          gate.appendChild(el('span', 'sk-lockline'));
          gates.push(gate);
          grid.appendChild(gate);
        }
        SKILL_BRANCHES.forEach((b, col) => {
          const def = SKILLS.find((s) => s.branch === b.id && s.row === r)!;
          const node = button(
            `sk-node row-${r}`,
            `<span class="sk-orb"><span class="sk-art">${skillIcon(def.id)}</span><i class="sk-lock">${lockIcon()}</i>` +
              `<em class="sk-plus">+</em><em class="sk-crown">MAX</em></span>` +
              `<span class="sk-pips"></span><span class="sk-name">${def.name}</span>`,
            `skill-${def.id}`,
            () => pick(def.id),
          );
          node.style.setProperty('--hue', HUE[b.id].hue);
          node.style.setProperty('--deep', HUE[b.id].deep);
          grid.appendChild(node);
          nodes[def.id] = {
            button: node,
            orb: node.querySelector('.sk-orb')!,
            pips: node.querySelector('.sk-pips')!,
            link: r > 0 ? (gates[r - 1]!.children[col] as HTMLElement) : null,
          };
        });
      }
      tree.appendChild(grid);

      // ---------- the detail card ----------
      const detail = el('div', 'sk-detail');
      const dHead = el('div', 'sk-d-head');
      const dMedal = medal('', 'md');
      const dName = el('div', 'sk-d-name', '<b></b><small></small><span class="sk-pips is-big"></span>');
      dHead.append(dMedal, dName);
      const compare = el('div', 'sk-compare');
      const nowBox = el('div', 'sk-now', '<small>Now</small><p></p>');
      const nextBox = el('div', 'sk-next', '<small>Next rank</small><p></p>');
      compare.append(nowBox, nextBox);
      const learn = button('btn sk-learn', '', 'skill-learn', () => learnPicked());
      detail.append(dHead, compare, learn);

      const main = el('div', 'sk-main');
      main.append(top, tree);
      root.append(main, detail);

      // ---------- keeping it in step ----------
      const syncDetail = (): void => {
        const s = view(picked);
        const branch = SKILL_BRANCHES.find((b) => b.id === s.branch)!;
        detail.style.setProperty('--hue', HUE[s.branch].hue);
        detail.style.setProperty('--deep', HUE[s.branch].deep);
        if (dMedal.dataset.id !== s.id) {
          dMedal.dataset.id = s.id;
          dMedal.innerHTML = skillIcon(s.id);
        }
        dName.querySelector('b')!.textContent = s.name;
        dName.querySelector('small')!.textContent = `${branch.name} · Rank ${s.rank} of ${s.max}`;
        dName.querySelector('.sk-pips')!.innerHTML = pipsHtml(s.rank, s.max);
        setClass(detail, 'is-max', s.rank >= s.max);
        nowBox.querySelector('p')!.textContent = s.now;
        nextBox.querySelector('small')!.textContent = s.next === null ? 'Mastered' : 'Next rank';
        nextBox.querySelector('p')!.innerHTML = s.next === null ? `${checkIcon()} Nothing left to learn` : '';
        if (s.next !== null) nextBox.querySelector('p')!.textContent = s.next;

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
        setClass(points, 'is-ready', info.points > 0);
        points.setAttribute('aria-label', `${info.points} skill points to spend`);
        words.querySelector('b')!.textContent = info.points === 1 ? 'point to spend' : 'points to spend';
        words.querySelector('small')!.textContent =
          info.spent >= SKILL_POINTS_MAX ? 'Every skill mastered!' : `${info.spent} of ${SKILL_POINTS_MAX} learned · 1 per level`;
        spent.set(info.spent / SKILL_POINTS_MAX);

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
          n.orb.style.setProperty('--p', (s.rank / s.max).toFixed(3));
          const pips = pipsHtml(s.rank, s.max);
          if (n.pips.innerHTML !== pips) n.pips.innerHTML = pips;
          if (n.link) {
            setClass(n.link, 'is-open', !locked);
            setClass(n.link, 'is-live', !locked && s.rank > 0);
          }
        }
        gates.forEach((gate, i) => {
          const need = SKILL_ROW_LEVELS[i + 1]!;
          const open = level >= need;
          setClass(gate, 'is-open', open);
          gate.querySelector('.sk-lockline')!.innerHTML = open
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
        pop(nodes[id].orb, 1.16, 300);
        pop(detail, 1.025, 240);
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
        const from = centreIn(ctx.root, learn);
        const node = nodes[id];
        sync();
        pop(points, 1.35, 420);
        const look = HUE[before.branch];
        // a spark carries the point from the button into the gem, then the gem wakes up
        orb(ctx.fx, from, centreIn(ctx.root, node.orb), look.hue, () => {
          if (!node.orb.isConnected) return;
          const at = centreIn(ctx.root, node.orb);
          const mastered = view(id).rank >= view(id).max;
          node.button.classList.remove('just-learned');
          void node.button.offsetWidth;
          node.button.classList.add('just-learned');
          burst(ctx.fx, at.x, at.y, look.burst, mastered ? 34 : 20, mastered ? 110 : 76);
          floatLabel(ctx.fx, at.x, at.y - 24, mastered ? 'Mastered!' : before.rank === 0 ? 'Learned!' : `Rank ${before.rank + 1}!`, 'gain');
          const pip = node.pips.querySelectorAll('.on');
          const last = pip[pip.length - 1];
          if (last) pop(last, 2.2, 520);
          pop(detail.querySelector('.sk-compare')!, 1.05, 320);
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
          floatLabel(ctx.fx, centreIn(ctx.root, reset).x, centreIn(ctx.root, reset).y + 34, `Needs ${info.respecCost} gems`, 'gain');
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
        sync();
        if (!reducedMotion()) {
          // every gem lets go of its light and the points fly home
          for (const n of Object.values(nodes)) {
            animate(n.orb, [{ filter: 'brightness(2.2)', scale: '1.1' }, { filter: 'brightness(1)', scale: '1' }], { duration: 480, easing: 'ease-out' });
          }
        }
        const at = centreIn(ctx.root, points);
        burst(ctx.fx, at.x, at.y, ['#C98BFF', '#FFD23F', '#FFF4DC'], 26, 90);
        pop(points, 1.5, 520);
      }

      sync();
    },
  };
};
