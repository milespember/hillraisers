# Updating San Francisco in Hill Raisers

Run these commands from the extracted game source. The game includes its own fork of the city runtime. The separate [Ride Around SF repository](https://github.com/asadbekdev/ride-around-sf) is the clean reference. Use Git, Python 3.9+, Node 24 and pnpm 11. For the browser checks, set CHROME_PATH to a local Chrome executable or install Playwright Chromium.

## 1. Stage a revision

```sh
python3 tools/update-city.py ../sf-next
cd ../sf-next
```

This fetches the public repository, compares its default branch with the exact SHA recorded in `city.lock.json`, and writes a new sibling directory. It requires a descendant revision. The current game, original checkout and running server stay intact. The merge uses `git merge-file` for overlapping text edits and compares every upstream public asset byte for byte. The output includes the original city files and all the motorcycle game code.

For a local clone, pass `--repo ../ride-around-sf --fetch`. Omit `--fetch` for offline use. Pass `--ref <full-commit>` to reproduce a particular available revision. A repeat on the same commit should report zero upstream changes. To check that local fixes will survive a fresh import, try `python3 tools/update-city.py ../sf-rehearsal --repo ../ride-around-sf --ref <locked-sha>`. Use a new destination. Confirm that the script exits successfully, the conflict list is empty and the staged game contains the correction tables, worker changes and regression tests. Resolve any local edits to upstream public files even when the Git diff is empty.

Read `city-sync.json` first. Inspect merged files, dependencies, new features, data licences, map graph IDs and any changes to the upstream pipeline or Vite configuration. Game-specific menus and packaging stay local. The motorcycle app keeps its own inputs, crew, dispatch, traffic and sound. Passenger taxi controls and fares are excluded. The imported `public/icon.svg` and `public/icon.png` belong to the clean map. Keep the game's dirt-bike favicons in `public/bay/dirtbike.svg` and `public/bay/dirtbike.png`, and check both links in `index.html`. The upstream phone UI is disabled to avoid overriding T and the motorcycle HUD.

If the tool reports conflicts, keep the old lock. Compare each named file with its old and new upstream versions, then save the complete resolved version under the same relative path in a separate directory. From the original source directory, rerun with a fresh destination, the same target SHA and `--resolutions ../reviewed`. For an unresolved upstream public asset, reconcile the local changes outside that file so the upstream bytes stay identical. An interrupted or conflicted stage is unsuitable for release.

## 2. Recompute and test

```sh
pnpm install --frozen-lockfile
export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
pnpm run city:fit
pnpm run city:check
pnpm run radio:check
```

Use the same two city commands after changing geometry, traffic, terrain, tiles or vehicle sizes, even if there is no new Git revision. The fit uses the actual tile decoder, ground and car builders. It writes sparse corrections to `tools/city-fit.json` and `tools/footbridge-fit.json` and saves the measurements in `city-audit.json`. All world positions use the game's X and Z coordinates in metres. The source terrain and object files in `public` stay unchanged.

- **Streets.** Sample opposite sides about every three metres on eligible streets. Avoid junctions, water, tunnels and bridge decks. Limit side slope with a shared four-metre height grid. Check the halves of severely banked triangles and the kerb lanes separately. Compare extra points halfway between fit stations and inspect the worst remaining sites. A slope of 0.08 is an 8% grade across the street, not eight degrees.
- **Buildings.** Sample supported exterior wall edges at intervals up to 1.5 metres, including across tile boundaries. Extend a low foundation into the ground without moving the roof. Exclude raised sections, roof-only records and special landmark replacements. The report measures foundation clearance. It cannot certify every rendered balcony, stair or doorway.
- **Cars.** Fit four tyre contacts, apply limited wheel travel, and bake poses crossing tile boundaries. Try small lateral parking corrections. Omit a space from the render and collision lists together when it still lacks support or exceeds the tilt or twist limits. The scan covers the procedural kerb fleet before bus-stop and gameplay reservations. Traffic uses live contact sampling, with separate paths for decks and articulated vehicles.
- **Other objects.** The scenery test compares visible fixture bases with rendered ground triangles and checks posts and signs. The environment test checks starting locations, crew height and ramp vertices.

The check reruns the fit without writing. It must reproduce both correction tables and the audit report. It then type-checks, builds, decodes every production tile, compares original arrays and extra correction arrays, and serves the build on a temporary loopback port. Chrome checks contact on steep roads, course connectivity, launches, scenery, intro playback, replay and skipping. Logs and screenshots stay in the temporary directory printed at startup. Run `pnpm run city:audit` for the deterministic scan alone, or `python3 tools/city-playtest.py city-drive scenery` for selected browser checks after a build.

For title or camera changes, run `python3 tools/city-playtest.py titles opening flyover`. The first check samples the title at five window sizes, then tries reduced motion and skipping to the menu. The opening check records the title animation and all three mode previews, verifies the action, music and captions and tests replay. The flyover check samples the bay underneath the title on a cold start and a replay. Run `WEBGL=1 python3 tools/city-playtest.py flyover` for the fallback renderer and delayed city loading.

For intro changes, keep the camera cuts and radio start times together in `src/opening.js`. The four Hooligan lines in `public/bay/crew/intro.wav` use speaker IDs, offsets, lengths and captions from `src/introLines.json`. Run `node voice-bank-test.mjs` to check the timings, audio levels, speaker order and dialogue. Run `COMPACT=1 python3 tools/city-playtest.py opening` to repeat the opening at 1024 × 576. On Howard Street, check the green guide and watch Ace, Jax and Rider lift their front wheels. The crew should have the street to themselves until the cut to 1st Street. Check that both cruisers enter the turn with lights and sirens, take separate lanes and stay behind the crew. In the jump demo, check that the clean landing appears only after touchdown. Skip during a line, replay with voice volume at zero and check that no demo score, pursuit or route reaches the live ride.

Check device support and music after changing startup. Run `python3 tools/city-playtest.py devices radio titles` on the compiled game. The notice in `index.html` and `src/entry.js` must load before the city, title art and audio. Test a phone, a tablet, a desktop-mode iPad and a touchscreen computer. Verify the 1024 × 576 minimum and 3:2 aspect ratio, and that reducing the window stops the clock and clears held inputs. Enlarging it should restore a paused ride. Check that an intro music pause does not disable Bay FM on the road and that an in-ride pause and master mute survive a restart.

After changing the mode picker, run `python3 tools/city-playtest.py crew-map night` to check all 18 starts, filtering, keyboard selection, double-click, screen fit and returning to a flipped start. The separate M map still offers both modes. Run `python3 tools/city-playtest.py menus drive-ui bridge` against the new build. Review the saved frames at the minimum window size, the 3:2 boundary and wider desktop sizes. The menu test checks input focus, Settings, unobstructed Back controls, track key labels, the trial countdown across pause and resume, and reduced motion. It also visits the map, all three modes and the crew recap. The other two tests cover radio interactions and a complete bridge trial with results and retry. Keep animations in `src/interface.css` and `src/interface.js` independent of input handling. Drive the start lights from the trial clock in `src/bay.js` so that pauses and retries stay in sync.

The standard run also checks trial gates and crew recovery. Run `python3 tools/city-playtest.py gate-fit backout` to repeat just these tests. The gate check measures approach and crossing angles on each course, tries six types of crossing per gate and verifies the post heights at eight bends. Inspect the Lombard and Lincoln frames after a graph update. The crew check puts a stopped vehicle in each rider’s path, then tests pedestrians, moving traffic, occupied space behind the rider and a new obstruction during reverse.

### Rider, crew reactions and distances

Run `node voice-bank-test.mjs` and `python3 tools/city-playtest.py impact crew-life banter helmet`. Each voice bank uses its own cue offsets, stored in seconds. Replace audio and caption as a pair, and preserve the speaker ID and line key if a recording changes length. The collision check places a traffic solid in the front wheel path, verifies one car-specific line per knockdown, then checks an unrelated impact. Keep all lines and captions clean. Keep dispatch factual and reserve jokes for the crew. Only the bridge sequence has spoken lines. Check the actual cuts and the transitions into both solo demos. Remove replaced takes from the shipped WAV, including gaps between offsets.

Keep source coordinates, stored ride distances and stunt thresholds in metres. Convert UI distances in `src/units.js` and use the same interval for each map scale label and its line. Check that a 20-metre wheelie displays 66 ft and a 300-metre challenge displays 984 ft. The existing browser storage prefix keeps records and lighting preferences across the title change.

### Intro audio and lighting

Use `python3 tools/city-playtest.py night opening titles menus map-ui` to test the production build. The night check starts on the cover, checks that the engine stays silent on MP Games and revs over the game title, skips it, opens the picker and checks the default afternoon lighting after a reload. It checks that **1** only regroups during play and **2** leaves the demo running, changes lighting while paused, retries and checks mute. The opening check samples the separate city mixer across all three demonstrations. The camera holds a single afternoon lighting preset throughout Free Roam. Nova reacts on the close shot of the patrols. Ace delivers the jail line as the camera cuts back to the crew. Leave the police scanner for live rides. Keep the city mixer in `src/features/sound/index.ts` quiet until a ride and gate shoreline, foliage, rain and bird cues independently in `src/bay.js`. Keep the rev local in `public/bay/rev.wav`.

The saved lighting indices in `src/rideOptions.js` are independent of the visual order. Append new entries to keep old saves valid. To refresh the previews after city, fog or lighting changes, run `python3 tools/city-playtest.py previews` against a built game. It uses the same location and camera for every hour. Check the images in the printed directory for an unobstructed bridge, completed loads and distinct skies. For the Mac build, set `SHOTS` to that directory and run the following from the source root.

```sh
for shot in "$SHOTS"/sky-*.jpg
do
  file=${shot##*/sky-}
  sips -Z 480 --setProperty formatOptions 88 "$shot" --out "public/bay/light/$file"
done
npm run build
python3 tools/city-playtest.py night titles menus map-ui
```

Keep the same preset names and file paths across the start map, course preview and Settings. The production verifier compares every packaged preview, the ident and the rev against the source files.

### Hill courses and selectable crew starts

After rebuilding, run the following checks against the new city. Each one saves its frames and log in the printed test folder.

```sh
python3 tools/city-playtest.py parkway hills hill-ride courses gate-fit crew-map map-ui
```

- Keep the original nine entries of `src/trialPaths.json` in order so saved times keep their course IDs. Trace each new path along linked roads and check direction, grade, visible gates, corner exits, ramp approaches and landings. After a graph change, verify node IDs and inspect the parked-car exclusion at the Panorama fork on Twin Peaks. Apply the same exclusion to the parked vehicle mesh and its collider.
- `hills` streams each new course and checks the center every two metres plus the gate and bonus lines. `hill-ride` drives Presidio Run and all four hill races using W, A, S and D. It pauses random traffic to isolate steering, road contact, fixed obstacles and gate timing. Check a separate ride with traffic when tuning medals. The reference rider aims down the center and can miss optional gold targets.
- Lincoln Boulevard runs under two short Presidio Parkway spans. `src/core/lincoln.ts` moves their endpoints onto the banks before both graph construction and the offline fit. `tools/city-scan.js` grades the lower road from the exported deck heights, allows 1.65 m for the girders and blends the four upper approaches into the terrain. The graph and terrain both raise the two spans by 2 m to match the banks. The renderer uses the new roadbed for the underside and the bike leaves the deck at the end of the slab. The freeway fleet has its own lane samples. Check both those heights and the lean angles against each fitted deck in `src/features/freeway/tracks.ts`. If the span check fails on import, inspect the new graph, deck lengths and adjacent links before updating the fit. `parkway` rides both directions on Lincoln and both upper carriageways. Check that each upper crossing enters and exits a deck exactly once and that the bike below stays on its road.
- Append hill starts after placing the city ramps to preserve existing stop numbers and takeoffs. `crew-map` verifies choosing, reversing, searching, cancelling and launching at desktop and compact sizes. Confirm that M during play still navigates without moving the bike.

For a longer ride, run `python3 tools/city-playtest.py bridge crew-recovery formation`. Check the slalom, jumps, missed bonuses, gate reset and transition to the next course. The two crew tests cover a rider crash and formation on the Embarcadero. The production check compares the shipped sound and icon files with the originals. It also replays the diagonal suspension loads of a van on Noriega Street. The browser traffic log records up to ten examples over the tyre thresholds, including individual wheel offsets.

If a synced folder starts renaming asset directories during a rebuild, use a fresh local temporary folder for the build and all of its tests. This keeps the previous installation intact while checking the complete set of city tiles.

```sh
export BAY_BUILD="$(mktemp -d)"
pnpm run check
pnpm exec vite build --outDir "$BAY_BUILD"
node tools/verify-city.mjs "$BAY_BUILD"
python3 tools/city-playtest.py
unset BAY_BUILD
```

For wheelies, run `node wheelie-test.mjs`, `node tricks-test.mjs` and `node voice-bank-test.mjs`. These compare 120 pairs of controlled and uncorrected lifts, check slalom order, scoring and resets, and validate recorded lines against their captions and bank offsets.

After a build, `python3 tools/city-playtest.py wheelie trick crew-life` checks the gauge at five viewport sizes, countersteering, the slalom, a last-second save, losing balance and hearing the retry instructions. It also checks regrouping, rear brake, donuts, airtime and set-downs. The standard run includes `wheelie`.

### Road guidance and meetup checks

Run `node meet-route-test.mjs` and `python3 tools/city-playtest.py road-guide meetup formation`. Inspect the first-person shots as well as the numbers. A valid mesh behind the bike can look like a missing route.

- Run the start sweep after any street import. Verify that all 18 default starts put visible chevrons ahead and that each sample follows the exposed pavement or bridge. Repeat the waterfront selection and check the two bridge approaches and Twin Peaks. Keep Golden Gate facing the city and check the Bryant ramp leads toward the island. Verify the tunnel edge IDs in `passage()` against the new graph before changing either endpoint.
- `src/meetRoute.js` searches connected roads in riding order. Check that the first junction is reachable without an immediate reversal, that the ring is on a real street intersection and that its timer uses riding distance. The bridge transfer and mapped dead ends have explicit fallbacks.
- Keep route progress independent of map previews and HUD look-ahead. `src/roadGuide.js` follows the selected legs through junctions and rebuilds only the visible strip. The road test follows 46 samples through a turn, departs the route, checks for a new path to the same pin, then checks the line under full heat. Test **H**, clearing an orange pin, a Free Roam pin and leaving the ride. The meetup timer and scoring pause during pursuit. The road guide remains visible.

For changes to police response or road connections, run `node heat-test.mjs`, `node spotter-test.mjs`, `node pursuit-test.mjs` and `node cutoff-test.mjs`. After building, run `python3 tools/city-playtest.py patrols survival escape helmet intercom road-guide`. The patrol test earns a call by doing donuts in a wide lane, then transfers the pending dispatch to each of the 14 starts and steps live traffic. Check the first unit, sighting, closest distance and HUD markers. The survival test places the bike beyond sight after contact to verify that the last known position stays fixed. It checks the falling meter, residual heat, the three-unit response, and capture. The helmet test records passes and cutoffs. Compare the screenshots and logs in the printed folder. Keep dispatch, visual contact and search separate when tuning `src/heat.js` and `src/bay.js`.

The radio check includes `node cutoff-test.mjs` for passing, lane clearance, obstructions and a turn that breaks the intercept. After a build, `python3 tools/city-playtest.py helmet meetup` checks the HUD, heat, opening voice, approach instructions and real patrols on city streets. The exact maneuvers vary with live traffic. Look for the `Moves` entry in the helmet log and review the frames alongside it.

Keep the five local voice banks in `public/bay/crew/live*.wav` paired with `src/airwaves.json`. Append new mono 22,050 Hz 16-bit clips without moving older cues. Store each start time and duration in seconds alongside its caption. For older takes below 12, keep the matching caption with its range in `src/crewLines.json`. Use `src/calls.js` to assign variations and link replies to specific takes. Keep changing street names and other unspoken hints separate from the transcript. Check the regroup key in the popup and in crew history. Keep the original voice sessions outside the game folder.

After a voice change, run `node voice-bank-test.mjs` and `node spotter-test.mjs`, rebuild and run `python3 tools/city-playtest.py banter intercom crew-life`. Check the playback order and speaker labels, interrupted replies, volume controls and the score when a wheelie starts a chase. For the complete radio suite, use `npm run radio:check` after building.

The radio check replays fixed pursuit situations and drives the compiled game in Chrome. It covers directional calls, dispatch and contact changes, uninterrupted wheelies, regrouping, voice playback and pause, captions, arrest and sideshows. If a future change touches rider input, keep scanner updates automatic. No action is needed to answer a call.

Compare the report with the last accepted revision. Review any larger outliers, changes in sample counts or new omissions. The numerical tolerances in the scanner and browser tests are game tuning choices. Live traffic varies by run. Check the images as well as the totals. Add newly reported locations to `city-drive-test.cjs` before fixing them.

### Pedestrian bridges and rider clearance

Run this pass on every city import. A short section crossing the road can start and end on a sidewalk, even when the source describes an elevated walkway. The sampled ground values in the bridge export and a deck's center height alone cannot establish how much space is left for traffic.

1. **Keep a reproducible baseline.** Save the old build, its lock file and the original street-level view. Record the street, location in world metres, direction of travel and how the problem looks in helmet view. Start a new stage from the game source with `tools/update-city.py`. Keep the clean Git checkout separate. If a merge touches `src/features/bridges/roads.ts`, check the deck cross sections, supports and guard data against the decoder in `walkways.ts`.
2. **Recompute from the source assets.** The city fit reads `public/bridges/bridges.bin`, `public/world/graph.bin` and the ground tiles. `tools/footbridge-scan.js` uses the game's pedestrian section decoder and the corrected height grid. It checks both triangles of each underside out to the 10 cm side lips, allowing 55 cm of slab depth or 35 cm on stairs. Sample spacing is at most 30 cm. Test road and service pavement within 35 cm of the width bounds of a rideable ground-level street. Compare against the higher of the wheel surface and pavement. This check covers pedestrian structures over surface streets. Vehicle bridges, tunnels, roof overhangs and elevated freeway lanes need separate inspection.
3. **Decide what to remove.** The game clearance target is the larger of 4.2 m and the tallest fleet vehicle plus 55 cm rounded up to a tenth of a metre. This is a gameplay setting. Reject a low span at any sampled lane position. Retire adjoining pieces sharing a raised endpoint within 75 cm to avoid suspended stairs. Keep high crossings, but check each generated post at its center and around a 40 cm radius for traffic conflicts. Review the connected pieces and supports visually. For long unsupported spans or a useful crossing that must remain, redesign the approaches and supports together and rerun the scan.
4. **Apply once and verify.** The worker reads the generated `tools/footbridge-fit.json` before emitting any concrete, fence, collision rail, post or rideable floor. Keys use both endpoints and the point count because a new export can reorder rows. The table is rebuilt every time. Keep it with `tools/city-fit.json`, `city.lock.json` and `city-audit.json`. Never hand-edit the upstream binary. The fit checks remaining undersides again at 22 cm spacing and records counts, the minimum gap, coordinates, street names and reasons in `city-audit.json` under `footbridges`. Negative gaps indicate a deck entering the street surface. A failed minimum, duplicate key or sudden loss of crossings calls for reviewing the export and inspecting the site before release.
5. **Reproduce in play.** The default city check includes `clearance-test.cjs`. It compares every exported walkway floor segment with the loaded game, looks for remaining posts at rejected locations, and checks three wheel paths at nine sites. The bike then rides across each site with passing traffic isolated. Fixed scenery and bridge guards remain active. Screenshots capture live traffic before the controlled ride. Add a named street and coordinates to the test when a new defect is reported. Preserve the earlier sites as regressions.

To compare with a previous release, keep that release running at the address below and run the following commands from the newly built source. Use a fresh folder for each baseline. The baseline flag only captures pictures of the older build. The candidate run starts an independent server and enforces the checks.

```sh
export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir ../footbridge-before
capture="$PWD/clearance-test.cjs"
(cd ../footbridge-before && BASELINE=1 GAME_URL=http://127.0.0.1:8642/ node "$capture")
python3 tools/city-playtest.py clearance
python3 tools/city-compare.py --clearance ../footbridge-before /path/to/candidate-test-directory ../footbridges.html
```

Use the directory printed by the candidate run. Drag the divider through the center of the road. Check for low rails at both kerbs, dangling ends, posts in bus lanes, unexpected wheel lift, and changes to neighboring crossings. Save the report and comparison with the release. The targeted browser checks supplement the full `city:check` and `radio:check` sequence above.

## 3. Package and retain a rollback

```sh
python3 tools/bundle.py "../Hill Raisers SF - candidate"
```

This verifies the compiled files again and creates a new Mac launcher directory. Stop the previous local launcher before opening the candidate so a server already running on port 8642 cannot take priority. Keep the previous source and game until the new build passes. Archive the accepted source with its lock, sync report, audit, correction table and scripts. Exclude node_modules and dist. Use that accepted source as the starting point next time.

## Compare two builds visually

The report generator accepts the two screenshot directories created by the driving test. With the previous game served on port 8642, run the following from the new source. Change the last command to use the candidate log directory printed by the browser tests.

```sh
mkdir -p ../sf-before
(cd ../sf-before && BASELINE=1 GAME_URL=http://127.0.0.1:8642/ node ../sf-next/city-drive-test.cjs)
pnpm run city:drive city-drive
python3 tools/city-compare.py ../sf-before /path/to/candidate-test-directory ../comparison.html
```

The standalone HTML embeds all images. The slider compares actual releases. The numeric table compares raw and corrected geometry for the current pinned city data. The baseline option relaxes contact thresholds only while collecting the previous version's screenshots.
