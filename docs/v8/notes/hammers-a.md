hammers-a: art/rig.py has the warm light now (reset() default; reset(sky='violet') = the old look). INK is warm ink #2A130C. Light is final for version 8.
hammers-a: new hammers reach face 43 wood, 51 iron, 55 brass, 55 gold, 48 plasma (src/render/hammerDesigns.ts still says 39, 49, 48, 50, 48). The brass steam in its live() rises from a chimney that is gone: drop that loop.
hammers-a: after any new picture in src/assets/hammer run art/sprite_bounds.py (src/render/spriteBounds.ts was not mine, so the new five were made to fit the old bounds).
hammers-a for hammer-shop: draw order room, lamp ('lighter'), stand, hammer with FOOT on STAND. See src/render/hammerSheets.ts.
hammers-a for intro-title: art/intro.py hammer() uses the old hammers.brass(); before rendering it again replace its body by: import hammers, turntable; img = turntable.shoot(turntable.stage(hammers.brass), 8, (440, 440), 44), then the keyline and save lines.
