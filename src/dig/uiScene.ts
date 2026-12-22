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
  descend(ms: number): void;
  /** The floor's number, large in the empty shaft while riding down to it. */
  title(text: string, sub: string, ms: number): void;
  /** The hammer that does the striking. */
  setHammer(url: string): void;
  /** Put a rock in place. `drop` lets it fall in. */
  setRock(mood: Mood, boss: boolean, floor: number, seed: number, damage: number, drop: boolean): void;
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
  const hammer = pick.querySelector('img')!;
  hold.append(halo, rock, pick);
  stage.append(hold);

  let front = 0;
  let moodKey = '';
  let rockName = '';
  let seed = 1;
  let damage = 0;
  let wear = 0;
  /** Which third of its life the rock is in: each one looks worse. */
  const wearOf = (d: number): number => (d >= 0.66 ? 2 : d >= 0.33 ? 1 : 0);
  let dropTimer = 0;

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
    // splinters broken away show the burning heart of the stone; kept off the middle, where a boss has its face
    const holes = random(seed ^ 0x5eed);
    for (let i = 0; i < wearOf(damage) * 2; i++) {
      const at = (i / 4) * Math.PI * 2 + 0.6 + holes() * 0.7;
      const reach = size * (0.2 + holes() * 0.07);
      const hx = size / 2 + Math.cos(at) * reach;
      const hy = size / 2 + Math.sin(at) * reach * 0.85;
      const hr = size * (0.034 + holes() * 0.022);
      const lean = holes() * Math.PI;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const d = hr * (k % 2 ? 0.35 + holes() * 0.3 : 0.8 + holes() * 0.7);
        const x = Math.cos(a) * d * 1.5;
        const y = Math.sin(a) * d * 0.7;
        ctx[k ? 'lineTo' : 'moveTo'](hx + x * Math.cos(lean) - y * Math.sin(lean), hy + x * Math.sin(lean) + y * Math.cos(lean));
      }
      ctx.closePath();
      ctx.fillStyle = '#2a0d24';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#1e0f26';
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = glow;
      ctx.stroke();
    }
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

  const ring = (x: number, y: number, size: number, ms: number): void => {
    const r = el('i', 'dg-ring');
    r.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
    fx.appendChild(r);
    const an = animate(r, [
      { transform: 'translate(-50%,-50%) scale(0.15)', opacity: 1 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
    ], { duration: ms, easing: 'cubic-bezier(.1,.7,.3,1)' });
    if (an) an.onfinish = () => r.remove();
    else r.remove();
  };

  /** Where the middle of the stage is, even while there is no rock in it. */
  const middle = (): { x: number; y: number } => {
    const a = fx.getBoundingClientRect();
    const b = stage.getBoundingClientRect();
    return { x: b.left + b.width / 2 - a.left, y: b.top + b.height / 2 - a.top };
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
    setHammer(url) {
      if (hammer.getAttribute('src') !== url) hammer.src = url;
    },
    title(text, sub, ms) {
      fx.querySelectorAll('.dg-ride').forEach((n) => n.remove());
      if (reducedMotion()) return;
      const t = el('div', 'dg-ride', '<b></b><small></small>');
      t.querySelector('b')!.textContent = text;
      t.querySelector('small')!.textContent = sub;
      const c = middle();
      t.style.cssText = `left:${c.x}px;top:${c.y}px`;
      fx.appendChild(t);
      const an = animate(t, [
        { transform: 'translate(-50%,60%) scale(0.8)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.3 },
        { transform: 'translate(-50%,-60%) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%,-190%) scale(0.9)', opacity: 0 },
      ], { duration: ms, easing: 'ease-out' });
      if (an) an.onfinish = () => t.remove();
      else t.remove();
      for (let i = 0; i < 12; i++) {
        chip(Math.random() * fx.clientWidth, fx.clientHeight * (0.55 + Math.random() * 0.4), (Math.random() - 0.5) * 40,
          -90 - Math.random() * 160, 6 + Math.random() * 12, ms * 0.8, Math.random() * 180);
      }
    },
    descend(ms) {
      const tile = back.style.getPropertyValue('--tile') || '0px';
      for (const w of walls) {
        animate(w, [{ transform: 'translateY(0)' }, { transform: `translateY(-${tile})` }],
          { duration: ms, easing: 'cubic-bezier(.5,.05,.3,1)' });
      }
      animate(speed, [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: ms });
    },
    setRock(mood, boss, floor, s, dmg, drop) {
      const name = boss ? `boss-${mood.key}` : `rock-${mood.key}-${(floor - 1) % 3}`;
      seed = s;
      damage = dmg;
      wear = wearOf(dmg);
      hold.dataset.wear = String(wear);
      window.clearTimeout(dropTimer);
      if (name !== rockName) {
        rockName = name;
        picture.src = white.src = digUrl(name);
      }
      hold.classList.toggle('is-boss', boss);
      rock.classList.remove('is-gone');
      drawCracks();
      if (!drop) return;
      animate(rock, boss ? [
        // a shadow looms, it slams down, then it rears up and roars
        { transform: 'translateY(-95%) scale(1.3)', opacity: 0, filter: 'brightness(0)' },
        { transform: 'translateY(-60%) scale(1.25)', opacity: 1, filter: 'brightness(0)', offset: 0.22 },
        { transform: 'translateY(0) scale(1.22, 0.74)', opacity: 1, filter: 'brightness(1.8)', offset: 0.42 },
        { transform: 'translateY(-6%) scale(0.94, 1.08)', filter: 'brightness(1)', offset: 0.54 },
        { transform: 'translateY(0) scale(1)', offset: 0.64 },
        { transform: 'scale(1.16) rotate(-4deg)', offset: 0.74 },
        { transform: 'scale(1.14) rotate(4deg)', offset: 0.82 },
        { transform: 'scale(1.15) rotate(-3deg)', offset: 0.9 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ] : [
        { transform: 'translateY(-70%) scale(0.7)', opacity: 0 },
        { transform: 'translateY(0) scale(1.12, 0.86)', opacity: 1, offset: 0.55 },
        { transform: 'translateY(-5%) scale(0.95, 1.06)', offset: 0.75 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ], { duration: boss ? 1150 : 380, easing: boss ? 'ease-in-out' : 'ease-in', fill: 'backwards' });
      dropTimer = window.setTimeout(() => {
        if (!rock.isConnected) return;
        const c = centre();
        const n = boss ? 16 : 6;
        for (let i = 0; i < n; i++) {
          const k = i - (n - 1) / 2;
          chip(c.x + k * c.r * (boss ? 0.14 : 0.3), c.y + c.r * 0.75, k * (boss ? 22 : 30), -20 - Math.random() * (boss ? 70 : 20), 10 + Math.random() * (boss ? 18 : 8), 560);
        }
        if (!boss) return;
        quake(16);
        ring(c.x, c.y + c.r * 0.5, c.r * 4, 620);
        flash(c.x, c.y, c.r * 3.4, mood.glow, 520);
      }, boss ? 480 : 210);
    },
    setDamage(dmg) {
      damage = dmg;
      drawCracks();
      const next = wearOf(dmg);
      if (next <= wear) return;
      wear = next;
      hold.dataset.wear = String(wear);
      window.setTimeout(() => {
        const c = centre();
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          chip(c.x + Math.cos(a) * c.r * 0.6, c.y + Math.sin(a) * c.r * 0.5, Math.cos(a) * c.r, Math.sin(a) * c.r * 0.5 - 30,
            14 + Math.random() * 24, 700);
        }
        ring(c.x, c.y, c.r * 2.8, 420);
      }, reducedMotion() ? 0 : 100);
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
      if (boss) {
        // it shudders and whitens before it goes
        animate(white, [{ opacity: 0 }, { opacity: 0.8, offset: 0.3 }, { opacity: 0.3, offset: 0.5 }, { opacity: 1 }], { duration: 330 });
        animate(rock, [{ translate: '0' }, { translate: '-9px 0' }, { translate: '9px -3px' }, { translate: '-8px 2px' },
          { translate: '8px 0' }, { translate: '-5px 0' }, { translate: '0' }], { duration: 330 });
      }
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
        quake(boss ? 18 : 8);
        ring(c.x, c.y, c.r * (boss ? 6 : 3.4), boss ? 700 : 420);
        if (!boss) return;
        const rays = el('i', 'dg-burst');
        rays.style.cssText = `left:${c.x}px;top:${c.y}px`;
        fx.appendChild(rays);
        const an = animate(rays, [
          { transform: 'translate(-50%,-50%) scale(0.2) rotate(0deg)', opacity: 1 },
          { transform: 'translate(-50%,-50%) scale(1.2) rotate(40deg)', opacity: 0 },
        ], { duration: 900, easing: 'ease-out' });
        if (an) an.onfinish = () => rays.remove();
        else rays.remove();
        word('BOSS DOWN!', c.x, c.y, 'is-boss');
      }, reducedMotion() ? 0 : boss ? 330 : 120);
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
