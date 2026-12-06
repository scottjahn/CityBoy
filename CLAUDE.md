# CityBoy — notes for Claude

## Always bump the service-worker version
The game is an offline-capable PWA. Players keep whatever `sw.js` cached until its `VERSION` changes.

- **Every time you change any game file** (`index.html`, `manifest.webmanifest`, anything in `js/` or `icons/`), bump `const VERSION` in `sw.js`. Use the next number: `'v2'` → `'v3'`.
- **When you add a new file** the game loads, also add it to `FILES` in `sw.js`, so it works offline.
- CI (`.github/workflows/pages.yml`) also stamps `VERSION` with the commit SHA on deploy. Bump it by hand anyway, so local `?sw` testing and forks behave the same way.

## Layout
- Plain classic scripts that share one global scope. `index.html` loads them in this order: core, fleet, terrain, city, fx, physics, people, traffic, weapons, disasters, apache, air, extras, ww2, navy, ambience, ui, main.
  - Top-level code may only use names from earlier files.
  - Code inside functions can call anything.
- Three.js r160 is vendored in `js/vendor/`. There is no build step.
- When adding a new script, update all three of these:
  - the list in `index.html`
  - `FILES` in `sw.js`
  - the README

## Testing locally
- On localhost, script URLs get a `?t=` cache-buster, and the service worker is skipped unless the URL has `?sw`.
- Debug hooks: `__step(n)`, `__use(toolId, x, z, shift)`, `__closeMenu()`, `__city`.
- URL params `?loc=earth|moon|mars&type=…&size=farm|village|town|mega&fest=none|christmas|halloween|newyear` pick the city. Navy maps: `type=fleet|carrier|sail|harbor`.
- `?q=low|medium|high` forces a graphics tier (otherwise `detectTier()` in core.js picks one). `?fps` shows a frame-rate readout.
- Performance knobs live in `QUALITY_TIERS` in core.js. Use those rather than `IS_TOUCH` for anything that costs frame time.
