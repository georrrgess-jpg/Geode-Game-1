// Written by music/takes.py. The blows and the finds have their takes in the packs (src/audio/cues.ts).

/** Recorded takes of a cue: audio/takes/<cue>_<n>.mp3. `group` says when they are fetched. */
export const TAKES = {
  vaultKey: { count: 2, group: 'vault' },
  vaultDoor: { count: 1, group: 'vault' },
  reelTick: { count: 5, group: 'vault' },
  reelStop: { count: 2, group: 'vault' },
  skinCommon: { count: 2, group: 'vault' },
  skinRare: { count: 2, group: 'vault' },
  skinEpic: { count: 2, group: 'vault' },
  skinLegendary: { count: 2, group: 'vault' },
  skinCelestial: { count: 1, group: 'vault' },
  mineStairs: { count: 2, group: 'mine' },
  mineBoss: { count: 2, group: 'mine' },
} as const;
