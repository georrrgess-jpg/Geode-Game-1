/**
 * The shaft and the rock. Everything here moves by transform and opacity; the only canvas is the
 * crack layer over the rock, redrawn when the rock is hit.
 */
import { animate, burst, el, reducedMotion } from '../ui/dom';
import { digImg, digUrl, type Mood } from './uiArt';

export interface Scene {
  /** The walls behind the whole screen. */
  back: HTMLElement;
  /** The rock, the pick and the effects around them. */
  stage: HTMLElement;
  /** Effects that fly over the whole screen. */
  fx: HTMLElement;
  setMood(mood: Mood): void;
  /** Scroll one tile down the shaft. */
  descend(): void;
  /** Put a rock in place. `drop` lets it fall in. */
  setRock(mood: Mood, boss: boolean, seed: number, damage: number, drop: boolean): void;
  setDamage(damage: number): void;
  clearRock(): void;
  strike(grade: 'MISS' | 'GOOD' | 'PERFECT', damage: number, combo: number, mood: Mood): void;
  shatter(mood: Mood, boss: boolean): void;
  rubble(count: number): void;
  quake(power: number): void;
  resize(width: number, height: number): void;
}

const CRACK_COUNT = 9;

const random = (seed: number): (() => number) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return s / 0x100000000;
  };
};

export function createScene(): Scene {
  const back = el('div', 'dg-back');
  const walls = [el('i', 'dg-wall'), el('i', 'dg-wall')] as const;
  const motes = el('div', 'dg-motes', Array.from({ length: 14 }, (_, i) =>
    `<i style="left:${(i * 37 + 11) % 100}%;animation-delay:-${(i * 1.37) % 9}s;animation-duration:${7 + (i % 5)}s"></i>`,
  ).join(''));
  const speed = el('i', 'dg-speed');
  back.append(walls[0], walls[1], el('i', 'dg-shade'), motes, speed, el('i', 'dg-pulse'));

  const stage = el('div', 'dg-stage');
  const fx = el('div', 'dg-fx');
  const halo = el('i', 'dg-halo');
  const hold = el('div', 'dg-rockhold');
  const rock = el('div', 'dg-rock');
  const picture = el('img', 'dg-rockimg');
  const white = el('img', 'dg-rockimg dg-white');
  const cracks = el('canvas', 'dg-cracks');
  picture.alt = white.alt = '';
  picture.draggable = white.draggable = false;
  rock.append(picture, cracks, white);
  const pick = el('div', 'dg-pick', digImg('pick'));
  hold.append(halo, rock, pick);
  stage.append(hold);

  let front = 0;
  let moodKey = '';
  let rockName = '';
  let seed = 1;
  let damage = 0;

  const drawCracks = (): void => {
    const size = 420;
    if (cracks.width !== size) cracks.width = cracks.height = size;
    const ctx = cracks.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    if (damage <= 0 || !picture.complete) return;
    const rnd = random(seed);
    const shown = damage * CRACK_COUNT;
    const paths: Array<Array<[number, number]>> = [];
    for (let i = 0; i < CRACK_COUNT; i++) {
      // every crack is laid out each time, so earlier ones never move
      let x = size / 2 + (rnd() - 0.5) * size * 0.16;
      let y = size * 0.45 + (rnd() - 0.5) * size * 0.16;
      let a = (i / CRACK_COUNT) * Math.PI * 2 * 2.6 + rnd();
      const path: Array<[number, number]> = [[x, y]];
      for (let k = 0; k < 7; k++) {
        a += (rnd() - 0.5) * 1.3;
        const step = size * (0.035 + rnd() * 0.035);
        x += Math.cos(a) * step;
        y += Math.sin(a) * step;
        path.push([x, y]);
      }
      const part = Math.min(1, shown - i);
      if (part > 0) paths.push(path.slice(0, 2 + Math.round(part * 6)));
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    const pass = (style: string, width: number): void => {
      ctx.strokeStyle = style;
      for (const p of paths) {
        for (let i = 1; i < p.length; i++) {
          ctx.lineWidth = Math.max(1, width * (1 - (i / p.length) * 0.75));
          ctx.beginPath();
          ctx.moveTo(...p[i - 1]!);
          ctx.lineTo(...p[i]!);
          ctx.stroke();
        }
      }
    };
    const glow = getComputedStyle(stage).getPropertyValue('--glow').trim() || '#ffd23f';
    ctx.globalAlpha = 0.35;
    pass(glow, 20);
    ctx.globalAlpha = 1;
    pass('#1e0f26', 9);
    pass(glow, 3.5 + damage * 3);
    // only on the stone
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(picture, 0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
  };
  picture.addEventListener('load', drawCracks);

  const centre = (): { x: number; y: number; r: number } => {
    const a = fx.getBoundingClientRect();
    const b = rock.getBoundingClientRect();
    return { x: b.left + b.width / 2 - a.left, y: b.top + b.height * 0.45 - a.top, r: b.width / 2 };
  };

  /** A stone chip flung on an arc. */
  const chip = (x: number, y: number, dx: number, dy: number, size: number, ms: number, delay = 0): void => {
    if (fx.childElementCount > 80) return;
    const c = el('img', 'dg-chip');
    c.src = digUrl(`chunk-${1 + Math.floor(Math.random() * 3)}`);
    c.alt = '';
    c.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
    fx.appendChild(c);
    const spin = (Math.random() - 0.5) * 720;
    const an = animate(c, [
      { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy}px)) rotate(${spin * 0.5}deg) scale(1)`, opacity: 1, offset: 0.4 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy * 0.2 + Math.abs(dy) + 90}px)) rotate(${spin}deg) scale(0.8)`, opacity: 0 },
    ], { duration: ms, delay, easing: 'cubic-bezier(.25,.6,.55,1)', fill: 'backwards' });
    if (an) an.onfinish = () => c.remove();
    else c.remove();
  };

  const flash = (x: number, y: number, size: number, color: string, ms: number): void => {
    const f = el('i', 'dg-flash');
    f.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;--c:${color}`;
    fx.appendChild(f);
    const an = animate(f, [
      { transform: 'translate(-50%,-50%) scale(0.2)', opacity: 1 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.9, offset: 0.25 },
      { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 0 },
    ], { duration: ms, easing: 'ease-out' });
    if (an) an.onfinish = () => f.remove();
    else f.remove();
  };

  const word = (text: string, x: number, y: number, cls: string): void => {
    fx.querySelectorAll(`.dg-word.${cls}`).forEach((n) => n.remove());
    const w = el('b', `dg-word ${cls}`);
    w.textContent = text;
    w.style.cssText = `left:${x}px;top:${y}px`;
    fx.appendChild(w);
    const an = animate(w, [
      { transform: 'translate(-50%,-50%) scale(2) rotate(-6deg)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(-3deg)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-70%) scale(1) rotate(-3deg)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-130%) scale(0.9)', opacity: 0 },
    ], { duration: 780, easing: 'ease-out' });
    if (an) an.onfinish = () => w.remove();
    else window.setTimeout(() => w.remove(), 700);
  };

  const quake = (power: number): void => {
    for (const node of [back, stage]) {
      animate(node, [
        { translate: '0 0' }, { translate: `${-power}px ${power * 0.6}px` }, { translate: `${power * 0.8}px ${-power * 0.5}px` },
        { translate: `${-power * 0.45}px ${power * 0.2}px` }, { translate: `${power * 0.2}px 0` }, { translate: '0 0' },
      ], { duration: 220 + power * 14, easing: 'ease-out' });
    }
  };

  return {
    back,
    stage,
    fx,
    quake,
    setMood(mood) {
      if (mood.key === moodKey) return;
      const first = !moodKey;
      moodKey = mood.key;
      front = 1 - front;
      const next = walls[front]!;
      next.style.backgroundImage = `url("${digUrl(`wall-${mood.key}`)}")`;
      next.classList.add('is-on');
      walls[1 - front]!.classList.remove('is-on');
      if (first) animate(next, [{ opacity: 1 }, { opacity: 1 }], { duration: 1 });
      for (const n of [back, stage, fx]) {
        n.style.setProperty('--glow', mood.glow);
        n.style.setProperty('--mote', mood.mote);
        n.style.setProperty('--chip', mood.stone);
      }
    },
    resize(width, height) {
      const tile = Math.ceil((width * 16) / 9);
      back.style.setProperty('--tile', `${tile}px`);
      back.style.setProperty('--tall', `${height + tile}px`);
    },
    descend() {
      const tile = back.style.getPropertyValue('--tile') || '0px';
      for (const w of walls) {
        animate(w, [{ transform: 'translateY(0)' }, { transform: `translateY(-${tile})` }],
          { duration: 950, easing: 'cubic-bezier(.55,.05,.25,1)' });
      }
      animate(speed, [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 950 });
    },
    setRock(mood, boss, s, dmg, drop) {
      const name = `${boss ? 'boss' : 'rock'}-${mood.key}`;
      seed = s;
      damage = dmg;
      if (name !== rockName) {
        rockName = name;
        picture.src = white.src = digUrl(name);
      }
      hold.classList.toggle('is-boss', boss);
      rock.classList.remove('is-gone');
      drawCracks();
      if (!drop) return;
      animate(rock, [
        { transform: 'translateY(-70%) scale(0.7)', opacity: 0 },
        { transform: 'translateY(0) scale(1.12, 0.86)', opacity: 1, offset: 0.55 },
        { transform: 'translateY(-5%) scale(0.95, 1.06)', offset: 0.75 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ], { duration: boss ? 760 : 460, delay: boss ? 280 : 0, easing: 'ease-in', fill: 'backwards' });
      window.setTimeout(() => {
        if (!rock.isConnected) return;
        const c = centre();
        for (let i = 0; i < 6; i++) chip(c.x + (i - 2.5) * c.r * 0.3, c.y + c.r * 0.75, (i - 2.5) * 30, -20 - Math.random() * 20, 10 + Math.random() * 8, 520);
        if (boss) quake(10);
      }, boss ? 700 : 250);
    },
    setDamage(dmg) {
      damage = dmg;
      drawCracks();
    },
    clearRock() {
      rock.classList.add('is-gone');
    },
    strike(grade, dmg, combo, mood) {
      animate(pick, [
        { transform: 'rotate(34deg) translate(8%,-10%)' },
        { transform: 'rotate(-52deg) translate(-6%,6%)', offset: 0.3 },
        { transform: 'rotate(-34deg)', offset: 0.5 },
        { transform: 'rotate(0deg)' },
      ], { duration: 330, easing: 'ease-out' });
      window.setTimeout(() => {
        const c = centre();
        const tx = c.x + c.r * 0.28;
        const ty = c.y - c.r * 0.35;
        if (grade === 'MISS') {
          word('MISS', c.x, c.y - c.r * 0.7, 'is-miss');
          burst(fx, tx, ty, ['#B8B0C4', '#8C849C'], 6, 34);
          animate(rock, [{ translate: '0' }, { translate: '-6px 0' }, { translate: '5px 0' }, { translate: '0' }], { duration: 200 });
          quake(3);
          return;
        }
        const perfect = grade === 'PERFECT';
        animate(white, [{ opacity: perfect ? 0.95 : 0.6 }, { opacity: 0 }], { duration: perfect ? 260 : 170, easing: 'ease-out' });
        animate(rock, [
          { transform: 'scale(1)' }, { transform: `scale(${perfect ? '1.1, 0.88' : '1.05, 0.94'})`, offset: 0.2 },
          { transform: 'scale(0.96, 1.05)', offset: 0.5 }, { transform: 'scale(1)' },
        ], { duration: 320, easing: 'ease-out' });
        quake(perfect ? 6 + Math.min(6, combo) : 3.5);
        flash(tx, ty, c.r * (perfect ? 2 : 1.2), perfect ? mood.glow : '#fff1c8', 320);
        burst(fx, tx, ty, perfect ? ['#FFF4DC', ...mood.chips] : mood.chips, perfect ? 18 : 9, perfect ? 90 : 55);
        const n = perfect ? 7 + Math.min(5, combo) : 4;
        for (let i = 0; i < n; i++) {
          chip(tx, ty, (Math.random() - 0.5) * c.r * 2.6, -20 - Math.random() * c.r * 0.8, 8 + Math.random() * (perfect ? 18 : 11), 520 + Math.random() * 260);
        }
        word(perfect ? (combo > 1 ? `PERFECT ×${combo}` : 'PERFECT') : 'GOOD', c.x, c.y - c.r * 0.92, perfect ? 'is-perfect' : 'is-good');
        word(`-${dmg}`, c.x - c.r * 0.45, c.y - c.r * 0.1, 'is-dmg');
      }, reducedMotion() ? 0 : 80);
    },
    shatter(mood, boss) {
      window.setTimeout(() => {
        const c = centre();
        rock.classList.add('is-gone');
        flash(c.x, c.y, c.r * (boss ? 5 : 3.6), mood.glow, boss ? 700 : 480);
        flash(c.x, c.y, c.r * 2, '#ffffff', 300);
        burst(fx, c.x, c.y, ['#FFF4DC', ...mood.chips], boss ? 34 : 22, c.r * 1.3);
        const n = boss ? 34 : 20;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const d = c.r * (0.9 + Math.random() * 1.1);
          chip(c.x + Math.cos(a) * c.r * 0.3, c.y + Math.sin(a) * c.r * 0.3, Math.cos(a) * d * 1.4,
            Math.sin(a) * d * 0.8 - c.r * 0.4, (i % 4 === 0 ? c.r * 0.45 : 12 + Math.random() * 18), 640 + Math.random() * 380);
        }
        quake(boss ? 14 : 8);
      }, reducedMotion() ? 0 : 150);
    },
    rubble(count) {
      const w = fx.clientWidth;
      const h = fx.clientHeight;
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        const c = el('img', 'dg-chip');
        c.src = digUrl(`chunk-${1 + (i % 3)}`);
        c.alt = '';
        const size = 20 + Math.random() * 54;
        c.style.cssText = `left:${Math.random() * w}px;top:-60px;width:${size}px;height:${size}px`;
        fx.appendChild(c);
        const an = animate(c, [
          { transform: 'translate(-50%,0) rotate(0)' },
          { transform: `translate(-50%,${h + 120}px) rotate(${(Math.random() - 0.5) * 500}deg)` },
        ], { duration: 700 + Math.random() * 500, delay: Math.random() * 700, easing: 'cubic-bezier(.45,0,.9,.6)', fill: 'backwards' });
        if (an) an.onfinish = () => c.remove();
        else c.remove();
      }
    },
  };
}
