// Written by art/skins_lib.py: where each rendered part sits, in hammer design units.
import type { SkinMeta } from './_kit';

export default {
  face: 62, view: [2.0, -68.5, 190.0],
  parts: {
    haft: [-14.75, -50.25, 31.5, 71.75],
    haftvein: [-12.75, -50.5, 28.75, 73.0],
    head: [-70.25, -159.5, 142.75, 128.75],
    headvein: [-67.75, -159.75, 139.25, 128.5],
    heart: [-21.0, -27.75, 44.0, 46.5],
    ribl: [-32.0, -102.75, 33.5, 55.25],
    ribr: [22.5, -102.75, 25.25, 55.25],
    stone: [-7.5, -6.0, 14.75, 14.0],
  },
} satisfies SkinMeta;
