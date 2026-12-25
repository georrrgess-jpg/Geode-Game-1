CONTRAST, waiting in KNOWN of tests/e2e/layout-gate.spec.ts (delete the KNOWN line with each fix):
- src/ui/chrome.css `.obj-top small`: text-shadow `0 1px 0 var(--ink)` -> `var(--outline-sm)` (2.0:1 now on the orange and green goal plates). Same for `.obj-text` (3.3:1).
- src/ui/goals.css `.st-switch.is-on em`: background `linear-gradient(180deg, #0c8a52, #2fd584)` -> `linear-gradient(180deg, #0a6b40, #12935a)` (2.9:1 now).
- src/vault/vault.css `.vs-open.is-one`: `linear-gradient(180deg, #38d0bb, #0c6e6a)` -> `linear-gradient(180deg, #0f8a83, #085a5f)` (2.7:1 now); `.vs-open.is-ten`: `#ffbe4a, #e0600f` -> `#cf6212, #a03c08`.
- src/vault/vault.css `.vc-name small`: text-shadow `0 1px 0 var(--ink)` -> `var(--outline-sm)` (Epic is 2.8:1 on a missing skin's card).
- src/ui/map.css `.jm-traits b`: background `#ff9a78, #cc3a1c` -> `#cf4a22, #a02a10` (2.9:1 now).
WAIT STYLE. `.btn-wait` (src/styles.css) is a dark well that fills with gold by `--p` (0 to 1): swap the class and set `--p`. Use it at:
- src/vault/ui.ts:241-243 Open 10: instead of toggling `is-off`, toggle `btn btn-wait` when `v.keys < n` and `b.style.setProperty('--p', String(v.keys / n))`; then drop `.vs-open.is-off { filter }` in vault.css (it greys the words).
- src/ui/sheetGoals.ts:195 chest: `'btn-slate'` -> `'btn-wait'`, then `act.style.setProperty('--p', String(chest.charge / chest.need))`.
- src/ui/sheetGoals.ts:91 quest "N to go": `'gq-take'` -> `'gq-take btn btn-wait'`, `b.style.setProperty('--p', String(goal.progress / goal.def.target))`; delete goals.css:61 `#hud .gq-take:not(.is-ready)` (brown on beige).
- src/ui/sheetMap.ts:189 Unlock: `'btn-slate'` -> `'btn-wait'`, `buy.style.setProperty('--p', String(s.coins / price))`.
- src/ui/sheetShelf.ts:272 Claim: `ready ? 'btn-gold can-buy' : 'btn-slate'` -> `... : 'btn-wait'`, `claim.style.setProperty('--p', String(found / all))`.
- src/ui/sheetShop.ts hammer-action: dig floor `btn btn-slate fg-btn` -> `btn btn-wait fg-btn`, `--p` = `bestFloor() / floor`; price `can ? 'btn-violet can-buy' : 'btn-slate'` -> `: 'btn-wait'`, `--p` = `s.gems / cost`.
- src/ui/sheetSkills.ts:215 (no points to spend): `tone = 'btn-wait'` in that branch only, `learn.style.setProperty('--p', String(st.artisanXp / xpForLevel(st.artisanLevel)))`.
- src/ui/rewardModals.ts:403 daily: keep slate, there is no share to show (or `--p` = hours passed / 24).
LOCKED HAMMERS: src/ui/sheetShop.ts:477 last argument `owned || can ? 0 : 0.5` -> `owned || can ? 0 : 0.15` (the teal wash in the picture; styles cannot undo it). Gold rim from 60%: add ` is-near` to the card class when `s.gems >= cost * 0.6`; the rim rule is `.fg-card.is-can b` in shop.css, add `.is-near` beside it.
STAGE WORDS:
- src/shared/layout.ts: the header stud now ends 4 px under the bar and is 14 px wide, so NEWS_TOP 2 -> 8 and JEWEL 9 -> 4.
- src/shared/layout.ts: the streak is now one 24 px pill, 78 px under BANNER_TOP on the right (it ends 108 px down). Under 420 px wide keep hammer.pivot.y at least 24 px lower than that pill, or the grip touches it.
- src/render/fxHeadline.ts: under the payout draw a plate `rgba(20, 10, 4, 0.72)`, radius 14, 1.5 px brass rim, before the splash; same in fxBanner.ts. Bright scenes still wash the words out.
- src/render/fxHeadline.ts: clamp the word to the stage width minus 2 x SIDE_WIDTH on sideways phones too.
SIDEWAYS: src/ui/chrome.css near line 1381, after `.navbar:has(> :nth-child(5))`: `.navbar > :nth-child(5):last-child { grid-column: span 2; }` so the fifth key fills the gap. The shell is now up to 800 px wide there (was 640).
MAIN SCREEN BUY KEYS: src/ui/chrome.css `#hud .upcard.can-buy .up-buy` still has the old light green (#7dffae, #25d066, #079445). The words are outlined and pass; `#1fb868, #0b8f4c 55%, #056b3a` would match the new green buttons.
CALM MODE: src/styles.css now switches transitions off instead of making them 0.01 ms: every element handed its colour down one frame late, so sheets opened with dark words on dark for a moment.
SECOND PASS (08:55 UTC)
- PAYOUT PLATE: at 09:01 UTC the owner of src/render/fxHeadline.ts was putting one in (NEWS_TOP 8, JEWEL 4 are in layout.ts), so DO NOT apply legible-fix/payout.patch; it no longer fits. It is a reference only. One thing to carry over: with gems on a second line the block is taller than the 46 px band and the digits shrink to about 26 px. Let a payout hang to about 60 px, as the verdict does, and set its second line at 13 px (pictures: legible-fix/payout-zoom.png).
- New crystal toast at 320 wide: "NEW COMMON CRYSTAL" takes two lines. "New crystal" alone would fit; the text is set outside this order.
- src/vault/vault.css `.vs-open`: add `gap: 0`. While a button waits it also has .btn, whose 6 px gap makes the row 8 px taller, so the page moves when the tenth key arrives.
