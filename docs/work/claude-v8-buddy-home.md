# claude/v8-buddy-home
- Status: finished, waiting to be merged. Chat: a helper of the version 8 update (`claude/focused-lamport-p8itqt`), whose leading chat merges this branch.
- Claimed: 2026-12-28 02:24 UTC. Files: the order buddy-home: buddies on the bench, their page, nest and hatching. Not `src/buddy/cast`, not `src/assets/buddy`.
- Touches prices, saves, build or the game link: no

## Handoff
- Done: both halves of the order: buddies in moving parts at the bench, title and upgrade sheet; the page Buddies; nest; hatching with each buddy's own scene; card.
- Left out: figurines on the shelf at mastery step 5; sending a helper home (the engine has no call for it).
- Known: the title holds more decoded pictures than its budget of 120 MB (intro.spec.ts); the base has 127.8, this branch adds 2.1.

## Last four things (28 December, 04:15 UTC)
- Helpers perch in the gaps beside the rock: over the lead on the left, between vault and hammer on the right (`computeStage`,
  `PERCH`). On a wide stage they stand on the floor past the hammer; on a low one (320x568) nobody is shown.
- "Meet your buddy" shows once, for 4 seconds, with his, her or its, only with one buddy owned and Buddy level 1 to 5.
- The words of the next-place strip keep to the longer side of the hammer.
- Open: `intro.spec.ts` "the title keeps to its budget" failed on the base before this branch too (127.8 MB of decoded
  pictures, limit 120); this branch added about 2 MB.

## Round 2, F10 and F11 (28 December, 06:15 UTC)
- F10: the Delver's egg settles on the board, breaks through it and leaves a lit hole; the first shove comes 0.55 s sooner.
  `hatch.ownEgg` in a module tells the host that the scene goes on with the egg from the nest.
- F11: Skip comes after 0.6 s, and a tap anywhere on the picture skips too (before, only the button and Escape did), also before the button once the show is 0.3 s old (sooner it is a double tap on the nest).
- All 17 filmed at 390x745 and 320x568. `draw.ts` had copied the poses once, so parts that change size in `live()` never did:
  the Prism Fox's tails and eyes, the Delver's eyes and lamp, Atlas's hut, trees and clouds. They are read where they stand now.
- Softer changes from egg to buddy (Sprite, Automaton, Barnaby, Gearwing, Button); nothing cut off any more
  (Golem's fist, Sprite's wings, Button's needle).

## Round 2, L6 and K4 (28 December, 06:35 UTC)
- L6: buddies not found yet are carved walnut on walnut tiles (one filter on the same picture, light edge at the upper left),
  with a pool of the rarity's colour behind; Legendary and Celestial tiles glow. All in `buddies.css`.
- K4: each of the 17 scenes sends `buddyCall` exactly once, on the greeting (films at both sizes). So the timed call in
  `sound.ts` can go. A hatching skipped before that moment has no call.
- The strip to the next place: its new, longer words ran into the hammer about half way. The amount now has its seat first,
  and the name shows where there is room for both (`bench.css`).

## Round 2, S3 and W12 (28 December, 07:10 UTC)
- S3: the compact page begins at 680 px of height, and below 600 px every row gives a little more. The stage is 153 to 235 px
  high at 375x553 to 390x664; "See it hatch", the helpers and the name no longer meet.
- W12: `fitCard()` in `portrait.ts` sizes the prize card. Light, stars and an outfit not yet earned are no part of a buddy's
  size any more; a rarer one gets a larger share, Atlas the largest at all five sizes. While arms swing out he ducks a little
  (`Figure.room`), so they stay on the screen. Lamplighter, Golem and Emberpup grew too.

## Round 3, art 1: the hollows buddies chip into the rock
- `art/chips.py` renders four shapes of hollow into one strip of eight per place, `geode/<place>-chips.webp`. It travels in
  that rock's pack, so the build has no more files than before. The script also finds the eight spots of each rock (off the gem
  belt, off the middle of the face, away from crystals where it can) and writes them to `src/render/chipSpots.ts`.
  Each hollow has the colour of the stone at its own spot. Run it again after `art/geodes.py`.
- `src/render/bgChips.ts` draws them on the rock as it stands (turned, mirrored, sized). Three stay, the fourth and oldest
  fades within 0.6 s while the newest opens. The drawn marks of `buddyProps.ts` are gone.
- Known: on place 9 the coral ball, and on place 4 a gem window, leave so little free stone on one side that a hollow may touch them.
