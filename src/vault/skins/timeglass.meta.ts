// Written by art/skins_lib.py: where each rendered part sits, in hammer design units.
import type { SkinMeta } from './_kit';

export default {
  face: 59.6, view: [0.0, -55.8, 171.2],
  parts: {
    ring: [-61.48, -61.48, 122.96, 122.96],
    haft: [-14.08, -77.17, 26.0, 106.98],
    rear: [-49.02, -110.21, 109.42, 60.4],
    head: [-60.4, -121.04, 108.6, 83.96],
    day: [-22.75, -22.75, 45.5, 44.42],
    night: [-21.67, -21.67, 43.33, 43.33],
    sun: [-14.35, -12.73, 28.44, 25.19],
    moon: [-11.1, -10.83, 20.85, 21.67],
  },
} satisfies SkinMeta;
