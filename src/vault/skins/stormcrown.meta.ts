// Written by art/skins_lib.py: where each rendered part sits, in hammer design units.
import type { SkinMeta } from './_kit';

export default {
  face: 52.5, view: [0.1, -69.8, 191.5],
  parts: {
    haft: [-17.25, -65.0, 34.5, 91.0],
    head: [-53.5, -110.75, 106.75, 70.0],
    bandf: [-55.75, -15.25, 111.75, 42.25],
    bandb: [-55.75, -20.75, 111.5, 36.5],
    spike: [-21.0, -68.75, 36.75, 73.25],
    jewel: [-8.25, -9.5, 16.5, 18.5],
    diamond: [-5.0, -5.25, 10.25, 10.25],
    puff: [-31.0, -15.25, 60.75, 24.0],
    drop: [-8.0, -12.0, 16.0, 23.0],
  },
} satisfies SkinMeta;
