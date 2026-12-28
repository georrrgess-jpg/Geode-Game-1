/** The picture of a buddy's egg: in the nest, on the level road and as a prize. */
import type { BuddyRarity } from '../buddy/roster';

/** Shell and shade by rarity. */
export const SHELL: Record<BuddyRarity, readonly [light: string, mid: string, dark: string]> = {
  COMMON: ['#fff8e4', '#eccf9c', '#a9814c'],
  RARE: ['#d3f1ff', '#58b4ee', '#1d5fa8'],
  EPIC: ['#f3d8ff', '#b765ec', '#5f2497'],
  LEGENDARY: ['#fff3bd', '#ffb52e', '#a8560a'],
  CELESTIAL: ['#ffe3f3', '#ff8ccb', '#6a4ac4'],
};
const CRACKS = ['M50 14l-5 9 9 6-6 8', 'M30 34l9 3-3 8 9 4', 'M70 38l-9 2 5 8-9 6'];

/** Two pictures on one page must not share a gradient: the first may stand in something hidden. */
let made = 0;

/** The egg in its nest, in a square. Its cracks are groups the style sheet shows one by one. */
export function eggPicture(rarity: BuddyRarity, cls = ''): string {
  const [light, mid, dark] = SHELL[rarity];
  const id = `ne-g${++made}`;
  return `<svg${cls && ` class="${cls}"`} viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="${id}" cx=".36" cy=".28" r=".8">
    <stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${light}"/><stop offset=".64" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs>
    <path d="M9 64c4-10 78-10 82 0l-7 18c-14 12-54 12-68 0z" fill="#5c2f17" stroke="#2a130c" stroke-width="4" stroke-linejoin="round"/>
    <g class="ne-egg"><path d="M50 9c17 0 28 23 28 39 0 17-12 28-28 28S22 65 22 48C22 32 33 9 50 9z" fill="url(#${id})" stroke="#2a130c" stroke-width="4"/>
    <g fill="${dark}" opacity=".45"><circle cx="38" cy="56" r="4.500"/><circle cx="63" cy="30" r="3.500"/><circle cx="60" cy="60" r="3"/></g>
    ${cls ? '' : `<g class="ne-cracks" fill="none" stroke="#2a130c" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">${CRACKS.map((d) => `<path d="${d}"/>`).join('')}</g>`}</g>
    <path d="M10 66c10 8 70 8 80 0l-6 18c-14 12-54 12-68 0z" fill="#c98a3c" stroke="#2a130c" stroke-width="4" stroke-linejoin="round"/>
    <g fill="none" stroke-linecap="round" stroke-width="3.500"><path stroke="#ffd98a" d="M20 74l22 5M52 78l24-6"/><path stroke="#7a4714" d="M22 84l26 4M56 88l20-7M34 71l12 13"/></g></svg>`;
}
