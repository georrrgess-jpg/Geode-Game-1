/**
 * The GEODE CRACK icon set: pre-rendered 3D sprites (art/icons.py), wrapped in an <svg class="ico">
 * so they are sized by CSS like any vector icon. Only the two inline arrows are drawn here, because
 * they take the colour of the text around them.
 */
import { preloadSprites, spriteUrl } from '../render/sprites';
import type { RockTrait, SkillId } from '../shared/types';

void preloadSprites('icon/', 'rank/');

const svg = (body: string, cls = '', box = '0 0 48 48', style = ''): string =>
  `<svg class="ico ${cls}" viewBox="${box}"${style ? ` style="${style}"` : ''} aria-hidden="true" focusable="false">${body}</svg>`;

/** Drawn stand-ins, in case a picture is missing: ink below, brass and gem on top. */
const DRAWN: Record<string, string> = {
  key:
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M33 9a6 6 0 1 1 0 12a6 6 0 0 1 0-12zM28 20L10 38M15 33l5 5M20 28l5 5" stroke="#2A130C" stroke-width="8"/>' +
    '<path d="M33 9a6 6 0 1 1 0 12a6 6 0 0 1 0-12zM28 20L10 38M15 33l5 5M20 28l5 5" stroke="#FFC53F" stroke-width="4.5"/></g><circle cx="33" cy="15" r="3" fill="#D21E58"/>',
  aim:
    '<circle cx="24" cy="24" r="19" fill="#FFC53F" stroke="#2A130C" stroke-width="2.5"/><circle cx="24" cy="24" r="14" fill="#E5324A"/>' +
    '<circle cx="24" cy="24" r="9" fill="#FFF0D2"/><circle cx="24" cy="24" r="4.5" fill="#E5324A"/>',
  shield:
    '<path d="M24 4l9 4 9 1v14c0 9-7 16-18 21C13 39 6 32 6 23V9l9-1z" fill="#FFC53F" stroke="#2A130C" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<path d="M24 10l12 4v9c0 6-5 11-12 15z" fill="#0A5F5E"/><path d="M24 10l-12 4v9c0 6 5 11 12 15z" fill="#2CC4B0"/>' +
    '<path d="M24 16l2.400 4.800 5.300.8-3.900 3.700.9 5.200-4.700-2.500-4.700 2.500.9-5.200-3.900-3.700 5.300-.8z" fill="#FFC53F"/>',
  geode:
    '<circle cx="24" cy="24" r="20" fill="#AC967C" stroke="#2A130C" stroke-width="2.5"/><circle cx="24" cy="24" r="14.5" fill="#F0A24A"/>' +
    '<circle cx="24" cy="24" r="12" fill="#0A3C6A"/><path d="M24 13l5 9 7 2-7 3-5 9-5-9-7-3 7-2z" fill="#70EAFF"/>',
  crack:
    '<g stroke="#2A130C" stroke-width="2.5" stroke-linejoin="round"><path d="M20 20C9 20 4 28 6 36c1 5 10 7 15 5l-3-8 4-5z" fill="#8E7B68"/>' +
    '<path d="M28 20c11 0 16 8 14 16-1 5-10 7-15 5l3-8-4-5z" fill="#8E7B68"/><path d="M24 4l4 8 8-3-4 9H16l-4-9 8 3z" fill="#FFC53F"/></g><path d="M22 28l4 0 1 5-3 8-3-8z" fill="#70EAFF"/>',
  shard:
    '<path d="M24 2l5 17 15 5-15 5-5 17-5-17-15-5 15-5z" fill="#08A6EE" stroke="#2A130C" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<path d="M24 2v44l-5-17-15-5 15-5z" fill="#9FF0FF"/><path d="M24 17l3 4 4 3-4 3-3 4-3-4-4-3 4-3z" fill="#FFC53F"/>',
  workshop:
    '<g stroke="#2A130C" stroke-width="2.5" stroke-linejoin="round"><path d="M9 22h30v20H9z" fill="#B56A32"/><path d="M24 5l21 18H3z" fill="#12958A"/>' +
    '<path d="M19 42V31a5 5 0 0 1 10 0v11z" fill="#B82A3C"/></g>',
  'mastery-star':
    '<circle cx="24" cy="24" r="19" fill="#0E8E84" stroke="#2A130C" stroke-width="8"/><circle cx="24" cy="24" r="19" fill="none" stroke="#FFC53F" stroke-width="5"/>' +
    '<path d="M24 11l4 8.5 9.300 1.200-6.900 6.300 1.800 9.200-8.200-4.600-8.200 4.600 1.800-9.200-6.900-6.300 9.300-1.200z" fill="#FFC53F" stroke="#2A130C" stroke-width="1.5"/>',
  pin:
    '<path d="M24 45C14 32 9 26 9 18a15 15 0 0 1 30 0c0 8-5 14-15 27z" fill="#E5324A" stroke="#2A130C" stroke-width="2.5"/><circle cx="24" cy="18" r="6" fill="#70EAFF" stroke="#FFC53F" stroke-width="3"/>',
  stamp:
    '<g stroke="#2A130C" stroke-width="2.5" stroke-linejoin="round"><path d="M10 36h28v5H10z" fill="#E5324A"/><path d="M9 28h30v8H9z" fill="#FFC53F"/>' +
    '<path d="M20 28c1-5-1-6-3-9c-3-5 1-12 7-12s10 7 7 12c-2 3-4 4-3 9z" fill="#9C5A2A"/></g>',
};

const FRAMES = ['#D0703A', '#C6D5E8', '#FFC53F'];
FRAMES.forEach((metal, i) => {
  DRAWN[`cstar-${i + 1}`] =
    `<path d="M16 4h16l10 10v20L32 44H16L6 34V14z" fill="${metal}" stroke="#2A130C" stroke-width="2.5" stroke-linejoin="round"/>` +
    '<path d="M18 10h12l7 7v14l-7 7H18l-7-7V17z" fill="#2A1710"/><path d="M24 13l5 8-3 14h-4l-3-14z" fill="#70EAFF"/>';
});

/** The rendered sprite icon/<name>, or <group>/<name>. `pad` adds air around it, in 48ths of the icon. */
const art = (name: string, cls: string, pad = 0, style = ''): string => {
  const url = spriteUrl(name.includes('/') ? name : `icon/${name}`);
  return svg(
    url || !DRAWN[name] ? `<image href="${url ?? ''}" width="48" height="48"/>` : DRAWN[name],
    `ico-art ${cls}`,
    `${-pad} ${-pad} ${48 + pad * 2} ${48 + pad * 2}`,
    style,
  );
};

/** Add the arrows' shared shading to the document (once per HUD root). */
export function installIconDefs(root: HTMLElement): void {
  const holder = document.createElement('div');
  holder.className = 'icon-defs';
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML =
    '<svg width="0" height="0" focusable="false"><defs><linearGradient id="gc-shine" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#fff" stop-opacity="0.65"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.05"/>' +
    '<stop offset="1" stop-color="#2A130C" stop-opacity="0.32"/></linearGradient></defs></svg>';
  root.appendChild(holder);
}

const shaded = (d: string, cls: string): string =>
  svg(`<path d="${d}" fill="currentColor"/><path d="${d}" fill="url(#gc-shine)"/>`, cls);

// ---------- currency and upgrades ----------
export const coinIcon = (cls = ''): string => art('coin', cls);
export const gemIcon = (cls = ''): string => art('gem', cls);
export const keyIcon = (cls = ''): string => art('key', cls);
/** One stamp on the pass card. */
export const stampIcon = (cls = ''): string => art('stamp', cls);
export const xpIcon = (cls = ''): string => art('xp', cls);
export const shardIcon = (cls = ''): string => art('shard', cls);
export const hammerIcon = (cls = ''): string => art('power', cls);
export const cloverIcon = (cls = ''): string => art('fortune', cls);
export const buddyIcon = (cls = ''): string => art('buddy', cls);
/** A Deep Dig lantern: the ticket for one run. */
export const lanternIcon = (cls = ''): string => art('lantern', cls);

// ---------- places and screens ----------
export const mapIcon = (cls = ''): string => art('map', cls);
export const hammersIcon = (cls = ''): string => art('hammers', cls);
export const crystalsIcon = (cls = ''): string => art('crystals', cls);
export const goalsIcon = (cls = ''): string => art('goals', cls);
/** Hitting the middle: how to aim. */
export const aimIcon = (cls = ''): string => art('aim', cls);
/** The Skills button in the bottom bar. */
export const skillsIcon = (cls = ''): string => art('skills', cls);
export const gearIcon = (cls = ''): string => art('settings', cls);
export const workshopIcon = (cls = ''): string => art('workshop', cls);

// ---------- rewards and states ----------
export const geodeIcon = (cls = ''): string => art('geode', cls);
/** A hammer splitting a geode, for the CRACK action. */
export const crackIcon = (cls = ''): string => art('crack', cls);
export const chestIcon = (cls = ''): string => art('chest', cls);
export const giftIcon = (cls = ''): string => art('gift', cls);
export const boostIcon = (cls = ''): string => art('boost', cls);
export const flameIcon = (cls = ''): string => art('fever', cls);
/** Perfect-hit streak. */
export const streakIcon = (cls = ''): string => art('streak', cls);
export const trophyIcon = (cls = ''): string => art('trophy', cls);
/** The Guard hammer's spare shield. */
export const shieldIcon = (cls = ''): string => art('shield', cls);
export const lockIcon = (cls = ''): string => art('lock', cls);
export const checkIcon = (cls = ''): string => art('check', cls, 1);
export const starIcon = (cls = '', off = false): string =>
  art('star', off ? `is-off ${cls}` : cls, 0, off ? 'filter:grayscale(1) brightness(0.72);opacity:0.55' : '');
/** A star earned past the level cap: a notched brass plate. */
export const masteryStarIcon = (cls = ''): string => art('mastery-star', cls);
/** How often a crystal was found: a bronze, a silver, a gold frame round it. */
export const crystalStarIcon = (tier: number, cls = ''): string =>
  art(`cstar-${Math.max(1, Math.min(3, Math.round(tier)))}`, cls);

// ---------- skills and special rocks ----------
export const skillIcon = (id: SkillId, cls = ''): string => art(`skill-${id}`, cls);
export const traitIcon = (trait: RockTrait, cls = ''): string => art(`trait-${trait}`, cls);

// ---------- controls ----------
export const closeIcon = (cls = ''): string => art('close', cls, 5);
/** The quiet cross of a page header, in the colour of the text around it. */
export const crossIcon = (cls = ''): string =>
  svg('<path d="M12 12l24 24M36 12L12 36" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>', cls);
export const helpIcon = (cls = ''): string => art('help', cls);
export const infoIcon = (cls = ''): string => art('info', cls);
export const playIcon = (cls = ''): string => art('play', cls, 2);
export const soundOnIcon = (cls = ''): string => art('sound-on', cls);
export const soundOffIcon = (cls = ''): string => art('sound-off', cls);
export const noteIcon = (cls = ''): string => art('note', cls);
export const noteOffIcon = (cls = ''): string => art('note-off', cls);
export const hapticIcon = (cls = ''): string => art('haptic', cls);
export const replayIcon = (cls = ''): string => art('replay', cls);
/** "You are here" on the map. */
export const pinIcon = (cls = ''): string => art('pin', cls);

/** "Becomes": a chunky arrow in the current text colour. */
export const toIcon = (cls = ''): string =>
  shaded('M6 17.5H23V10c0-3 3.3-4.400 5.600-2.400L44.500 21.400c1.600 1.400 1.600 3.800 0 5.200L28.600 40.400C26.300 42.400 23 41 23 38v-7.500H6c-3.500 0-5-2.500-5-6.500s1.500-6.500 5-6.5z', cls);

export const chevronIcon = (cls = ''): string =>
  shaded('M13 6c2-2 5-2 7 0l15.500 14.500c2 2 2 5 0 7L20 42c-2 2-5 2-7 0l-2-2c-2-2-2-5 0-7l9.500-9-9.500-9c-2-2-2-5 0-7z', cls);
