# smith: the hammers of version 9
- `art/hammers9.py` (the five of Power, rendering), `art/hammers9_gems.py` (the nine for gems, built on the mechanisms of `art/hammers_special.py`),
  `art/hammers9_lib.py` (engraving drawn flat and laid on metal, folded steel, glass stones over lit foil, stitched leather, the studio light).
- `look` for a preview, `bench` for the still (640), `turn` for the sheet (16 frames of 384x512, rendered at 432x576), `dress` for the mallet's hoops and sign, `forge` for the parts of
  forging (three cells of 512). `GEAR_SCRATCH` = a folder of your own, `SMITH_THREADS=1` and four parts at once is quickest on four cores.
- Frames are kept in `GEAR_SCRATCH/turn/<name>`. After a change to a model or to the library empty that folder, or old and new frames mix in one sheet.
- Frame, pivot, faces and names are as before. Code reads the size of a cell from the picture, so other sizes need no change there.
- Afterwards: `python art/sprite_bounds.py`.
