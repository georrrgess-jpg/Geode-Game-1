/** Written by art/buddyskin_a.py: where each picture lies and turns, in drawn units (feet at 0,0, 100 tall). */
type Box = readonly [number, number, number, number];
export const BOX: Readonly<Record<string, Box>> = {
  clockprince_armL: [-37.5, -45.02, 22.1, 38.39],
  clockprince_armR: [22.32, -47.92, 31.03, 20.54],
  clockprince_aura: [-63.75, -112.12, 127.5, 135.62],
  clockprince_body: [-35.04, -75.82, 73.66, 66.52],
  clockprince_cape: [-56.47, -67.57, 110.94, 70.98],
  clockprince_crown: [-25.45, -101.49, 46.43, 38.62],
  clockprince_grin: [5.36, -41.23, 14.96, 10.71],
  clockprince_halo: [-54, -104, 108, 108],
  clockprince_halohand: [-40, -90, 80, 80],
  clockprince_hammer: [32.59, -102.61, 41.74, 104.24],
  clockprince_hand: [46.87, -46.36, 17.41, 16.96],
  clockprince_heart: [3.79, -26.27, 14.29, 14.06],
  clockprince_key: [-63.84, -67.57, 43.08, 34.15],
  clockprince_legL: [-24.11, -28.5, 27.46, 32.59],
  clockprince_legR: [0.45, -29.62, 27.46, 32.59],
  clockprince_lids: [-9.15, -63.99, 40.4, 28.57],
  clockprince_outfit: [9.15, -64.89, 28.35, 39.51],
  clockprince_wheel: [-45.09, -93.68, 89.96, 89.29],
  clockprince_xdial: [-65.33, -65.22, 130.67, 130.67],
  clockprince_xhand: [-6.67, -40.88, 13.33, 51.67],
};
export const JOINT: Readonly<Record<string, readonly [number, number]>> = {
  clockprince_armL: [-22.64, -37.28],
  clockprince_armR: [28.11, -40.84],
  clockprince_aura: [0, 0],
  clockprince_body: [0.0, -23.77],
  clockprince_cape: [-4.79, -63.23],
  clockprince_crown: [0.0, -71.3],
  clockprince_grin: [12.23, -39.3],
  clockprince_halo: [0, -50],
  clockprince_halohand: [0, -50],
  clockprince_hammer: [53.83, -39.38],
  clockprince_hand: [54.51, -39.11],
  clockprince_heart: [10.6, -20.31],
  clockprince_key: [-33.66, -50.18],
  clockprince_legL: [-11.28, -19.23],
  clockprince_legR: [11.28, -20.38],
  clockprince_lids: [10.6, -61.8],
  clockprince_outfit: [20.68, -50.63],
  clockprince_wheel: [0.0, -47.66],
};
/** Where the business end of the tool is at rest. */
export const TIP: Readonly<Record<string, readonly [number, number]>> = {
  clockprince: [69.8, -86.73],
};
