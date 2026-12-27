/** Written by vite.art.ts: where each picture of src/assets is. */
declare module 'virtual:art' {
  /** name -> data URL */
  export const inlined: Record<string, string>;
  /** Names of the pictures that are files of their own: art/<name>.webp. */
  export const beside: string[];
  /** Pack -> the pictures in it: art/pack/<pack>.json, a record of name to base64. */
  export const packs: Record<string, string[]>;
}
