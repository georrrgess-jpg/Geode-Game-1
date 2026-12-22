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
  { // Splintered Crate: cherry crate wood under a plum dusk, one warm bulb.
    wall: ['#9a3f3c', '#4a1c48', '#d0704a'],
    bench: ['#7a2c16', '#c97c34', '#ffc872'],
    front: ['#3c0e1c', '#7c2c28', '#c4603a'],
    glow: '255,166,70', ray: '255,150,110', mote: '255,208,150',
    rayAlpha: 0.6, glowAlpha: 0.85,
    shade: '40,4,52', shadeAlpha: 0.56,
    tint: ['#ff2f8e', '#ff9a1f'], jewels: ['#ffb02e', '#ff5c7a', '#3fe0d0'],
  },
  { // Oak Workbench: honey oak against sunny turquoise plaster.
    wall: ['#22a6a4', '#0f5f7c', '#72dcc4'],
    bench: ['#8a3c08', '#e09030', '#ffd488'],
    front: ['#561a06', '#a8481a', '#ee8a34'],
    glow: '255,212,120', ray: '255,230,150', mote: '255,242,195',
    rayAlpha: 0.9, glowAlpha: 0.6,
    shade: '44,10,46', shadeAlpha: 0.42,
    tint: ['#00c8ff', '#ffb000'], jewels: ['#ff4f6d', '#ffd23f', '#38e8ff'],
  },
  { // Brass Pegboard: emerald boards, mahogany, bright brass.
    wall: ['#128258', '#043a36', '#20c07c'],
    bench: ['#541206', '#ac4c18', '#fa9648'],
    front: ['#300806', '#6e2410', '#b84c22'],
    glow: '255,196,80', ray: '255,218,130', mote: '255,226,150',
    rayAlpha: 0.7, glowAlpha: 0.85,
    shade: '4,14,40', shadeAlpha: 0.48,
    tint: ['#00e6a0', '#ffa818'], jewels: ['#3cf0a0', '#ffd23f', '#ff6a5c'],
  },
  { // Velvet Jeweler Mat: sapphire damask, crimson mahogany, gold.
    wall: ['#1c5cae', '#14186a', '#2ca6d8'],
    bench: ['#3e0618', '#8c2036', '#e05656'],
    front: ['#28020e', '#5e0c2c', '#a8244a'],
    glow: '255,180,110', ray: '176,196,255', mote: '255,216,150',
    rayAlpha: 0.62, glowAlpha: 0.75,
    shade: '14,2,48', shadeAlpha: 0.5,
    tint: ['#c43bff', '#19c2ff'], jewels: ['#ff3d7f', '#ffd23f', '#4fd6ff'],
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
  { // Crystal Grand Hall: violet marble, gilding, cyan light.
    wall: ['#3c1ea8', '#160458', '#8040e8'],
    bench: ['#1c085c', '#46249c', '#a080f0'],
    front: ['#12024a', '#2e1484', '#5428c0'],
    glow: '188,206,255', ray: '190,196,255', mote: '222,232,255',
    rayAlpha: 0.75, glowAlpha: 0.8,
    shade: '10,0,44', shadeAlpha: 0.5,
    tint: ['#ff2fd0', '#14d8ff'], jewels: ['#ff5cf0', '#4ff0ff', '#ffd650'],
  },
];
