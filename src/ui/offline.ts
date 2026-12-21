/** Offline earnings: a bouncing treasure chest that bursts open on claim. */
import { formatNum, INK } from '../shared/theme';
import { animate, button, centreIn, el, flyIcons, reducedMotion, type UiContext } from './dom';
import { coinIcon } from './icons';

export interface OfflineModal {
  show(coins: number): void;
  close(): void;
  readonly open: boolean;
}

function coin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, squash = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squash, 1);
  ctx.fillStyle = '#FFC93C';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#E8930C';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFF3C4';
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.38, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** openAt: seconds (canvas age) when the claim happened, or null while waiting. */
function paintChest(
  ctx: CanvasRenderingContext2D, w: number, h: number, age: number, openAt: number | null,
): void {
  const s = Math.min(w / 220, h / 170);
  ctx.translate(w / 2, h / 2 + 8 * s);
  ctx.scale(s, s);
  const since = openAt === null ? -1 : age - openAt;
  const cycle = age % 2.2;
  const hop = since < 0 && cycle < 0.5 ? Math.sin((cycle / 0.5) * Math.PI) : 0;
  const peek = since >= 0 ? Math.min(1, since / 0.18) : hop * 0.22;

  const halo = ctx.createRadialGradient(0, -8, 0, 0, -8, 110);
  halo.addColorStop(0, `rgba(255,224,120,${0.45 + peek * 0.5})`);
  halo.addColorStop(1, 'rgba(255,224,120,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-120, -110, 240, 200);

  ctx.fillStyle = 'rgba(30,27,46,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 58, 74 - hop * 6, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -hop * 10);
  ctx.rotate(hop * Math.sin(age * 34) * 0.04);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;

  // coin heap inside the chest
  for (let i = 0; i < 11; i++) {
    coin(ctx, -48 + i * 9.6, -8 - Math.sin((i / 10) * Math.PI) * 14 - (i % 3) * 3, 10);
  }

  // body
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.fillStyle = '#9A5B2B';
  ctx.beginPath();
  ctx.roundRect(-62, -4, 124, 58, [4, 4, 14, 14]);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#B9773D';
  ctx.fillRect(-59, -1, 118, 16);
  ctx.strokeStyle = '#6E3D1A';
  ctx.lineWidth = 2;
  for (const y of [17, 35]) {
    ctx.beginPath();
    ctx.moveTo(-60, y);
    ctx.lineTo(60, y);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  for (const x of [-46, 34]) {
    ctx.fillStyle = '#F2C14E';
    ctx.beginPath();
    ctx.rect(x, -4, 12, 58);
    ctx.fill();
    ctx.stroke();
  }

  // lid: lifts and tips back as it opens
  ctx.save();
  const lift = since >= 0 ? peek * 42 : peek * 34;
  ctx.translate(0, -6 - lift);
  ctx.scale(1, since >= 0 ? 1 - peek * 0.4 : 1);
  ctx.lineWidth = 3.5;
  ctx.fillStyle = '#B9773D';
  ctx.beginPath();
  ctx.moveTo(-66, 2);
  ctx.quadraticCurveTo(-64, -40, -30, -42);
  ctx.lineTo(30, -42);
  ctx.quadraticCurveTo(64, -40, 66, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,230,180,0.3)';
  ctx.beginPath();
  ctx.ellipse(-26, -30, 26, 7, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F2C14E';
  ctx.lineWidth = 3;
  for (const x of [-46, 34]) {
    ctx.beginPath();
    ctx.rect(x, -41, 12, 43);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-67, -3, 134, 9, 3);
  ctx.fill();
  ctx.stroke();
  if (since < 0) {
    ctx.beginPath();
    ctx.roundRect(-13, -6, 26, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-2, 6, 4, 9);
  }
  ctx.restore();

  // coin fountain
  if (since >= 0 && !reducedMotion()) {
    for (let i = 0; i < 22; i++) {
      const t = since - (i % 8) * 0.03;
      if (t < 0) continue;
      const vx = ((i * 47) % 23) / 23 - 0.5;
      const vy = 190 + ((i * 31) % 90);
      coin(ctx, vx * 300 * t, -14 - vy * t + 320 * t * t, 8, Math.abs(Math.cos(t * 14 + i)) * 0.8 + 0.2);
    }
  }

  // twinkles
  ctx.fillStyle = '#FFFDF0';
  for (let i = 0; i < 5; i++) {
    const p = (age * 0.7 + i * 0.21) % 1;
    const r = Math.sin(p * Math.PI) * 7;
    const x = [-84, 78, -60, 66, 6][i]!;
    const y = [-30, -38, 24, 30, -66][i]!;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }
}

export function createOfflineModal(
  layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext, coinTarget: () => Element,
): OfflineModal {
  let node: HTMLElement | null = null;
  let stop: (() => void) | null = null;

  const close = (): void => {
    if (!node) return;
    const leaving = node;
    const dispose = stop;
    node = null;
    stop = null;
    leaving.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
    leaving.removeAttribute('data-testid');
    leaving.classList.add('leaving');
    window.setTimeout(() => {
      dispose?.();
      leaving.remove();
    }, 220);
    ui.lock('offline', false);
  };

  return {
    close,
    get open() {
      return node !== null;
    },
    show(coins) {
      if (node) return;
      node = el('div', 'modal-layer', '', 'offline-modal');
      node.setAttribute('role', 'dialog');
      node.setAttribute('aria-modal', 'true');
      node.setAttribute('aria-label', 'Offline earnings');
      node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      const card = el('div', 'modal-card');
      card.appendChild(el('div', 'reveal-ribbon', '<span>Welcome back</span>'));
      const chest = el('canvas', 'chest');
      let openAt: number | null = null;
      let age = 0;
      stop = ui.art.add(chest, (ctx, _time, w, h, a) => {
        age = a;
        paintChest(ctx, w, h, a, openAt);
      });
      card.appendChild(chest);
      card.appendChild(el('p', 'modal-line', 'Your Auto-Chisel kept cracking while you were away.'));
      const amount = el('div', 'offline-amount', `${coinIcon()}<b>${formatNum(0)}</b>`);
      card.appendChild(amount);
      const value = amount.querySelector('b')!;
      const started = performance.now();
      const count = (): void => {
        const k = Math.min(1, (performance.now() - started) / 900);
        value.textContent = formatNum(coins * (1 - Math.pow(1 - k, 3)));
        if (k < 1 && value.isConnected) requestAnimationFrame(count);
        else value.textContent = formatNum(coins);
      };
      requestAnimationFrame(count);

      const claim = button('btn btn-emerald claim-offline', 'Claim coins', 'offline-claim', () => {
        if (claim.disabled) return;
        claim.disabled = true;
        openAt = age;
        const from = centreIn(ui.root, chest);
        ui.sound.ui('claim');
        ui.lock('offline', false);
        ui.engine.claimOffline();
        flyIcons(fxLayer, from, centreIn(ui.root, coinTarget()), coinIcon(), 10);
        window.setTimeout(close, 700);
      });
      card.appendChild(claim);
      node.appendChild(card);
      layer.appendChild(node);
      ui.lock('offline', true);
      ui.sound.ui('open');
      claim.focus({ preventScroll: true });
      animate(
        card,
        [
          { transform: 'scale(0.5) translateY(60px)', opacity: 0 },
          { transform: 'scale(1.05)', opacity: 1, offset: 0.65 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: 420, easing: 'ease-out' },
      );
    },
  };
}
