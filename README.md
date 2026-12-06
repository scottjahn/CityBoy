# CityBoy

A 3D isometric city-destruction sandbox built with Three.js. You can install it as an app on a phone or desktop, and it plays offline (PWA).

**Play:** https://scottjahn.github.io/CityBoy/

## Cities
Pick a **location**, **terrain**, **size** and **celebration** from the start menu (**New city**, or `N`):
- **Earth:** sea, rivers, boats (up to cruise ships and lake freighters), cars, buses, trucks, police, fire engines and ambulances, stores and balconies. Cities have an airport where airliners land and take off.
- **Moon / Mars:** low gravity, so people bound around in big hops. The cities sit under biodomes that can be breached. Rovers replace cars.
- **Terrain:** plains, coastal, river (with bridges), mountain, island.
- **Navy (Earth):** maps where the "city" is a fleet of voxel warships, with crews walking the decks. Sink a ship and it lists and goes down, and the crew jump overboard and swim.
  - **Battle fleet:** columns of battleships.
  - **Carrier group:** an aircraft carrier with jets on deck, plus cruisers, destroyers, frigates and a submarine.
  - **Age of sail:** navy galleons with white sails face pirate ships with black sails.
  - On these maps, Size sets the number of ships: patrol, squadron, fleet or armada.
- **World War II (Earth):**
  - **Pearl Harbor:** Battleship Row moored off Ford Island (with its airfield), plus cruisers, destroyers and a sub around the harbor, and a low-rise naval base on shore.
  - **D-Day:** a Normandy beach with steel hedgehogs and a line of concrete bunkers, a stone village inland and battleships offshore. Landing craft keep bringing troops ashore while the bunkers fire on them and the battleships shell the bunkers. Every third craft lands a tank, which shells the bunkers from the sand while their anti-tank guns fire back, then rolls into town once the bunker line falls. Transport planes with black-and-white invasion stripes fly in off the sea every 30–45 seconds and drop paratroopers, who float down behind the bunkers and join the push on foot. Every other wave tows gliders instead: they cast off over the sea, glide in over the bunkers, skid to a stop on a clear stretch inland and unload a squad. Allied fighters with invasion stripes strafe and bomb the bunkers, while yellow-nosed German fighters come in from inland after the transports, gliders and troops, and the two sides dogfight overhead. German flak guns in sandbagged pits behind the bunkers fire on the Allied planes (knock a pit apart to silence its gun), and the warships put up flak against the German fighters. German field guns dug in out in the fields lob shells onto the beach and the incoming landing craft (a direct hit sinks one); once a gun gives its position away the fleet shells it back. German mortar crews in sandbag pits in the dunes drop bombs on the troops, while Allied mortar teams set up on the sand and lob them back at the German positions. Minefields marked with skull-and-crossbones signs are buried in the sand; troops and tanks that cross them set them off, and shellfire landing nearby sets them off too, slowly clearing the beach.
  - **Midway:** an American and a Japanese task force on either side of a coral atoll. Their carriers keep launching dive bombers at each other's ships, and the ships fire flak back.
  - **The Blitz:** London at night along the Thames, with barrage balloons and sweeping searchlights. Bomber formations raid every half minute, through bursts of flak.
- **Size:** farm, village (small houses with pitched roofs and a church), city, mega city (much taller buildings and supertall towers).
- **Celebration:** Christmas (snow, lights, a giant tree, Santa's sleigh), Halloween (a giant jack-o'-lantern, pumpkins, bats), New Year (fireworks). The default follows the calendar.
- A full **day / night cycle** with lit windows, street lamps and headlights. Use the 🌗 button or `O` to choose cycle, always day, or always night.

**Graphics** (in the start menu) is Auto by default. Auto spots slower devices (such as Amazon Fire tablets, older phones and weak GPUs) and switches to Low: lower resolution, no shadows, fewer people, cars, particles and lights. While you play, it also lowers the render resolution if the frame rate drops, and raises it again when there is headroom. You can force Low, Medium or High instead. Add `?fps` to the URL to show a frame-rate readout.

You can also link straight to a city with `?loc=mars&type=mountain&size=village&fest=halloween` (or `?type=harbor`, `?type=fleet`, `?type=carrier`, `?type=sail`; add `&q=low` to force a graphics tier).

## Tools
Missiles · Bomber · Tank · **Apache** (fly it yourself) · Plane crash · Earthquake · Tornado · Tsunami · Flood · Fire · Lightning storm · Meteor shower · Nuke · Infinity Worm · **Orbital laser** (hold to burn) · **Giant pet** (kitten, puppy or bunny) · Boeing 747 · UFO · Black hole · Volcano · Sinkhole · Rogue wave · Iceberg · **Warplanes** (key F: an Allied and a German fighter dogfight over the spot, on any map) · **Dive bomber** (key ,: dives on the target, drops its bomb and pulls out; sinks ships too) · **Kamikaze** (key .: dives straight into the target) · **Paratroopers** (key /: a transport drops a stick of paratroopers on the spot) · **Carpet bombing** (key ;: a bomber formation lays a strip of bombs through the spot) · **Torpedo** (shift-click for a spread) · **Submarine** (hunts warships and torpedoes them; the warships shell it back) · **PT boat** (key `'`: makes torpedo runs on the nearest ship) · **Landing craft** (key `\`: three craft beach and put troops ashore) · **Pirate ship** (key `` ` ``: sails in and fires broadsides at the town and ships) · **Battleship** (launch your own; every fifth is an aircraft carrier, whose jets take off to hunt subs) · **Destroyer** (hunts subs with depth charges; destroyers and frigates on the navy maps throw them too)

Missiles, Hellfires, bullets and the laser can shoot down airliners, UFOs, warplanes, dive bombers, transports and Santa; downed aircraft crash where they fall. Tsunami, Flood, Rogue wave, Iceberg, Torpedo, Submarine, Battleship, Destroyer, PT boat, Landing craft and Pirate ship only appear on Earth. When water comes, citizens run for higher ground or climb into sturdy buildings.

## Controls
**Desktop:**
- **Tools:** left-click to use the selected tool. Keys `1`–`9`, `0`, `-`, `=`, `[`, `]`, `L` `G` `J` `U` `B` `K` `H` `V` `I` select tools.
- **Camera:** right-drag or WASD to pan, wheel to zoom, `Q`/`E` to rotate.
- **Game:** `T` slow-mo, `P` pause, `M` mute, `C` clear hazards, `O` time of day.

**Apache:**
- WASD to fly, `R`/`F` to climb or descend.
- Mouse to aim, click to fire Hellfire, hold Space for the 30 mm cannon.
- `Esc` to exit.

**Touch:**
- **Tools:** tap to use the tool, hold for a barrage (or to keep the laser burning).
- **Camera:** drag to pan, pinch to zoom. Rotate and fullscreen have buttons.
- **Apache:** joystick, plus on-screen FIRE, GUN and ▲▼ buttons.

## Run locally
```
python -m http.server 8137
```
then open http://localhost:8137.

GitHub Pages deploys the site from `.github/workflows/pages.yml` on every push to `main`. Bump `VERSION` in `sw.js` whenever the game changes, and add any new file to its `FILES` list (see `CLAUDE.md`). CI also stamps `VERSION` with the commit SHA. To regenerate the icons, run `python tools/make_icons.py`.
