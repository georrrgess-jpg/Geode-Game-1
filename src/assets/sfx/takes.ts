// Kept by hand. The great openings are written by sfx/vault.py, the dig's by music/takes.py; all else is in the packs (src/audio/cues.ts).

/** Recorded takes of a cue: audio/takes/<cue>_<n>.mp3. `group` says when they are fetched. */
export const TAKES = {
  skinLegendary: { count: 1, group: 'vault' },
  skinCelestial: { count: 1, group: 'vault' },
  skinPrimordial: { count: 1, group: 'vault' },
  mineStairs: { count: 2, group: 'mine' },
  mineBoss: { count: 2, group: 'mine' },
} as const;
