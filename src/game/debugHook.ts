import type { GeodeDebug } from '../shared/types';

export type DebugSource = { [K in keyof GeodeDebug]: GeodeDebug[K] extends (...a: never[]) => unknown ? GeodeDebug[K] : () => GeodeDebug[K] };

/**
 * Publish window.__GEODE_DEBUG__. Getters are configurable so main.ts can
 * replace the `particles` and `audioState` placeholders.
 */
export function installDebugHook(src: DebugSource): void {
  if (typeof window === 'undefined') return;
  const hook = {} as Record<string, unknown>;
  for (const [key, value] of Object.entries(src)) {
    const isAction = /^(force|grant|skip|open|set|layEgg|hatch|forge|ask|listBuddies)/.test(key);
    Object.defineProperty(
      hook,
      key,
      isAction ? { value, enumerable: true, configurable: true } : { get: value as () => unknown, enumerable: true, configurable: true },
    );
  }
  window.__GEODE_DEBUG__ = hook as unknown as GeodeDebug;
}
