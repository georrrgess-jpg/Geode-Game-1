// Written by art/skins_lib.py: where each rendered part sits, in hammer design units.
import type { SkinMeta } from './_kit';

export default {
  face: 59.6, view: [0.1, -55.8, 171.2],
  parts: {
    ring: [-61.48, -61.48, 122.96, 122.96],
    haft: [-14.08, -77.17, 26.27, 106.98],
    rear: [-49.02, -110.21, 109.69, 60.4],
    head: [-60.94, -121.04, 109.15, 83.96],
    day: [-24.1, -24.38, 48.48, 46.04],
    night: [-21.67, -21.67, 43.33, 43.33],
    sun: [-14.35, -12.73, 28.44, 25.19],
    moon: [-11.65, -10.83, 21.4, 21.67],
  },
} satisfies SkinMeta;
