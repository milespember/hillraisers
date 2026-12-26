# HillRaisers · Camera, traffic and pursuit integration

The two local reviews both started at `b2aa232`. See `07ec536:PULL_REQUEST.md` for camera and performance work and `aaddb96:PULL_REQUEST.md` for vehicle changes and corrections.

- Keep the first branch’s fall and helmet camera, radar marker cache, and empty-cell checks during crew and patrol planning. Potential contacts still use the original ordered collision solver.
- Keep the second branch’s vehicle interactions, lane selection, remounts, crew rail checks, slow-motion clock and patrol corrections. Traffic stays active within the patrol planning range. Freeway queues stop at fixed roadblocks even when a new roadblock appears inside braking distance.
- Preserve the original rider collision shapes, routing costs, pedestrian timing and crew spacing. The pursuit, traffic and recovery behavior changes are intentional.

## Verification

Run the type check, production build and city verification with `npm run build`. Run the Node tests using a version with TypeScript support. The inherited `cutoff-test.mjs` calls a removed `overtake` method.

For browser checks set `GAME_URL` to a local production preview and `CHROME_PATH` to Chrome.

```sh
node actor-grid-test.cjs
node vehicle-regressions-test.cjs
node common-sense-test.cjs
REPLAY_TRAFFIC=1 node common-sense-test.cjs
REPLAY_BRIDGE=1 node common-sense-test.cjs
node crew-containment-test.cjs
node road-physics-test.cjs
REPLAY_FALLS=1 node road-physics-test.cjs
```
