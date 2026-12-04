# CityBoy

A 3D isometric city-destruction sandbox built with Three.js. You can install it as an app on a phone or desktop, and it plays offline (PWA).

**Play:** https://scottjahn.github.io/CityBoy/

## Cities
Pick a **location** and a **city type** from the start menu (**New city**, or `N`):
- **Earth:** sea, rivers, boats, cars, stores, balconies.
- **Moon / Mars:** low gravity. The cities sit under biodomes that can be breached. Rovers replace cars.
- **Types:** plains, coastal, river (with bridges), mountain, island.

You can also link straight to a city with `?loc=mars&type=mountain`.

## Tools
Missiles · Bomber · Tank · **Apache** (fly it yourself) · Plane crash · Earthquake · Tornado · Tsunami · Flood · Fire · Lightning storm · Meteor shower · Nuke · Infinity Worm

Tsunami and Flood only appear on Earth. When water comes, citizens run for higher ground or climb into sturdy buildings.

## Controls
**Desktop:**
- **Tools:** left-click to use the selected tool. Keys `1`–`9`, `0`, `-`, `=`, `[`, `]` select tools.
- **Camera:** right-drag or WASD to pan, wheel to zoom, `Q`/`E` to rotate.
- **Game:** `T` slow-mo, `P` pause, `M` mute, `C` clear hazards.

**Apache:**
- WASD to fly, `R`/`F` to climb or descend.
- Mouse to aim, click to fire Hellfire, hold Space for the 30 mm cannon.
- `Esc` to exit.

**Touch:**
- **Tools:** tap to use the tool, hold for a barrage.
- **Camera:** drag to pan, pinch to zoom. Rotate and fullscreen have buttons.
- **Apache:** joystick, plus on-screen FIRE, GUN and ▲▼ buttons.

## Run locally
```
python -m http.server 8137
```
then open http://localhost:8137.

GitHub Pages deploys the site from `.github/workflows/pages.yml` on every push to `main`. If you change the list of files the game loads, bump `VERSION` in `sw.js`. To regenerate the icons, run `python tools/make_icons.py`.
