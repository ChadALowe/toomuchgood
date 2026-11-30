# Office Hog

A low-poly, first-person office brawl for the web browser, with ragdoll physics.
A pig sits at her two-monitor desk using her phone. A gorilla in a striped bobble hat works at the desk opposite.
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
| P / M | Pause / mute |

The pig gets up when you hit her, get close, or wait about 20 seconds.
The gorilla ignores you unless you hit him. Knock out the pig to win, plus the gorilla if he has joined in.

## Project layout

| Path | Contents |
|---|---|
| `src/` | Game code (three.js) and page layout. The ragdoll physics is in `pig.js` and is shared by both characters |
| `blender/` | Python scripts that generate every model |
| `models/` | Blender files (`.blend`) and game models (`.glb`) |
| `build.py` | Packs code and models into `index.html` |

## Rebuild

```sh
npm install
npm run build
```

To regenerate the models, install Blender's Python module (`pip install bpy`), then run
`python3 blender/pig.py`, `python3 blender/gorilla.py` and `python3 blender/props.py`.
The scripts overwrite the files in `models/`, including any edits made by hand in Blender.
Add `--previews` to the pig or gorilla script to render pictures into `previews/`.
