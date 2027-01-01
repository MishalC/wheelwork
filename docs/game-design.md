# Bhoomi · Game design specification and roadmap

**Status** Proposed direction for future development. The starting point is [59793cd](https://github.com/MishalC/wheelwork/commit/59793cd). See the [player guide](../README.md) for features available today. Phases 1 and 2 have playable implementations. Later milestones are proposed. The order expresses priorities, with no release dates attached.

## The player experience

A player should be able to sit at a wheel, notice the clay beginning to drag under one finger, wet that hand and finish a cup. Later they should be able to recognize that same cup on the drying rack, hear it ring after firing and decide whether to keep it, give it to a customer or make five more like it.

**Zen mode stays available from the start.** Give players unrestricted access to the creative tools, materials and studio without money, objectives, timers or scoring. Keep physical consequences, undo and the option to start again. Learn adds optional guidance. Challenges and Career add goals only when the player chooses them.

## Current foundation

| Area | Already in the game | Starting files |
|---|---|---|
| Water and audio | Individual dips, sponge transfers and synthesized workshop sounds | [water.js](../water.js), [sound.js](../sound.js) |
| Throwing | Weighted lump, centering, volume-preserving pulls, uneven walls, sagging, tearing and collapse | [clay.js](../clay.js), [throwing.js](../throwing.js) |
| Touch and feel | Independent hand moisture, temporary slip tracks, adaptive resistance and rumble on supported devices | [moisture.js](../moisture.js), [rumble.js](../rumble.js), [controller.js](../controller.js), [tablet.js](../tablet.js) |
| Making | Local painting, ribbing and carving, wire cutting, splitting, trimming, joining, handles, spouts and lids | [surface.js](../surface.js), [finish.js](../finish.js), [parts.js](../parts.js), [lid.js](../lid.js) |
| Finishing | Glaze dipping, one simulated firing with crack risk, shrinkage, lid fit and pour tests | [kiln.js](../kiln.js), [pour.js](../pour.js) |
| Studio and teaching | Three.js wheel, interactive shelves, browser-local saves, GLB export, five lessons and ghost outlines | [studio.js](../studio.js), [shelves.js](../shelves.js), [updates.js](../updates.js), [lessons.js](../lessons.js), [target.js](../target.js) |

## 1. Sound, water bowl and sponge

**First playable improvement.** Let a player hear the difference between wet and dry contact, dip one hand and sponge excess water from the clay without leaving the wheel.

- Put a visible bowl and sponge within reach of the wheel. Keep the existing quick refill for both hands. Offer a separate hold-and-choose action for left hand, right hand or sponge. Show the choice before applying water and let the player cancel.
- Track water on each hand, water in the sponge and moisture in the clay separately. A dry sponge absorbs water until full. Squeezing it over the bowl restores capacity. A loaded sponge can dampen or clean the surface. Show when the sponge stops absorbing.
- Drive motor pitch from actual RPM, including coast-down. Blend wet squelch into dry friction using each hand’s moisture, pressure and motion. Release contact sounds when the hand lifts. Keep dry drag distinct from the existing thin-wall taps.
- Add water drops and splashes, carving scrapes, trimming curls, kiln crackle, cooling ticks and a tap-to-ring interaction for fired pieces. Let shape and cracks influence resonance. Use original or licensed sounds and document their sources.
- Start audio after a player gesture. Provide separate levels for wheel, contact and ambience, plus mute. Stop sustained sounds and feedback on pause, disconnect or loss of focus.

**Acceptance check.** Work the left hand until it drags. Dip just that hand and confirm its readout, sound, surface trail and trigger recover while the right hand stays unchanged. Saturate a sponge, squeeze it and verify it absorbs again. Repeat with audio muted and without a controller.

## 2. Clay deformation, recovery and making techniques

**Implementation status.** The wheel supports localized dents and tears, signed stretch and compression history, salvage cuts, reclaim, pinch pots, two stamps, chatter, sgraffito, procedural marbling and three jar collar profiles. [Surface sampling](../surface.js), [precision painting](../ink.js) and [recovery](../recovery.js) share the editable clay state. See the [player guide](../README.md#techniques-and-recovery).

**Remaining work.** The main pull still raises full rings. Reclaim is a three-step batch process. Custom stamp artwork, fully modeled clay blending and locking galleries remain open. Slab construction and noncircular coils still need free-form geometry.

### Local failure and clay history

Extend the current ring model and angular tool marks so pressure can change the actual wall at a particular angle. Use the same local thickness for rendering, haptics, failure and later firing.

- At rest, pressing one spot leaves a local dent. As the wheel turns, the affected arc grows with actual rotation. Sudden pressure changes or sideways movements can knock the rim out of round.
- Track stretching and compression by region. Repeated stretching weakens a spot. Compression changes how the next pass responds. Give a visible or tactile warning before failure where possible.
- Show a torn lip or opening where the wall fails. Preserve the opposite wall. Let players inspect the damage, undo, trim below the damage when feasible, or reclaim the piece.
- Collect unfired offcuts and failed clay for crushing, soaking and kneading. Track recoverable clay mass separately from water. Keep fired fragments out of the wet reclaim supply. Preview the amount recovered before consuming a piece.

**Acceptance check.** Dent a stopped pot, rotate it half a turn and see the dent travel with the clay. Tear a thin patch and verify its location after save and reload. Compare equal pulls on fresh and repeatedly stretched clay. Account for the mass of the pot, offcuts and reclaim exactly once, including after undo.

### Technique expansion

Introduce surface techniques alongside local deformation. Schedule free-form hand building separately if the wheel geometry cannot represent the required shapes.

| Technique | Player action | Observable result |
|---|---|---|
| Chattering | Vary tool bounce, contact angle and RPM | Repeated cuts change spacing with rotation and bounce rate |
| Sgraffito | Coat the body with contrasting slip and scratch through it | Shallow cuts reveal the clay underneath. Deeper cuts remove body material |
| Marbling | Combine different clay colors and wedge or stretch them | Veins follow deformation and appear through cut surfaces |
| Stamping | Press a patterned stamp or custom maker’s mark | A local impression keeps its orientation and pressure-dependent depth |
| Pinch pots | Pinch and rotate a small ball by hand | Local squeezes open the cavity and thin the wall without powered rotation |
| Coil building | Lay successive coils, score, slip and blend seams | Unblended ridges remain visible and weak joints can separate |
| Slab construction | Roll, cut and join flat panels | Angular vessels retain corners and seams through drying |
| Lidded jars | Throw matching galleries and collars with different locking profiles | Clearance, engagement and fired shrinkage determine whether the lid seats, locks or binds |

**Acceptance check.** Save and reopen a sample of each supported technique. Verify the marks survive turning, drying, firing and export. A stopped wheel must never turn a single stamp or scratch into a full band.

### Hand-building sequence

The startup screen offers wheel throwing and coil building. [Coil building](../coils.js) uses a prepared base and up to ten circular layers. Each stage records pressure or coverage. Steering controls layer radius. The finished wall retains its ridges and seam strengths through painting, shelf storage and kiln simulation. Continue restores completed layers from local storage. Freehand rope paths and individual breaks within a seam remain future work.

Next, build a four-panel planter from rolled slabs. Preserve the corners and test vertical joints. Both modes should share painting, glazing, firing and shelves with Throwing. Show each mode on the startup screen once it is playable.

## 3. A connected 3D workshop

Build a cozy room around the existing wheel and collection. Players should recognize their own work from across the studio.

| Station | What happens there |
|---|---|
| Wheel and tool table | Throw, decorate, trim, wet hands and reach for tools |
| Workbench | Build by hand, join pieces and attach handles or spouts |
| Drying rack | Inspect moisture, turn pieces and choose when to trim |
| Glaze buckets | Examine fired samples, choose a finish and dip the piece |
| Kiln | Load work, manage the firing and inspect cooled results |
| Wooden shelves | Display, rotate, inspect, test and export completed work |

Use controller station selection, direct touch targets and keyboard navigation. Keep a quick route back to the wheel. Preserve the current piece and camera when changing stations. Offer reduced camera motion. Add natural sunlight, changing weather and ambient sound. Keep weather cosmetic initially so a visual change cannot ruin a pot.

**Acceptance check.** Move a named teapot from the wheel through every relevant station using only the controller, then repeat using touch. Confirm the same shape, attachments and decoration appear throughout. Profile the populated room on laptop and iPad, loading detailed meshes only where needed.

## 4. Drying, bisque and glaze firing

**Proposed lifecycle**

Wet clay → leather hard → trimming and assembly → bone dry → bisque firing → glazing → glaze firing → finished ceramic

| Stage | Choice and consequence |
|---|---|
| Wet | Throw or build. Uneven thickness and excess water affect drying |
| Leather hard | Trim the foot, carve, score and attach. Joining pieces at very different moisture levels increases seam stress |
| Bone dry | Inspect for drying cracks and residual dampness. Explain the risk of heating a damp piece |
| Bisque | Manage heating, hold and cooling. Surviving pieces become porous and can accept glaze |
| Glazing | Choose glaze combinations, dip depth and coat count. Wipe the foot before loading |
| Glaze firing | Heat and cool again. Simulate runs, crazing, pinholes, warping, shrinkage and color interactions |
| Finished | Inspect defects, tap for resonance, check lid fit and test pouring |

Track cumulative dimensions across stages. Replace the current single shrinkage calculation when this lifecycle is active. Recalculate lid fit and spout position from the final geometry. Explain likely causes of defects and one adjustment to try next time. Use glaze samples to teach expected outcomes. Store any variation seed so reloading does not reroll a result.

**Acceptance check.** Compare two otherwise identical pots with different wall thickness or drying histories. Show where and why outcomes diverge. Confirm that an older fired piece retains its original size and finish. Allow time advancement in Zen and Learn so nobody has to wait in real time. All kiln settings are game approximations, not instructions for operating a real kiln.

## 5. Optional pottery challenges

Show the brief, allowed assists, scoring criteria and completion point before starting. Keep judging specific to the task. Show measurements and a useful tip after each attempt.

| Original brief | Goal | Judging |
|---|---|---|
| Matching set | Make six cups | Compare height, rim diameter, capacity, weight and profile across the set |
| Tallest vessel | Throw the tallest stable vase from 2 kg | Measure unsupported height after a stated settling period. Account for discarded clay |
| Tea ceremony | Make a functional matching tea set | Check lid retention, clean pour, dribbles, spills, cup capacity and consistency of finish |
| Blind throw | Shape by touch and sound with visual guides hidden | Reveal the target comparison afterward. Offer an accessible alternative when haptics are unavailable |
| The commission | Recreate a requested silhouette | Compare the finished profile with the brief, including shrinkage where applicable |
| Against the clock | Finish a specified piece within a time limit | Count active gameplay time and require the announced minimum quality |

Use symmetry, weight, finish, functionality and material efficiency where the brief calls for them. Recognize creative choices with optional style prompts and player-curated showcases. Avoid penalizing deliberate asymmetry in open-ended work. Keep timers and scores out of Zen.

**Acceptance check.** Replay a saved submission with the same rules and reproduce the score. Identify the least consistent cup in a set. A taller collapsed vase cannot beat a standing one. Pausing or losing focus stops the timer.

## 6. Optional career and shop

Start in a small workshop. Choose a customer brief, estimate materials, make the order, inspect the result and decide whether to deliver, sell or keep it. Use earnings for tools, clay types and studio improvements. Reputation unlocks more complex commissions.

- Reuse challenge measurements for customer requirements. Show tolerances, payout and consequences before the player accepts.
- Track material purchases, reclaimed clay, kiln costs, inventory, earnings and reputation. Make the breakdown understandable at sale time.
- Confirm a sale before removing a displayed item. Retain a catalog record and prevent duplicate payment after reload. Keep practice copies separate from saleable inventory.
- Keep a recovery route after a failed batch. No career purchase or reputation threshold should gate Zen tools.

**Acceptance check.** Complete a first order, sell once, reload and verify the balance and inventory. Recover from a cracked commission without restarting. Switch to Zen and confirm that practice leaves career inventory unchanged.

## Engineering and release expectations

- Keep the Three.js browser game playable on Windows 11 and macOS laptops and on iPad Safari. Prioritize DualSense, with DualShock 4, mouse, keyboard and touch alternatives. Treat adaptive triggers and rumble as capability-dependent.
- Version new save fields. Test migration against existing shelf pieces, split halves, joins, lids and fired pieces. Keep browser-local storage and GLB export working. Explicitly distinguish a new copy from moving an existing piece.
- Test physics with repeatable inputs at different frame rates. Compare mass, damage location, moisture and final dimensions. Profile FPS with full shelves, active sound and wet surfaces.
- Run automated tests and browser checks. Record physical controller and iPad checks separately from emulation. Follow [the release workflow](../AGENTS.md) for each public game release.
- When a feature ships, update the player guide and move verified behavior into the baseline above. Keep unresolved design decisions visible.

## Decisions to settle during prototyping

1. Validate the bowl shortcut on hardware. Hold L1 or, during two-hand throwing, L3. Use L2 and R2 independently.
2. How much asymmetry can the existing ring model represent before a separate hand-building mesh is needed?
3. Should the current single firing remain available as an optional quick finish alongside the full lifecycle?
4. What tolerances, settling periods and economy values feel fair after playtesting?

Start with one cup, one water bowl and a sponge. Validate the contact feedback and moisture changes before building the whole room.
