/** The layout audit of geode.spec.ts for screens whose tests live in a file of their own. */
import { expect, type Page } from '@playwright/test';

export interface AuditOptions {
  /** Test ids that must be on screen, clickable and not overlapping each other. */
  required?: string[];
  /** Test ids checked for overlap only when they happen to be visible. */
  optional?: string[];
  /** Check that every button is at least 44px. */
  touchTargets?: boolean;
}

/** Returns a description of every layout fault currently on screen. */
function audit(page: Page, o: AuditOptions = {}): Promise<string[]> {
  const options = { required: [], optional: [], touchTargets: true, ...o };
  return page.evaluate(({ required, optional, touchTargets }) => {
    const faults: string[] = [];
    const shell = document.getElementById('shell')!.getBoundingClientRect();
    const name = (el: Element): string =>
      (el as HTMLElement).dataset.testid ?? `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`;
    const shown = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      return (
        el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
        r.width > 1 && r.height > 1 &&
        r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight
      );
    };
    const inside = (r: DOMRect, box: DOMRect, slack: number): boolean =>
      r.left >= box.left - slack && r.right <= box.right + slack &&
      r.top >= box.top - slack && r.bottom <= box.bottom + slack;
    /** True when an ancestor scrolls vertically, so content below its fold is not a fault. */
    const scrolled = (el: Element): boolean => {
      for (let p = el.parentElement; p && p.id !== 'shell'; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return true;
      }
      return false;
    };

    // The page itself must never scroll.
    for (const root of [document.documentElement, document.body]) {
      if (root.scrollWidth > innerWidth + 1) faults.push(`page overflows horizontally (${root.scrollWidth} > ${innerWidth})`);
      if (root.scrollHeight > innerHeight + 1) faults.push(`page overflows vertically (${root.scrollHeight} > ${innerHeight})`);
    }
    window.scrollTo(200, 200);
    if (window.scrollX !== 0 || window.scrollY !== 0) faults.push('page can be scrolled');

    const boxes: Array<{ id: string; r: DOMRect }> = [];
    for (const id of [...required, ...optional]) {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el || !shown(el)) {
        if (required.includes(id)) faults.push(`${id} is not visible`);
        continue;
      }
      const r = el.getBoundingClientRect();
      if (!inside(r, shell, 1)) faults.push(`${id} sticks out of the game area`);
      boxes.push({ id, r });
      if (el instanceof HTMLButtonElement && required.includes(id)) {
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (hit && !el.contains(hit)) faults.push(`${id} is covered by ${name(hit)}`);
      }
    }
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 1 && h > 1) faults.push(`${a.id} overlaps ${b.id} by ${Math.round(w)}x${Math.round(h)}px`);
      }
    });

    if (touchTargets) {
      for (const el of document.querySelectorAll<HTMLElement>('button, [role="button"]')) {
        if (!shown(el)) continue;
        const min = 44;
        // offset sizes ignore transforms, so a pulsing button is measured at rest.
        // An invisible ::before or ::after that reaches past the edges takes the finger too.
        const pads = (['::before', '::after'] as const).map((p) => getComputedStyle(el, p))
          .filter((c) => c.content !== 'none' && c.position === 'absolute' && c.pointerEvents !== 'none');
        const w = Math.max(el.offsetWidth, ...pads.map((c) => parseFloat(c.width) || 0));
        const h = Math.max(el.offsetHeight, ...pads.map((c) => parseFloat(c.height) || 0));
        if (w < min - 0.5 || h < min - 0.5) {
          faults.push(`${name(el)} is only ${Math.round(w)}x${Math.round(h)}px`);
        }
      }
    }

    // Text must stay inside the game area and inside its own button.
    const walker = document.createTreeWalker(document.getElementById('shell')!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!node.textContent?.trim() || !shown(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width < 1) continue;
      const text = node.textContent.trim().slice(0, 30);
      if (!scrolled(parent) && !inside(r, shell, 2)) faults.push(`text "${text}" leaves the game area`);
      const button = parent.closest('button');
      if (button && (r.left < button.getBoundingClientRect().left - 2 || r.right > button.getBoundingClientRect().right + 2)) {
        faults.push(`text "${text}" overflows ${name(button)}`);
      }
    }
    return faults;
  }, options);
}

export async function expectClean(page: Page, label: string, options: AuditOptions = {}): Promise<void> {
  expect.soft(await audit(page, options), `layout: ${label}`).toEqual([]);
}
