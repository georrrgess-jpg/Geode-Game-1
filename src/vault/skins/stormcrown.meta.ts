// Written by art/skins_lib.py: where each rendered part sits, in hammer design units.
import type { SkinMeta } from './_kit';

export default {
  face: 51.2, view: [2.8, -65.6, 199.8],
  parts: {
    haft: [-12.75, -67.25, 25.5, 101.5],
    head: [-52.75, -109.25, 104.75, 65.25],
    bandf: [-39.25, -2.75, 78.75, 26.25],
    bandb: [-39.25, -12.75, 78.75, 26.25],
    spike: [-11.75, -43.0, 23.0, 47.0],
    jewel: [-8.25, -8.25, 16.5, 16.5],
    puff: [-22.0, -17.25, 44.5, 26.5],
    drop: [-8.0, -12.0, 16.0, 23.0],
  },
} satisfies SkinMeta;
