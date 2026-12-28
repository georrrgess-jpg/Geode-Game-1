// Written by art/skins_lib.py: where each rendered part sits, in hammer design units.
import type { SkinMeta } from './_kit';

export default {
  face: 52.5, view: [0.1, -69.6, 191.8],
  parts: {
    haft: [-17.5, -65.25, 35.0, 91.5],
    head: [-54.0, -111.0, 107.25, 70.25],
    bandf: [-55.75, -15.25, 111.75, 42.5],
    bandb: [-56.0, -20.75, 112.25, 36.75],
    spike: [-21.5, -69.0, 38.0, 73.75],
    jewel: [-9.5, -10.0, 18.5, 19.25],
    diamond: [-5.25, -5.25, 10.5, 10.5],
    puff: [-28.5, -15.0, 57.5, 23.5],
    drop: [-8.25, -12.0, 16.75, 23.25],
  },
} satisfies SkinMeta;
