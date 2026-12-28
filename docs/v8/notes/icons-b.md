icons-b: relics and peeks are FINDS in art/dig.py (`python art/dig.py finds --preview <folder> <name>`), every model is in art/icons_lib.py. L.picture() renders one model to one picture.
icons-b: one symbol, one picture: src/dig/uiArt.ts has SAME (relic-shield is icon/shield).
icons-b: art/icon_check.py writes its sheet to its FIRST argument. Never pass a picture there, for example through a shell glob: it is overwritten.
