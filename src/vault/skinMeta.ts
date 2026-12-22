// Written by art/skins.py: where each rendered part sits, in hammer design units.
export type Box = readonly [x: number, y: number, w: number, h: number];
export interface SkinMeta {
  /** How far the striking face reaches left of the head centre. */
  face: number;
  /** Centre and side of the square that holds the whole skin at rest. */
  view: readonly [cx: number, cy: number, side: number];
  /** Parts placed by the game are boxed about their own centre, the rest about the grip. */
  parts: Record<string, Box>;
}
export const SKIN_META: Record<string, SkinMeta> = {
  driftwood: { face: 50.6, view: [-0.4, -42.6, 135.0], parts: { body: [-51.19, -110.06, 101.56, 135.0] } },
  copperkettle: { face: 50.2, view: [5.4, -56.6, 164.4], parts: { body: [-50.88, -138.81, 112.5, 164.38] } },
  riverslate: { face: 43.7, view: [0.5, -49.6, 135.3], parts: { body: [-44.31, -117.25, 89.69, 135.31] } },
  rollingpin: { face: 54.9, view: [-0.9, -56.3, 157.5], parts: { body: [-55.56, -135.06, 109.38, 157.5] } },
  sapphiretide: { face: 53.4, view: [-0.7, -56.0, 178.8], parts: { body: [-56.5, -145.38, 111.56, 178.75] } },
  toadstool: { face: 54.6, view: [-0.2, -54.3, 158.4], parts: { body: [-58.69, -133.5, 116.88, 158.44] } },
  clockwork: { face: 53.7, view: [-0.4, -55.4, 166.2], parts: { body: [-54.94, -120.38, 109.06, 148.12], gear: [-22.44, -22.44, 44.69, 44.69], cog: [-15.25, -15.25, 30.31, 30.31], key: [-24.31, -21.5, 48.75, 35.62], hands: [-4.31, -17.44, 16.56, 22.5] } },
  frostpine: { face: 50.6, view: [0.1, -58.8, 182.5], parts: { body: [-53.06, -150.06, 106.25, 182.5] } },
  amethyst: { face: 56.2, view: [1.6, -54.0, 172.8], parts: { haft: [-20.56, -63.5, 41.56, 95.94], head: [-59.62, -140.38, 120.62, 103.12], shard: [-9.62, -13.38, 20.0, 25.62] } },
  koilantern: { face: 52.1, view: [-0.6, -59.0, 195.9], parts: { haft: [-11.81, -61.31, 23.75, 100.31], head: [-53.38, -156.94, 96.56, 118.12], koi: [-39.31, -22.12, 67.19, 43.44], koi2: [-38.38, -21.5, 65.31, 42.5] } },
  thunderdrum: { face: 56.5, view: [0.4, -59.9, 173.4], parts: { haft: [-12.12, -61.94, 23.75, 88.75], head: [-60.25, -146.62, 121.25, 131.25], emblem: [-21.5, -20.56, 44.06, 40.94] } },
  phoenix: { face: 54.9, view: [-0.1, -69.8, 200.9], parts: { wing: [12.56, -160.69, 87.81, 86.88], tail: [-58.38, -71.62, 116.25, 64.06], haft: [-15.88, -67.56, 34.38, 94.06], head: [-57.44, -166.0, 105.0, 118.75] } },
  leviathan: { face: 52.1, view: [1.2, -50.4, 166.9], parts: { haft: [-31.19, -77.88, 60.94, 110.94], head: [-55.56, -129.44, 116.25, 92.81], pearl: [-28.69, -110.06, 55.62, 56.56], neck: [-58.38, -133.81, 74.06, 68.75] } },
  aurora: { face: 67.4, view: [-1.0, -67.2, 197.5], parts: { haft: [-19.0, -69.12, 38.12, 100.62], head: [-78.06, -133.19, 154.06, 87.19], crown: [-36.81, -162.25, 78.12, 66.56], flake: [-13.06, -14.62, 25.94, 29.06], shard: [-8.38, -14.94, 15.94, 25.94] } },
  starheart: { face: 58.4, view: [3.2, -47.2, 162.5], parts: { haft: [-12.12, -50.69, 23.75, 84.69], head: [-63.06, -118.81, 132.5, 90.0], core: [-30.25, -29.94, 60.31, 60.31], corona: [-48.69, -48.38, 97.19, 96.88], ring1: [-52.12, -52.12, 105.62, 104.69], ring2: [-62.75, -63.69, 125.62, 126.88], planet1: [-15.88, -12.44, 31.56, 21.88], planet2: [-11.81, -11.81, 23.44, 21.88] } },
};
