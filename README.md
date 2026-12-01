# Office Hog

A low-poly, first-person office brawl for the web browser, with ragdoll physics.
A pig sits at her two-monitor desk using her phone. A gorilla in a striped bobble hat works on a laptop up a tree that grows through the office, and a man in a grey puffer jacket is fast asleep at a third desk with his shoes off underneath it. You can take the shoes and throw them.
Throw things at them, or grab a weapon from the wall: a frying pan, foam bat, giant fish, inflatable hammer or the wobbly jelly stick. A second rack on the east wall has the novelty weapons.

## Play

Download `index.html` and open it in a web browser. It works with a keyboard and mouse, or with on-screen controls on a phone or tablet.
Everything is inside that one file.

| Key | Action |
|---|---|
| W A S D (Shift) | Move (run) |
| Mouse, drag or arrow keys | Look |
| E | Pick up an item, or grab anyone who's down |
| Click or Space | Swing or use; for throwable items, hold and release to throw |
| Right-click or F | Hold and release to throw whatever you're holding |
| Q | Put item back |
| J or Tab | Discovery journal |
| P / M | Pause / mute |

The pig gets up when you hit her, get close, or spend about 45 seconds in the office.
Hit the gorilla and he falls out of his tree. Throw him a bunch of bananas once he's angry and he calms down, eats them and climbs back up to his branch.
The gorilla and the man ignore you unless you hit them. You win once you have knocked out all three: the pig, the gorilla and the man.

## Throwing and weapons

Anything you hold can be thrown. You can pick it up where it lands; if you leave it, it goes back to its place.
The jelly stick is as long as the bat but bends on springs: it whips round when you swing it, wobbles when you stop and flops about when thrown.
The novelty rack: a **rubber band slingshot** (hold to stretch, let go to fire; bands ricochet), a **trombone** (hold to play: look up and down to change the note, and stand well back), **The Tickler** (a feather duster that leaves people too busy giggling to hit you), a **Massive Marrow**, and a **String of Sausages** that whips about on springs like the jelly stick.
Throw the jelly stick or the sausages at someone who is down and it lodges in their rump. A foe who is still in the fight ends up pinned on all fours, wriggling, until you walk up and press E to pull it out (or R to push it in further: three pushes, each worse than the last). If you leave it they work it loose after a while, and once it is out they get up and come for you.
While someone is pinned their face goes red, steam comes out of their ears, and the pig's curly tail spins like a propeller as you push the stick in (the moan climbs with every push). Walk into them, hit them or drop a **whoopee cushion** by them and the stick boings about. A **Tickler** makes them giggle and thrash, which works the stick out faster. A second stick (the sausages) will fan out beside the first. Load a bunch of bananas into the **slingshot** with R and fire them at a pinned gorilla, who will happily eat them where he lies. And the gorilla climbs down from his tree to laugh and point at anyone else who is stuck, leaving his laptop for a while.
A **pillow** (on the armchair) sends an angry man back to sleep, and a **whoopee cushion** (on the filing cabinet) makes a noise when anyone steps on it.
Weapons behave differently in the air, and a thrown Lab gadget breaks and misfires on everyone nearby, **including you**.

The Lab also has a bowling ball, boomerang, toilet plunger, fire extinguisher, umbrella and giant magnet.
Each one does something different when you use it and when you throw it.

## Playing on a phone or tablet

On-screen controls appear automatically on touch screens, in landscape or portrait (landscape gives a wider view).

| Touch | What it does |
|---|---|
| Left thumb | Move. Push past the ring to run |
| Drag anywhere else | Look around |
| Big button | Pick up, grab, swing, fire or throw. Hold to throw harder, and drag from it to aim |
| Small buttons | Throw, put back, or grab. They appear when you can use them |
| Top-left buttons | Pause and the discovery journal |

## Smashing and body throwing

Monitors, windows, the water cooler, clock, filing cabinet, plants, keyboards, paper and the Lab's specimen jars all break.
A damage bill adds up as you go, and everything is repaired when a new round starts.

When someone is on the floor, press E to pick them up, then click or right-click (hold for more power) to throw them.
Throw them into someone else to knock them over. Anyone still conscious wriggles free after a few seconds.

## Feel and settings

Big hits pause for a split second, knockouts play in slow motion, and the music gets busier when a fight starts.
The Settings button in the menu changes look speed, music and effects volume, slow motion and screen shake.

## The Lab

A second room behind the office doorway is full of unusual items. There are 41 discoveries to find, and the
in-game journal gives hints. Finding them all unlocks a reward. Progress is saved in your browser where it allows it.

## Project layout

| Path | Contents |
|---|---|
| `src/` | Game code (three.js) and page layout. `pig.js` has the shared ragdoll physics, `lab.js` has the Lab effects and journal, `arms.js` has the newer weapons and throwing effects, `jelly.js` the jelly stick's springy bending, `office.js` the breakables, `grab.js` body throwing, `feel.js` music, slow motion and settings, `touch.js` the on-screen controls |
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
