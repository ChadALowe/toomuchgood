# Office Hog

A low-poly, first-person office brawl for the web browser, with ragdoll physics.
A pig sits at her two-monitor desk using her phone. A gorilla in a striped bobble hat works at the desk opposite, and a man in a grey puffer jacket works at a third desk with his shoes off underneath it. You can take the shoes and throw them.
Throw things at them, or grab a weapon from the wall.

## Play

Download `index.html` and open it in a desktop browser. It needs a keyboard and mouse.
Everything is inside that one file.

| Key | Action |
|---|---|
| W A S D (Shift) | Move (run) |
| Mouse, drag or arrow keys | Look |
| E | Pick up |
| Click or Space | Swing, or hold and release to throw |
| Q | Put item back |
| J or Tab | Discovery journal |
| P / M | Pause / mute |

The pig gets up when you hit her, get close, or spend about 45 seconds in the office.
The gorilla and the man ignore you unless you hit them. Knock out the pig to win, plus anyone else who has joined in.

## The Lab

A second room behind the office doorway is full of unusual items. There are 16 discoveries to find, and the
in-game journal gives hints. Finding them all unlocks a reward. Progress is saved in your browser where it allows it.

## Project layout

| Path | Contents |
|---|---|
| `src/` | Game code (three.js) and page layout. `pig.js` has the shared ragdoll physics, `lab.js` has the Lab effects and journal |
| `blender/` | Python scripts that generate every model |
| `models/` | Blender files (`.blend`) and game models (`.glb`) |
| `build.py` | Packs code and models into `index.html` |

## Rebuild

```sh
npm install
npm run build
```

To regenerate the models, install Blender's Python module (`pip install bpy`), then run
`python3 blender/pig.py`, `python3 blender/gorilla.py`, `python3 blender/man.py` and `python3 blender/props.py`.
The scripts overwrite the files in `models/`, including any edits made by hand in Blender.
Add `--previews` to a character script to render pictures into `previews/`.
