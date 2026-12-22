/**
 * The GEODE CRACK icon set. Most icons are pre-rendered 3D sprites (art/icons.py), wrapped in an
 * <svg class="ico"> so they are sized by CSS like any vector icon. The 48px drawings below them
 * are the fallback when a sprite is missing, and still serve the small control glyphs.
 * Gradients live in one hidden sprite (installIconDefs) and are shared by every drawn icon.
 */
import { preloadSprites, spriteUrl } from '../render/sprites';
import { INK } from '../shared/theme';

void preloadSprites('icon/', 'rank/');

const svg = (body: string, cls = '', box = '0 0 48 48'): string =>
  `<svg class="ico ${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;

/** The rendered sprite icon/<name> at icon size, or the drawing when there is none. */
const art = (name: string, cls: string, drawn: () => string, style = ''): string => {
  const url = spriteUrl(`icon/${name}`);
  if (!url) return drawn();
  return svg(`<image href="${url}" width="48" height="48"/>`, `ico-art ${cls}`).replace(
    '<svg ', style ? `<svg style="${style}" ` : '<svg ');
};

const s = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
const thin = `stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
const g = (id: string): string => `url(#gc-${id})`;
const glint = (d: string, w = 2.6, o = 0.9): string =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;

const RAMPS: Record<string, [string, string, string]> = {
  gold: ['#FFF3A8', '#FFC93C', '#E8860C'],
  steel: ['#F4F8FF', '#B9C6DC', '#6C7896'],
  wood: ['#E9AE6A', '#B06D34', '#74401B'],
  gem: ['#C8FFF4', '#2FE6C8', '#0B8F83'],
  red: ['#FF9C8A', '#F0503F', '#A8202F'],
  green: ['#B8F7A8', '#41CF6B', '#147A45'],
  blue: ['#BDEBFF', '#43A9F5', '#1D55B8'],
  violet: ['#E9C8FF', '#A55BF0', '#57239E'],
  cream: ['#FFFFFF', '#FFF1D2', '#DDBD86'],
  stone: ['#D3C8C4', '#9A8D8C', '#5C5260'],
  ember: ['#FFE08A', '#FF8A34', '#D43A1F'],
};

/** Add the shared gradients to the document (once per HUD root). */
export function installIconDefs(root: HTMLElement): void {
  const defs = Object.entries(RAMPS)
    .map(
      ([id, [a, b, c]]) =>
        `<linearGradient id="gc-${id}" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="0.5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`,
    )
    .join('');
  const holder = document.createElement('div');
  holder.className = 'icon-defs';
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML = `<svg width="0" height="0" focusable="false"><defs>${defs}</defs></svg>`;
  root.appendChild(holder);
}

export const coinIcon = (cls = ''): string =>
  art('coin', cls, () =>
    svg(
      `<circle cx="24" cy="24" r="20" fill="${g('gold')}" ${s}/>
       <circle cx="24" cy="24" r="13.5" fill="#FFB526" stroke="#C4700A" stroke-width="2"/>
       <path d="M24 14l7 10-7 10-7-10z" fill="#FFE98F" stroke="#C4700A" stroke-width="1.8" stroke-linejoin="round"/>
       <path d="M24 14v20l-7-10z" fill="#FFF6C4"/>
       ${glint('M10 19a15 15 0 0 1 9-9', 3.4)}`,
      cls,
    ),
  );

export const gemIcon = (cls = ''): string =>
  art('gem', cls, () =>
    svg(
      `<path d="M13 8h22l9 12-20 22L4 20z" fill="${g('gem')}" ${s}/>
       <path d="M4 20h40L24 42z" fill="#12B8A2" opacity="0.75"/>
       <path d="M16 20l8 22 8-22-8-12z" fill="#43F0D4" opacity="0.8"/>
       <path d="M13 8l3 12 8-12 8 12 3-12M4 20h40M16 20l8 22 8-22" fill="none" stroke="#08665E" stroke-width="1.5" stroke-linejoin="round"/>
       <path d="M13 8h22l9 12-20 22L4 20z" fill="none" ${s}/>
       ${glint('M11 17l4-5', 3)}`,
      cls,
    ),
  );

export const hammerIcon = (cls = ''): string =>
  art('power', cls, () =>
    svg(
      `<g transform="rotate(42 24 24)">
         <rect x="20" y="17" width="8" height="29" rx="3.4" fill="${g('wood')}" ${s}/>
         <path d="M20 32h8M20 36.5h8M20 41h8" stroke="${INK}" stroke-width="1.6"/>
         <rect x="8" y="4" width="32" height="17" rx="4.5" fill="${g('steel')}" ${s}/>
         <path d="M13 4.5v16M35 4.5v16" stroke="#5B668A" stroke-width="2.4"/>
         <rect x="19" y="7" width="10" height="11" rx="2.5" fill="${g('gold')}" ${thin}/>
         ${glint('M15 8h3M11 8v6', 2.4)}
       </g>`,
      cls,
    ),
  );

export const cloverIcon = (cls = ''): string =>
  art('fortune', cls, () =>
    svg(
      `<path d="M25 26c2 8 5 12 11 17" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
       <path d="M25 26c2 8 5 12 11 17" fill="none" stroke="#2F9E57" stroke-width="3" stroke-linecap="round"/>
       <g fill="${g('green')}" ${s}>
         <path d="M23 22C11 22 6 16 9 12c-1-6 8-8 14 10z"/>
         <path d="M25 22C24 10 30 5 34 8c6-1 8 8-9 14z"/>
         <path d="M25 24c12 0 17 6 14 10 1 6-8 8-14-10z"/>
         <path d="M23 24c1 12-5 17-9 14-6 1-8-8 9-14z"/>
       </g>
       <path d="M23 22l-8-7M25 22l7-8M25 24l8 7M23 24l-7 8" stroke="#146B3B" stroke-width="1.6" stroke-linecap="round"/>
       ${glint('M11 12c1-2 4-3 6-1M29 9c2-2 4-1 5 0', 2.2)}`,
      cls,
    ),
  );

export const buddyIcon = (cls = ''): string =>
  art('buddy', cls, () =>
    svg(
      `<path d="M24 11V5" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
       <circle cx="24" cy="5.5" r="3.4" fill="${g('ember')}" ${thin}/>
       <rect x="3" y="21" width="7" height="12" rx="3" fill="${g('steel')}" ${s}/>
       <rect x="38" y="21" width="7" height="12" rx="3" fill="${g('steel')}" ${s}/>
       <path d="M8 24c0-9 7-14 16-14s16 5 16 14v10c0 5-4 9-9 9H17c-5 0-9-4-9-9z" fill="${g('gold')}" ${s}/>
       <rect x="12.5" y="19" width="23" height="15" rx="7.5" fill="#2A2350" ${s}/>
       <circle cx="19" cy="26.5" r="3.6" fill="#7FF6FF"/><circle cx="29" cy="26.5" r="3.6" fill="#7FF6FF"/>
       <circle cx="18" cy="25.3" r="1.2" fill="#fff"/><circle cx="28" cy="25.3" r="1.2" fill="#fff"/>
       <path d="M19 38.5h10" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
       ${glint('M12 20c2-4 6-6 10-6', 2.4)}`,
      cls,
    ),
  );

export const geodeIcon = (cls = ''): string =>
  art('geode', cls, () =>
    svg(
      `<path d="M5 30l2-14L17 6l15-1 10 10 3 15-9 12-21 1z" fill="${g('stone')}" ${s}/>
       <path d="M13 28l2-11 8-6 11 1 5 9-3 11-11 6z" fill="#3D1670" ${s}/>
       <path d="M17 29l4-14 4 16zM24 33l6-19 4 17z" fill="${g('violet')}" ${thin}/>
       ${glint('M20 26l1.5-7M29 27l1.5-8M9 18l6-8', 2)}`,
      cls,
    ),
  );

export const mapIcon = (cls = ''): string =>
  art('map', cls, () =>
    svg(
      `<path d="M5 11l12-5 14 6 12-5v30l-12 5-14-6-12 5z" fill="${g('cream')}" ${s}/>
       <path d="M17 6v30l14 6V12z" fill="#E8CB93" opacity="0.75"/>
       <path d="M17 6v30M31 12v30" stroke="${INK}" stroke-width="1.6"/>
       <path d="M9 33c4-2 3-7 8-8s5 4 9 2" fill="none" stroke="#C4451F" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.5 5"/>
       <path d="M34 9c5 0 8 3.6 8 7.6 0 5-8 13-8 13s-8-8-8-13c0-4 3-7.6 8-7.6z" fill="${g('red')}" ${s}/>
       <circle cx="34" cy="17" r="3" fill="#FFF4DC" ${thin}/>`,
      cls,
    ),
  );

export const hammersIcon = (cls = ''): string =>
  art('hammers', cls, () =>
    svg(
      `<g transform="rotate(-42 24 24)">
         <rect x="21" y="14" width="6.5" height="30" rx="3" fill="${g('wood')}" ${s}/>
         <rect x="12" y="4" width="24" height="13" rx="4" fill="${g('gold')}" ${s}/>
         <path d="M17 5v11M31 5v11" stroke="#B5720D" stroke-width="2"/>
       </g>
       <g transform="rotate(42 24 24)">
         <rect x="21" y="14" width="6.5" height="30" rx="3" fill="${g('wood')}" ${s}/>
         <rect x="11" y="3" width="26" height="14" rx="4" fill="${g('steel')}" ${s}/>
         <path d="M16 4v12M32 4v12" stroke="#5B668A" stroke-width="2"/>
         ${glint('M19 7h5', 2.2)}
       </g>`,
      cls,
    ),
  );

export const crystalsIcon = (cls = ''): string =>
  art('crystals', cls, () =>
    svg(
      `<path d="M5 40l3-17 7-5 6 8v14z" fill="${g('blue')}" ${s}/>
       <path d="M27 40l1-16 8-7 7 8-4 15z" fill="${g('red')}" ${s}/>
       <path d="M15 40V14l9-10 9 10v26z" fill="${g('violet')}" ${s}/>
       <path d="M24 5v34M15 14l9 5 9-5" fill="none" stroke="#3E1670" stroke-width="1.5" stroke-linejoin="round"/>
       <ellipse cx="24" cy="41" rx="21" ry="4.5" fill="${g('stone')}" ${s}/>
       ${glint('M18.5 17v14M9.5 26l-1 8', 2.4)}`,
      cls,
    ),
  );

export const goalsIcon = (cls = ''): string =>
  art('goals', cls, () =>
    svg(
      `<circle cx="22" cy="26" r="18" fill="${g('red')}" ${s}/>
       <circle cx="22" cy="26" r="12.5" fill="#FFF4DC" ${thin}/>
       <circle cx="22" cy="26" r="7" fill="${g('red')}" ${thin}/>
       <circle cx="22" cy="26" r="2.4" fill="#FFF4DC"/>
       <path d="M22 26L38 10" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
       <path d="M22 26L38 10" stroke="#FFC93C" stroke-width="2" stroke-linecap="round"/>
       <path d="M34 8l2-5 4 5 5 4-5 2-4 0-2-2z" fill="${g('gold')}" ${thin}/>
       ${glint('M9 20a14 14 0 0 1 7-7', 2.6, 0.8)}`,
      cls,
    ),
  );

export const chestIcon = (cls = ''): string =>
  art('chest', cls, () =>
    svg(
      `<path d="M5 22c0-9 6-13 12-13h14c6 0 12 4 12 13z" fill="${g('wood')}" ${s}/>
       <rect x="5" y="22" width="38" height="19" rx="3.5" fill="${g('wood')}" ${s}/>
       <path d="M12 11v30M36 11v30" stroke="${INK}" stroke-width="7"/>
       <path d="M12 11v30M36 11v30" stroke="#FFC93C" stroke-width="3.4"/>
       <path d="M5 22.5h38" stroke="${INK}" stroke-width="3"/>
       <rect x="18.5" y="18" width="11" height="12" rx="3" fill="${g('gold')}" ${s}/>
       <path d="M24 22.5v3.5" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
       ${glint('M17 12.5h10M8 19c.5-3 1.5-4 2.5-5', 2.2, 0.7)}`,
      cls,
    ),
  );

export const giftIcon = (cls = ''): string =>
  art('gift', cls, () =>
    svg(
      `<rect x="8" y="22" width="32" height="20" rx="3" fill="${g('violet')}" ${s}/>
       <rect x="5" y="15" width="38" height="9" rx="3" fill="${g('violet')}" ${s}/>
       <path d="M20.5 15h7v27h-7z" fill="${g('gold')}" ${thin}/>
       <path d="M24 15c-3-7-13-10-12-4 .5 3 6 4 12 4zM24 15c3-7 13-10 12-4-.5 3-6 4-12 4z" fill="${g('gold')}" ${s}/>
       ${glint('M9 19h7M12 27v8', 2.2, 0.75)}`,
      cls,
    ),
  );

export const calendarIcon = (cls = ''): string =>
  art('calendar', cls, () =>
    svg(
      `<rect x="6" y="10" width="36" height="32" rx="6" fill="${g('cream')}" ${s}/>
       <path d="M6 16c0-4 2-6 6-6h24c4 0 6 2 6 6v5H6z" fill="${g('red')}" ${s}/>
       <path d="M15 5v10M33 5v10" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
       <path d="M15 6v8M33 6v8" stroke="#B9C6DC" stroke-width="2" stroke-linecap="round"/>
       <path d="M24 23l2.6 5.2 5.800.8-4.200 4 1 5.800L24 36l-5.200 2.800 1-5.800-4.200-4 5.800-.8z" fill="${g('gold')}" ${thin}/>`,
      cls,
    ),
  );

export const boostIcon = (cls = ''): string =>
  art('boost', cls, () =>
    svg(
      `<circle cx="24" cy="24" r="20" fill="${g('blue')}" ${s}/>
       <path d="M27 6L12 27h10l-3 15 17-23H25z" fill="${g('gold')}" ${s}/>
       ${glint('M9 18a16 16 0 0 1 8-9', 3, 0.8)}`,
      cls,
    ),
  );

export const flameIcon = (cls = ''): string =>
  art('fever', cls, () =>
    svg(
      `<path d="M26 3c1 9 15 13 15 27a17 17 0 0 1-34 0c0-8 5-12 8-15 0 5 2 7 4 9-2-7 0-15 7-21z" fill="${g('ember')}" ${s}/>
       <path d="M25 20c2 6 9 8 9 16a10 10 0 0 1-20 0c0-4.500 2.500-7 4.300-8.600.3 2.6 1.6 4.100 3 4.700-.6-4.500.5-8.700 3.700-12.100z" fill="#FFC93C"/>
       <path d="M24 31c1.300 3 4.300 4 4.3 7.3a4.300 4.300 0 0 1-8.600 0c0-3.300 3-4.300 4.300-7.3z" fill="#FFF3B0"/>`,
      cls,
    ),
  );

const drawnStar = (cls: string, off: boolean): string =>
  svg(
    off
      ? `<path d="M24 4l6 12 13 2-9.500 9.300L36 41l-12-6.300L12 41l2.500-13.700L5 18l13-2z" fill="#B7A48A" stroke="#5C4A52" stroke-width="3" stroke-linejoin="round"/>`
      : `<path d="M24 4l6 12 13 2-9.500 9.300L36 41l-12-6.300L12 41l2.500-13.700L5 18l13-2z" fill="${g('gold')}" ${s}/>
         <path d="M24 34.700L36 41l-2.500-13.700L43 18l-19 6z" fill="#F59E0B" opacity="0.7"/>
         <path d="M24 4l6 12 13 2-9.500 9.300L36 41l-12-6.300L12 41l2.500-13.700L5 18l13-2z" fill="none" ${s}/>
         ${glint('M16 19l5-1 2.5-6', 2.6)}`,
    cls,
  );

export const starIcon = (cls = '', off = false): string =>
  art('star', off ? `is-off ${cls}` : cls, () => drawnStar(cls, off), off ? 'filter:grayscale(1) brightness(0.72);opacity:0.55' : '');

export const shardIcon = (cls = ''): string =>
  art('shard', cls, () =>
    svg(
      `<path d="M24 2l7 15 15 7-15 7-7 15-7-15-15-7 15-7z" fill="${g('violet')}" ${s}/>
       <path d="M24 12l4 8 8 4-8 4-4 8-4-8-8-4 8-4z" fill="${g('gold')}" ${thin}/>
       <circle cx="21" cy="21" r="2.4" fill="#fff"/>`,
      cls,
    ),
  );

export const crownIcon = (cls = ''): string =>
  art('crown', cls, () =>
    svg(
      `<path d="M5 13l10 9 9-15 9 15 10-9-4 25H9z" fill="${g('gold')}" ${s}/>
       <rect x="9" y="36" width="30" height="7" rx="2.500" fill="#E8930C" ${s}/>
       <circle cx="24" cy="29" r="4" fill="${g('red')}" ${thin}/>
       <circle cx="14.500" cy="31" r="2.400" fill="${g('blue')}" ${thin}/><circle cx="33.500" cy="31" r="2.400" fill="${g('gem')}" ${thin}/>
       ${glint('M10 20l1.500 9', 2.4)}`,
      cls,
    ),
  );

export const lockIcon = (cls = ''): string =>
  art('lock', cls, () =>
    svg(
      `<path d="M14 23v-7a10 10 0 0 1 20 0v7" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
       <path d="M14 23v-7a10 10 0 0 1 20 0v7" fill="none" stroke="#C9D4E8" stroke-width="4" stroke-linecap="round"/>
       <rect x="9" y="21" width="30" height="22" rx="6" fill="${g('gold')}" ${s}/>
       <circle cx="24" cy="30.500" r="3.400" fill="${INK}"/><path d="M24 32v5" stroke="${INK}" stroke-width="3.200" stroke-linecap="round"/>
       ${glint('M13 27v7', 2.6)}`,
      cls,
    ),
  );

export const gearIcon = (cls = ''): string =>
  art('settings', cls, () =>
    svg(
      `<path d="M20 4h8l1.200 5.200 4 1.700 4.600-2.800 5.600 5.600-2.800 4.600 1.700 4L47.500 23l-.001 8-5.200 1.200-1.700 4 2.800 4.600-5.600 5.600-4.600-2.800-4 1.700L28 50.500h-8l-1.200-5.200-4-1.700-4.600 2.800-5.600-5.600 2.800-4.600-1.700-4L.5 31v-8l5.200-1.200 1.700-4-2.800-4.600 5.600-5.600 4.600 2.800 4-1.700z" transform="translate(24 24) scale(0.86) translate(-24 -27)" fill="${g('cream')}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
       <circle cx="24" cy="24" r="7" fill="${g('wood')}" ${s}/>`,
      cls,
    ),
  );

export const closeIcon = (cls = ''): string =>
  svg(
    `<path d="M13 13l22 22M35 13L13 35" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
     <path d="M13 13l22 22M35 13L13 35" fill="none" stroke="#FFF4DC" stroke-width="5.500" stroke-linecap="round"/>`,
    cls,
  );

export const checkIcon = (cls = ''): string =>
  art('check', cls, () =>
    svg(
      `<path d="M8 26l11 11 21-24" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
       <path d="M8 26l11 11 21-24" fill="none" stroke="#8DF5B0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
      cls,
    ),
  );

export const toIcon = (cls = ''): string =>
  svg(`<path d="M8 24h29M25 11l13 13-13 13" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`, cls);

export const chevronIcon = (cls = ''): string =>
  svg(`<path d="M17 9l15 15-15 15" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`, cls);

export const infoIcon = (cls = ''): string =>
  svg(
    `<circle cx="24" cy="24" r="20" fill="${g('cream')}" ${s}/>
     <path d="M24 22v13" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><circle cx="24" cy="13.500" r="3.800" fill="${INK}"/>`,
    cls,
  );

export const soundOnIcon = (cls = ''): string =>
  svg(
    `<path d="M5 17h9l12-10v34L14 31H5z" fill="${g('cream')}" ${s}/>
     <path d="M32 17c3.500 4 3.500 10 0 14M37 11c7 7 7 19 0 26" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`,
    cls,
  );

export const soundOffIcon = (cls = ''): string =>
  svg(
    `<path d="M5 17h9l12-10v34L14 31H5z" fill="${g('cream')}" ${s}/>
     <path d="M32 18l12 12M44 18L32 30" fill="none" stroke="#FF7B66" stroke-width="5" stroke-linecap="round"/>`,
    cls,
  );

export const noteIcon = (cls = ''): string =>
  svg(
    `<path d="M18 34V11l22-5v23" fill="none" stroke="${INK}" stroke-width="3.400" stroke-linejoin="round"/>
     <path d="M18 11l22-5v7l-22 5z" fill="${g('violet')}" ${s}/>
     <ellipse cx="12.500" cy="35" rx="7.500" ry="6" fill="${g('violet')}" ${s}/><ellipse cx="34.500" cy="30" rx="7.500" ry="6" fill="${g('violet')}" ${s}/>`,
    cls,
  );

export const hapticIcon = (cls = ''): string =>
  svg(
    `<rect x="15" y="6" width="18" height="36" rx="5" fill="${g('steel')}" ${s}/>
     <rect x="18.500" y="12" width="11" height="22" rx="2" fill="#2A2350"/>
     <path d="M8 16v16M3 20v8M40 16v16M45 20v8" stroke="currentColor" stroke-width="3.600" stroke-linecap="round"/>`,
    cls,
  );

export const replayIcon = (cls = ''): string =>
  svg(
    `<path d="M10 24a14 14 0 1 0 5-11" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
     <path d="M10 24a14 14 0 1 0 5-11" fill="none" stroke="#8DF5B0" stroke-width="5" stroke-linecap="round"/>
     <path d="M8 4l2 16 15-4z" fill="#8DF5B0" ${s}/>`,
    cls,
  );

export const trophyIcon = (cls = ''): string =>
  art('trophy', cls, () =>
    svg(
      `<path d="M13 10H5c0 8 4 13 11 13M35 10h8c0 8-4 13-11 13" fill="none" stroke="${INK}" stroke-width="6"/>
       <path d="M13 10H5c0 8 4 13 11 13M35 10h8c0 8-4 13-11 13" fill="none" stroke="#FFC93C" stroke-width="2.400"/>
       <path d="M13 6h22v13c0 8-5 13-11 13s-11-5-11-13z" fill="${g('gold')}" ${s}/>
       <path d="M21 31h6v6h-6z" fill="#E8930C" ${thin}/>
       <rect x="13" y="36" width="22" height="7" rx="2.500" fill="${g('wood')}" ${s}/>
       ${glint('M18 11v9', 3)}`,
      cls,
    ),
  );

export const workshopIcon = (cls = ''): string =>
  art('workshop', cls, () =>
    svg(
      `<path d="M8 21h32v21H8z" fill="${g('cream')}" ${s}/>
       <path d="M3 22L24 5l21 17z" fill="${g('red')}" ${s}/>
       <path d="M19 42V30a5 5 0 0 1 10 0v12z" fill="${g('wood')}" ${s}/>
       <rect x="11" y="26" width="6" height="7" rx="1" fill="#7FE9FF" ${thin}/><rect x="31" y="26" width="6" height="7" rx="1" fill="#7FE9FF" ${thin}/>
       ${glint('M11 18l8-7', 2.6, 0.7)}`,
      cls,
    ),
  );

export const moonIcon = (cls = ''): string =>
  art('moon', cls, () =>
    svg(
      `<path d="M30 5a19 19 0 1 0 13 31A17 17 0 0 1 30 5z" fill="${g('gold')}" ${s}/>
       <path d="M36 8l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#fff" ${thin}/>`,
      cls,
    ),
  );

export const xpIcon = (cls = ''): string => art('xp', cls, () => starIcon(cls));
/** Perfect-hit streak. */
export const streakIcon = (cls = ''): string => art('streak', cls, () => flameIcon(cls));
/** A hammer splitting a geode, for the CRACK action. */
export const crackIcon = (cls = ''): string => art('crack', cls, () => hammerIcon(cls));
