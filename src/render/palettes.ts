/** Colour sets for the six workshop eras. Owned by the WORKSHOPS agent (background art). */

export interface EraPalette {
  /** Wall base, darker shade, lighter shade. */
  wall: [string, string, string];
  /** Structural timber / stone / metal of posts, beam, frames and shelf: base, dark, light. */
  frame: [string, string, string];
  /** Bench top base, grain (dark), sheen (light). */
  bench: [string, string, string];
  /** Bench front base, grain (dark), sheen (light). */
  front: [string, string, string];
  /** Metal / trim accent and its highlight. */
  trim: [string, string];
  /** Work mat under the geode: field, border. */
  mat: [string, string];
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
}

export const ERA_PALETTES: EraPalette[] = [
  { // Splintered Crate: weathered umber, one warm bulb.
    wall: ['#584034', '#33221e', '#7a5a45'],
    frame: ['#5d3c29', '#2a1a12', '#93694a'],
    bench: ['#a5754a', '#5a3820', '#d3a26c'],
    front: ['#654330', '#342016', '#8a603f'],
    trim: ['#8d8a86', '#d4cfc7'],
    mat: ['#8c7356', '#c4a67c'],
    glow: '255,170,80', ray: '255,168,100', mote: '255,208,150',
    rayAlpha: 0.55, glowAlpha: 0.8,
    shade: '14,6,14', shadeAlpha: 0.7,
  },
  { // Oak Workbench: honey oak, cream plaster, teal enamel.
    wall: ['#b98f66', '#8a6444', '#d8b488'],
    frame: ['#96582a', '#4f2a12', '#d0914f'],
    bench: ['#c4843f', '#7a431b', '#eeb66c'],
    front: ['#86491f', '#4b260f', '#b06c34'],
    trim: ['#2f8f86', '#9fe0d2'],
    mat: ['#713a26', '#d19a5c'],
    glow: '255,212,135', ray: '255,230,165', mote: '255,242,205',
    rayAlpha: 0.85, glowAlpha: 0.55,
    shade: '40,18,20', shadeAlpha: 0.52,
  },
  { // Brass Pegboard: hunter green, walnut, brass.
    wall: ['#31574a', '#1b362e', '#4a7562'],
    frame: ['#633a20', '#32190c', '#9a633a'],
    bench: ['#8b5128', '#4a2510', '#ba7a43'],
    front: ['#57311a', '#2c1509', '#7f4c2b'],
    trim: ['#d6a23c', '#ffe69c'],
    mat: ['#1f6a55', '#e3bb59'],
    glow: '255,196,100', ray: '255,218,145', mote: '255,226,160',
    rayAlpha: 0.65, glowAlpha: 0.8,
    shade: '10,16,18', shadeAlpha: 0.58,
  },
  { // Velvet Jeweler Mat: deep teal damask, mahogany, gold.
    wall: ['#155661', '#0a2d3b', '#22798a'],
    frame: ['#57211f', '#26090b', '#93443a'],
    bench: ['#6b2a22', '#33100e', '#9e4a39'],
    front: ['#4a1a19', '#210a0b', '#73302a'],
    trim: ['#e3b347', '#fff0ae'],
    mat: ['#98183c', '#f2ca66'],
    glow: '255,184,110', ray: '176,196,255', mote: '255,216,150',
    rayAlpha: 0.55, glowAlpha: 0.7,
    shade: '10,6,24', shadeAlpha: 0.62,
  },
  { // Sunlit Conservatory: sky, white iron, marble, leaf green.
    wall: ['#9fd3d6', '#5f9fa4', '#e6f6e6'],
    frame: ['#e9e2cd', '#9c9178', '#fffdf2'],
    bench: ['#e4d9c2', '#b3a183', '#fffaee'],
    front: ['#47785f', '#284c3b', '#69997c'],
    trim: ['#d6a94a', '#ffeaa8'],
    mat: ['#4f8d74', '#f0d488'],
    glow: '255,224,145', ray: '255,244,190', mote: '255,250,212',
    rayAlpha: 0.9, glowAlpha: 0.5,
    shade: '18,46,46', shadeAlpha: 0.4,
  },
  { // Crystal Grand Hall: indigo marble, gilding, violet light.
    wall: ['#2b2267', '#130d38', '#47399a'],
    frame: ['#e0b04c', '#8a601c', '#fff0b4'],
    bench: ['#3b2f74', '#1a1242', '#6c5cb4'],
    front: ['#261b59', '#100a2e', '#3f307f'],
    trim: ['#eec059', '#fff3bd'],
    mat: ['#3d2485', '#f0c25a'],
    glow: '188,206,255', ray: '190,196,255', mote: '222,232,255',
    rayAlpha: 0.7, glowAlpha: 0.75,
    shade: '7,3,26', shadeAlpha: 0.62,
  },
];
