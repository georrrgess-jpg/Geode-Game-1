/** Colour sets for the six workshop eras: the light and the accents laid over the rendered rooms. */

export interface EraPalette {
  /** Wall base, darker shade, lighter shade (seen only while its picture loads). */
  wall: [string, string, string];
  /** Bench top dark, base and light, for its edges. */
  bench: [string, string, string];
  /** Bench front dark, base and light. */
  front: [string, string, string];
  /** Lamp glow, sunbeam and mote colours as "r,g,b". */
  glow: string;
  ray: string;
  mote: string;
  /** Strength of the sunbeams and of the lamp halo, 0..1. */
  rayAlpha: number;
  glowAlpha: number;
  /** Edge darkening "r,g,b" and strength. */
  shade: string;
  shadeAlpha: number;
  /** Coloured light from the left and right that keeps the room saturated. */
  tint: [string, string];
  /** Jewel colours for string lights and inlays. */
  jewels: [string, string, string];
}

export const ERA_PALETTES: EraPalette[] = [
  { // Splintered Crate: honey crate wood and teal paint in one warm bulb.
    wall: ['#b46a22', '#4a2410', '#e8a450'],
    bench: ['#7a3a0c', '#d08a34', '#ffc974'],
    front: ['#3a1806', '#7c3c14', '#b8682a'],
    glow: '255,176,72', ray: '255,186,104', mote: '255,214,150',
    rayAlpha: 0.6, glowAlpha: 0.85,
    shade: '40,18,4', shadeAlpha: 0.5,
    tint: ['#14b8a6', '#ff9a1f'], jewels: ['#ffb02e', '#ff5c7a', '#3fe0d0'],
  },
  { // Oak Workbench: honey oak against sunny turquoise plaster.
    wall: ['#1e9c9c', '#0c6074', '#5accb4'],
    bench: ['#8a3c08', '#e09030', '#ffd488'],
    front: ['#561a06', '#a8481a', '#ee8a34'],
    glow: '255,212,120', ray: '255,230,150', mote: '255,242,195',
    rayAlpha: 0.9, glowAlpha: 0.6,
    shade: '42,18,4', shadeAlpha: 0.42,
    tint: ['#00c8ff', '#ffb000'], jewels: ['#ff4f6d', '#ffd23f', '#38e8ff'],
  },
  { // Brass Pegboard: emerald boards, mahogany, bright brass.
    wall: ['#128258', '#043a36', '#20c07c'],
    bench: ['#541206', '#ac4c18', '#fa9648'],
    front: ['#300806', '#6e2410', '#b84c22'],
    glow: '255,196,80', ray: '255,218,130', mote: '255,226,150',
    rayAlpha: 0.7, glowAlpha: 0.85,
    shade: '2,24,18', shadeAlpha: 0.48,
    tint: ['#00e6a0', '#ffa818'], jewels: ['#3cf0a0', '#ffd23f', '#ff6a5c'],
  },
  { // Velvet Jeweler Mat: peacock damask, red mahogany, gold.
    wall: ['#0a6a66', '#043438', '#1e9c8c'],
    bench: ['#42100a', '#8c2c18', '#d06038'],
    front: ['#2a0604', '#5e1408', '#94301c'],
    glow: '255,190,110', ray: '255,214,160', mote: '255,222,160',
    rayAlpha: 0.62, glowAlpha: 0.75,
    shade: '2,22,24', shadeAlpha: 0.5,
    tint: ['#ff6a4c', '#19d0c0'], jewels: ['#ff5a4c', '#ffd23f', '#4fe0d0'],
  },
  { // Sunlit Conservatory: sky, white iron, marble, leaf green.
    wall: ['#8fe0e6', '#3fa6c4', '#eafce8'],
    bench: ['#b89060', '#f0e2c4', '#fffcf2'],
    front: ['#064630', '#1a8058', '#46cc8e'],
    glow: '255,224,135', ray: '255,244,180', mote: '255,250,212',
    rayAlpha: 0.95, glowAlpha: 0.5,
    shade: '10,52,66', shadeAlpha: 0.32,
    tint: ['#ff7ab8', '#ffd23f'], jewels: ['#ff6fa8', '#ffd23f', '#4fc8ff'],
  },
  { // Crystal Grand Hall: deep teal marble, gilding, warm lamplight.
    wall: ['#07525a', '#02262c', '#14887e'],
    bench: ['#042c30', '#0e5a58', '#54b4a0'],
    front: ['#021a1e', '#063a3e', '#10605c'],
    glow: '255,214,150', ray: '206,244,226', mote: '236,255,240',
    rayAlpha: 0.75, glowAlpha: 0.8,
    shade: '0,20,24', shadeAlpha: 0.5,
    tint: ['#ffb02e', '#14d8c8'], jewels: ['#ff7a5c', '#4ff0e0', '#ffd650'],
  },
];
