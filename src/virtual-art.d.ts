/** Written by vite.art.ts at build time. */
declare module 'virtual:art' {
  /** Sprite name -> data URL. */
  export const inlined: Record<string, string>;
  /** Names of the sprites served as files under art/. */
  export const beside: string[];
}
