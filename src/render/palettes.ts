/** Colour sets for the six workshop eras. Owned by Agent 1 (background art). */

export interface EraPalette {
  /** Wall base, darker shade, lighter shade. */
  wall: [string, string, string];
  /** Window frame base and highlight. */
  frame: [string, string];
  /** Bench top base, grain (dark), sheen (light). */
  bench: [string, string, string];
  /** Bench front base, grain (dark), sheen (light). */
  front: [string, string, string];
  /** Metal / trim accent and its highlight. */
  trim: [string, string];
  /** Lamp glow and sunbeam colours as "r,g,b". */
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
  {
    wall: ['#6b4b37', '#4a3228', '#8a664a'],
    frame: ['#6e4e34', '#9b7450'],
    bench: ['#b98a55', '#6d4526', '#e0b678'],
    front: ['#7a5232', '#432a1a', '#9d7045'],
    trim: ['#8d8a86', '#cfcac2'],
    glow: '255,178,84', ray: '255,170,96', mote: '255,208,150',
    rayAlpha: 0.45, glowAlpha: 0.75,
    shade: '14,7,16', shadeAlpha: 0.72,
  },
  {
    wall: ['#dcb47c', '#b98a55', '#f0d3a0'],
    frame: ['#a8662f', '#d79a57'],
    bench: ['#cf8c45', '#8a4f22', '#f4bd73'],
    front: ['#8f5529', '#57301a', '#b4753c'],
    trim: ['#8f9aa6', '#e3edf5'],
    glow: '255,214,135', ray: '255,233,170', mote: '255,244,205',
    rayAlpha: 0.85, glowAlpha: 0.5,
    shade: '58,28,22', shadeAlpha: 0.42,
  },
  {
    wall: ['#47604f', '#2f4238', '#5c7864'],
    frame: ['#c6913a', '#f6d283'],
    bench: ['#8d5530', '#502b18', '#b87a48'],
    front: ['#633820', '#371c10', '#86522f'],
    trim: ['#d9a441', '#ffe39a'],
    glow: '255,196,104', ray: '255,222,150', mote: '255,226,160',
    rayAlpha: 0.6, glowAlpha: 0.8,
    shade: '24,18,20', shadeAlpha: 0.55,
  },
  {
    wall: ['#17545a', '#0d363f', '#23737a'],
    frame: ['#d9a53f', '#ffe08c'],
    bench: ['#5c2620', '#2f100f', '#8d4334'],
    front: ['#451a19', '#230b0c', '#6b2e28'],
    trim: ['#e6b64c', '#fff0ae'],
    glow: '255,188,112', ray: '255,205,140', mote: '255,216,150',
    rayAlpha: 0.6, glowAlpha: 0.65,
    shade: '14,8,26', shadeAlpha: 0.6,
  },
  {
    wall: ['#bfe6ee', '#8fc9d6', '#f6f2d4'],
    frame: ['#eee3c8', '#fffdf2'],
    bench: ['#e9ddc6', '#b8a488', '#fffaf0'],
    front: ['#4f8068', '#2f5445', '#6fa386'],
    trim: ['#d6a94a', '#ffe9a6'],
    glow: '255,226,150', ray: '255,246,190', mote: '255,250,210',
    rayAlpha: 1, glowAlpha: 0.45,
    shade: '22,48,44', shadeAlpha: 0.34,
  },
  {
    wall: ['#2e2468', '#171140', '#4a3a96'],
    frame: ['#e9b94e', '#fff0b4'],
    bench: ['#3a2f6e', '#1c1542', '#6a5bb0'],
    front: ['#241a50', '#120c30', '#3b2d7a'],
    trim: ['#f0c25a', '#fff3bd'],
    glow: '190,214,255', ray: '190,200,255', mote: '222,232,255',
    rayAlpha: 0.7, glowAlpha: 0.7,
    shade: '8,4,28', shadeAlpha: 0.6,
  },
];
