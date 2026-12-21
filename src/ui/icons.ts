/** Hand-drawn SVG icons: ink outlines, cel shading, one light from the upper left. */
import { INK } from '../shared/theme';

const svg = (body: string, cls = '', box = '0 0 32 32'): string =>
  `<svg class="ico ${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;

const s = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"`;

export const coinIcon = (cls = ''): string =>
  svg(
    `<circle cx="16" cy="16" r="13" fill="#FFC93C" ${s}/>
     <circle cx="16" cy="16" r="8.6" fill="#FFB020" stroke="#C9750A" stroke-width="1.6"/>
     <path d="M16 10.2l4.6 5.8-4.6 5.8-4.6-5.8z" fill="#FFE58A" stroke="#C9750A" stroke-width="1.4" stroke-linejoin="round"/>
     <path d="M7 12.5a10 10 0 0 1 6-6" fill="none" stroke="#FFF7D6" stroke-width="2.4" stroke-linecap="round"/>`,
    cls,
  );

export const gemIcon = (cls = ''): string =>
  svg(
    `<path d="M9 5h14l6 8-13 15L3 13z" fill="#2FE6C8" ${s}/>
     <path d="M3 13h26L16 28z" fill="#12B39F"/>
     <path d="M11 13l5 15 5-15z" fill="#22D0BA"/>
     <path d="M9 5l2 8 5-8 5 8 2-8M3 13h26" fill="none" stroke="#0A6F66" stroke-width="1.2" stroke-linejoin="round"/>
     <path d="M9 5h14l6 8-13 15L3 13z" fill="none" ${s}/>
     <path d="M8 11l3-4" stroke="#E9FFFB" stroke-width="2.2" stroke-linecap="round"/>`,
    cls,
  );

export const hammerIcon = (cls = ''): string =>
  svg(
    `<g transform="rotate(40 16 16)">
       <rect x="13.4" y="10" width="5.4" height="20" rx="2.4" fill="#B9773D" ${s}/>
       <path d="M14.8 16v11" stroke="#E2AE6C" stroke-width="1.6" stroke-linecap="round"/>
       <rect x="5" y="3" width="22" height="10.6" rx="3" fill="#C9D2E0" ${s}/>
       <path d="M6.5 9.6h19v2.4h-19z" fill="#8792A8"/>
       <path d="M7.6 5.6h9" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
       <path d="M22 3.6v9.6" stroke="#8792A8" stroke-width="1.6"/>
     </g>`,
    cls,
  );

export const geodeIcon = (cls = ''): string =>
  svg(
    `<path d="M4 20l1.6-9L12 5l9-.6 6.4 6.2L29 20l-6 7.4-13 .4z" fill="#A99C93" ${s}/>
     <path d="M4 20l6 7.8 13-.4 6-7.4-8 3z" fill="#7C706A"/>
     <path d="M8.6 18.6l1.6-6.4 5-3.8 7 .4 3 5.4-1.6 6.6-7 3.2z" fill="#5B21B6" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
     <path d="M11.6 19l2.2-8 3 8.6zM16 21l3.4-10 2.6 9z" fill="#C86BFF"/>
     <path d="M13 17l.9-4.6M18.6 18l1-4.4" stroke="#F3D9FF" stroke-width="1.4" stroke-linecap="round"/>`,
    cls,
  );

export const cloverIcon = (cls = ''): string =>
  svg(
    `<path d="M16 17c2 5 2 8 6 11" fill="none" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/>
     <path d="M16 17c2 5 2 8 6 11" fill="none" stroke="#2F9E57" stroke-width="2" stroke-linecap="round"/>
     <g fill="#5FD97E" ${s}>
       <path d="M15.4 14.6C6 14 3.6 9.4 6.4 7c.5-3.6 5.6-4.4 9 7.6z"/>
       <path d="M16.6 14.6C16 5.200000 20.600 2.800 23 5.6c3.600.5 4.400 5.600-6.4 9z"/>
       <path d="M16.6 15.8c9.400.6 11.800 5.200 9 7.600-.500 3.600-5.600 4.400-9-7.600z"/>
       <path d="M15.400 15.8c.600 9.400-4.600 11.800-7 9-3.600-.500-4.400-5.600 7-9z"/>
     </g>
     <path d="M7.6 8.8c1-1.6 2.4-2 3.6-1.4M19 6.6c1.2-1 2.6-.8 3.4.2" fill="none" stroke="#D8FFE2" stroke-width="1.6" stroke-linecap="round"/>`,
    cls,
  );

export const chiselIcon = (cls = ''): string =>
  svg(
    `<g transform="rotate(42 16 16)">
       <rect x="12.2" y="2" width="7.6" height="11.5" rx="3" fill="#C9813F" ${s}/>
       <path d="M14.4 4.5v6" stroke="#F0BC7C" stroke-width="1.6" stroke-linecap="round"/>
       <rect x="11" y="12.5" width="10" height="4" rx="1.4" fill="#F2C14E" ${s}/>
       <path d="M13.4 16.5h5.2v9l1.6 4.5h-8.4l1.6-4.5z" fill="#D5DEEA" ${s}/>
       <path d="M15 18v9" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>
     </g>
     <g transform="translate(8.4 23.4)">
       <path d="M-1.6-6.4h3.2l.5 2 1.8.8 1.8-1.1 2.2 2.2-1.1 1.8.8 1.8 2 .5v3.2l-2 .5-.8 1.8 1.1 1.8-2.2 2.2-1.8-1.1-1.8.8-.5 2h-3.2l-.5-2-1.8-.8-1.8 1.1-2.2-2.2 1.1-1.8-.8-1.8-2-.5v-3.2l2-.5.8-1.8-1.1-1.8 2.2-2.2 1.8 1.1 1.8-.8z" transform="scale(.72)" fill="#F2C14E" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
       <circle r="1.7" fill="#7A4A12"/>
     </g>`,
    cls,
  );

export const shelfIcon = (cls = ''): string =>
  svg(
    `<rect x="3.5" y="3.5" width="25" height="25" rx="3.5" fill="#8B5A2B" ${s}/>
     <rect x="6.5" y="6.5" width="19" height="19" rx="1.5" fill="#3A1F45"/>
     <path d="M9 15l2-6 2.6 2.4L13 15z" fill="#4FB6FF" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
     <path d="M17.6 15l3-7 3 7z" fill="#FFB020" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
     <path d="M9.4 24l-.6-4 3-2 2.4 3.4-.8 2.6z" fill="#FF6B9D" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
     <path d="M18 24v-4.6l2.6-2 2.6 2V24z" fill="#2FE6C8" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
     <path d="M5 16h22" stroke="#E2AE6C" stroke-width="2.4"/>`,
    cls,
  );

export const shopIcon = (cls = ''): string =>
  svg(
    `<path d="M6 13h20v15H6z" fill="#F6E3BC" ${s}/>
     <path d="M12.5 28v-9h7v9" fill="#8B5A2B" ${s}/>
     <path d="M3.5 11.5L7 4h18l3.5 7.5c0 2.6-1.8 4-4.1 4s-4.2-1.4-4.2-4c0 2.6-1.9 4-4.200 4s-4.200-1.400-4.200-4c0 2.600-1.900 4-4.200 4s-4.100-1.400-4.100-4z" fill="#FF6B4A" ${s}/>
     <path d="M11.800 11.500L13 4h6l1.200 7.500c0 2.600-1.900 4-4.200 4s-4.200-1.400-4.200-4z" fill="#FFF4DC" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`,
    cls,
  );

export const starIcon = (cls = '', fill = '#FFD23F', shade = '#F59E0B'): string =>
  svg(
    `<path d="M16 3l3.900 8 8.800 1.200-6.400 6.200 1.600 8.800L16 23l-7.900 4.200 1.600-8.800-6.400-6.200L12.100 11z" fill="${fill}" ${s}/>
     <path d="M16 23l7.900 4.200-1.600-8.800 6.400-6.200L16 17z" fill="${shade}"/>
     <path d="M16 3l3.900 8 8.800 1.200-6.400 6.200 1.600 8.800L16 23l-7.900 4.200 1.600-8.800-6.400-6.200L12.100 11z" fill="none" ${s}/>
     <path d="M11 13.6l3-.5 1.6-3.400" fill="none" stroke="#FFF9D9" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    cls,
  );

export const lockIcon = (cls = ''): string =>
  svg(
    `<path d="M10 15v-4a6 6 0 0 1 12 0v4" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
     <path d="M10 15v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#D5DEEA" stroke-width="2.400" stroke-linecap="round"/>
     <rect x="6.500" y="14" width="19" height="14" rx="4" fill="#F2C14E" ${s}/>
     <path d="M8 23h16v2.200c0 .9-.9 1.400-1.800 1.400H9.800c-.9 0-1.800-.5-1.800-1.400z" fill="#C98A1C"/>
     <circle cx="16" cy="20" r="2.300" fill="${INK}"/><path d="M16 21v3" stroke="${INK}" stroke-width="2.200" stroke-linecap="round"/>`,
    cls,
  );

const speakerBody = `<path d="M4 12h5.500L17 5.500v21L9.500 20H4z" fill="#FFF4DC" ${s}/>`;

export const soundOnIcon = (cls = ''): string =>
  svg(
    `${speakerBody}<path d="M21 11.500c2.400 2.600 2.400 6.400 0 9M24.500 8c4.400 4.600 4.400 11.400 0 16" fill="none" stroke="#FFF4DC" stroke-width="2.600" stroke-linecap="round"/>`,
    cls,
  );

export const soundOffIcon = (cls = ''): string =>
  svg(
    `${speakerBody}<path d="M21 12l8 8M29 12l-8 8" fill="none" stroke="#FF8A70" stroke-width="3.200" stroke-linecap="round"/>`,
    cls,
  );

export const gearIcon = (cls = ''): string =>
  svg(
    `<path d="M13.600 3h4.800l.7 3.400 2.500 1.100 2.900-1.900 3.400 3.400-1.900 2.900 1 2.500 3.500.7v4.800l-3.500.7-1 2.500 1.900 2.900-3.400 3.400-2.900-1.900-2.500 1-.7 3.500h-4.800l-.7-3.500-2.5-1-2.900 1.900-3.400-3.400 1.900-2.9-1-2.500-3.500-.7v-4.800L5 14.400l1-2.500L4.100 9l3.400-3.400 2.900 1.9 2.500-1.100z" transform="translate(16 16) scale(.93) translate(-16 -17)" fill="#FFF4DC" ${s}/>
     <circle cx="16" cy="15.200" r="4.600" fill="#8B5A2B" stroke="${INK}" stroke-width="2"/>`,
    cls,
  );

export const closeIcon = (cls = ''): string =>
  svg(`<path d="M9 9l14 14M23 9L9 23" fill="none" stroke="#FFF4DC" stroke-width="5" stroke-linecap="round"/>`, cls);

export const checkIcon = (cls = ''): string =>
  svg(
    `<path d="M6 17l7 7 13-15" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
     <path d="M6 17l7 7 13-15" fill="none" stroke="#8DF0B4" stroke-width="3.800" stroke-linecap="round" stroke-linejoin="round"/>`,
    cls,
  );

export const upIcon = (cls = ''): string =>
  svg(`<path d="M16 3.500L28 17h-7v11H11V17H4z" fill="#7CF29C" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`, cls);

export const toIcon = (cls = ''): string =>
  svg(`<path d="M7 16h15M16 8l8 8-8 8" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`, cls);

export const chevronIcon = (cls = ''): string =>
  svg(`<path d="M7 12l9 9 9-9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`, cls);

export const flameIcon = (cls = ''): string =>
  svg(
    `<path class="flame-out" d="M17 2c1 6 10 9 10 18a11 11 0 0 1-22 0c0-5 3-8 5-10 0 3 1 5 3 6-1-5 0-10 4-14z" fill="#FF7A2F" ${s}/>
     <path class="flame-mid" d="M16.500 13c1 4 6 5 6 10.500a6.500 6.500 0 0 1-13 0c0-3 1.600-4.600 2.800-5.600.2 1.700 1 2.700 2 3.100-.4-3 .3-5.800 2.200-8z" fill="#FFC93C"/>
     <path d="M16 21c.8 2 2.800 2.600 2.800 4.800a2.800 2.800 0 0 1-5.600 0c0-2.200 2-2.800 2.800-4.800z" fill="#FFF3B0"/>`,
    cls,
  );

export const noteIcon = (cls = ''): string =>
  svg(
    `<path d="M12 23V7l15-3v16" fill="none" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>
     <path d="M12 7l15-3v5L12 12z" fill="#C86BFF" ${s}/>
     <ellipse cx="8.500" cy="24" rx="5" ry="4" fill="#C86BFF" ${s}/><ellipse cx="23.500" cy="21" rx="5" ry="4" fill="#C86BFF" ${s}/>`,
    cls,
  );

export const targetIcon = (cls = ''): string =>
  svg(
    `<rect x="2.500" y="11" width="27" height="10" rx="5" fill="#FF8A70" ${s}/>
     <rect x="8" y="11" width="16" height="10" fill="#FFD23F"/><rect x="12.500" y="11" width="7" height="10" fill="#3FDD8A"/>
     <rect x="2.500" y="11" width="27" height="10" rx="5" fill="none" ${s}/>
     <path d="M16 4v24" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
    cls,
  );
