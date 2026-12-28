"""The HUD, nav, skill, trait and control icons: src/assets/icon/<name>.webp.

    python art/icons.py [--preview folder] [name ...]

The table SET below: one model each in icons_lib.py, the light of rig.py and L.finish8.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402,F401  (must come before bmesh)
import icons_lib as L  # noqa: E402

# name: (model, size, mostly shown at, camera tilt, lean, sparks). Sizes are the shown size times 3, 192 at most.
SET = {
    'coin': (L.coin, 144, 34, 8, 0, ((0.27, 0.24, 0.09),)),
    'gem': (L.gem, 144, 34, 12, 0, ((0.3, 0.2, 0.09),)),
    'key': (L.key, 144, 34, 10, 42, ()),
    'map': (L.journey_map, 120, 38, 12, 0, ()),
    'hammers': (L.hammers, 120, 38, 10, 0, ()),
    'skills': (L.claw_gem, 120, 38, 12, 0, ((0.36, 0.2, 0.09),)),
    'crystals': (L.crystal_shelf, 120, 38, 10, 0, ((0.4, 0.2, 0.09),)),
    'goals': (L.medal, 120, 38, 8, 0, ()),
    'aim': (L.aim, 120, 34, 6, 0, ()),
    'chest': (L.chest, 192, 48, 20, 0, ()),
    'gift': (L.gift, 176, 48, 24, 0, ()),
    'lantern': (L.lantern, 144, 38, 10, 0, ()),
    'trophy': (L.trophy, 176, 48, 12, 0, ()),
    'star': (L.star, 144, 34, 0, 0, ()),
    'xp': (L.xp, 128, 32, 6, 0, ()),
    'boost': (L.boost, 128, 34, 6, 0, ()),
    'fever': (L.flame, 144, 38, 4, 0, ()),
    'streak': (L.streak, 128, 32, 6, 0, ()),
    'stamp': (L.stamp, 128, 32, 16, 0, ()),
    'power': (L.power, 144, 38, 10, 0, ()),
    'fortune': (L.fortune, 192, 64, 6, 0, ()),
    'buddy': (L.buddy, 144, 38, 10, 0, ()),
    'settings': (L.settings, 120, 34, 10, 0, ()),
    'info': (L.info, 96, 28, 4, 0, ()),
    'help': (L.help_mark, 96, 28, 4, 0, ()),
    'lock': (L.lock, 128, 32, 8, 0, ()),
    'shield': (L.shield, 120, 34, 0, 0, ()),
    'check': (L.check, 96, 28, 4, 0, ()),
    'close': (L.close, 96, 28, 4, 0, ()),
    'play': (L.play, 96, 28, 4, 0, ()),
    'replay': (L.replay, 96, 28, 4, 0, ()),
    'sound-on': (L.sound_on, 96, 28, 8, 0, ()),
    'sound-off': (L.sound_off, 96, 28, 8, 0, ()),
    'note': (L.note, 96, 28, 8, 0, ()),
    'note-off': (L.note_off, 96, 28, 8, 0, ()),
    'haptic': (L.haptic, 96, 28, 6, 0, ()),
    'geode': (L.geode, 160, 44, 8, 0, ()),
    'crack': (L.crack, 160, 48, 8, 0, ()),
    'shard': (L.star_shard, 160, 54, 4, 0, ((0.4, 0.3, 0.09),)),
    'workshop': (L.workshop, 144, 44, 12, 0, ()),
    'mastery-star': (L.mastery_star, 144, 44, 6, 0, ()),
    'pin': (L.pin, 120, 40, 4, 0, ()),
    'cstar-1': (lambda: L.crystal_frame(1), 96, 28, 4, 0, ()),
    'cstar-2': (lambda: L.crystal_frame(2), 96, 28, 4, 0, ()),
    'cstar-3': (lambda: L.crystal_frame(3), 96, 28, 4, 0, ()),
    'skill-steady': (L.steady, 144, 48, 6, 0, ()),
    'skill-heavy': (L.anvil, 144, 48, 10, 0, ()),
    'skill-combo': (L.links, 144, 48, 6, 0, ()),
    'skill-keen': (L.eye, 144, 48, 4, 0, ()),
    'skill-appraiser': (L.loupe, 144, 48, 6, 0, ()),
    'skill-hunter': (L.spyglass, 144, 48, 8, 0, ()),
    'skill-scholar': (L.book, 144, 48, 8, 0, ()),
    'skill-fever': (L.fever_heart, 144, 48, 4, 0, ()),
    'skill-trainer': (L.whistle, 144, 48, 10, 0, ()),
    'trait-armored': (L.trait_armored, 136, 40, 6, 0, ()),
    'trait-studded': (L.trait_studded, 136, 40, 6, 0, ()),
    'trait-twin': (L.trait_twin, 136, 40, 6, 0, ()),
    'trait-volatile': (L.trait_volatile, 136, 40, 6, 0, ()),
}
LIMIT = 9000
FINISH = {'gem': {'form': 0.12}, 'crystals': {'form': 0.12}, 'skills': {'form': 0.4},
          'shard': {'form': 0.12}, 'geode': {'form': 0.35}, 'trait-twin': {'form': 0.35}}  # warm shade dulls blue and green stones


def draw(name, preview=None):
    model, size, shown, tilt, lean, sparks = SET[name]
    L.picture('icon/' + name, model, size, shown, tilt, lean, sparks, preview, LIMIT, **FINISH.get(name, {}))


def main(wanted):
    preview = None
    if wanted and wanted[0] == '--preview':
        preview, wanted = wanted[1], wanted[2:]
        os.makedirs(preview, exist_ok=True)
    for name in SET:
        if not wanted or name in wanted:
            draw(name, preview)


if __name__ == '__main__':
    main(sys.argv[1:])
