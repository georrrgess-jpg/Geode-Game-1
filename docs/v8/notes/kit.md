rules: src/shared/types.ts, in interface GeodeDebug, add: `forceReveal?(kind: string, o?: { longest?: boolean; level?: number }): void;` (hud.ts already puts the function on the hook; kinds are Reveal['kind'] in src/ui/celebrate.ts)
vault: src/vault/vault.css, rule `.vs-card`: remove `content-visibility: auto; contain-intrinsic-size: auto 170px;`, then take 'src/vault/vault.css' out of `waiting` in tests/css-scope.test.ts
skills: src/ui/skills.css `@keyframes sk-slam` starts at scale(2.8): call `slam(em)` from src/ui/dom.ts instead, or start at 1.12
all: tests that read css with import.meta.glob(..., '?raw') get EMPTY strings under vitest; read the file with node:fs as tests/css-scope.test.ts does now
