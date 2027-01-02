# Bhoomi

A Three.js pottery wheel for laptops and iPad. Center a wobbling lump, open it and draw up the walls.

Play it at https://bhumi.playmala.workers.dev/ in desktop Chrome or Edge, or in Safari on iPad.

[Game design spec and roadmap](docs/game-design.md) — planned mechanics, priorities and acceptance criteria.

## Play by touch on iPad

Open [Bhoomi with touch controls](https://bhumi.playmala.workers.dev/?touch=1). The regular link also detects touchscreens. **Controls → Touch layout** lets you change the layout. Rotate the iPad to use either orientation.

1. Choose a form and weight. Hold the wobbling lump until centered. Lift your finger and hold again to open it.
2. Drag upward from the base to pull up the wall, inward to narrow it or outward to widen it. For separate hands, rest your thumbs on the inside and outside pads. Slide inward to add pressure and outward to ease off. Move each thumb vertically to change its height. Release pressure when a guide turns red. Finger input uses visual warnings.
3. Adjust the wheel and camera with the sliders. Tap Wet hands when the clay drags. Stop the wheel to draw a unique mark with the brush, rib or carving tool. Tap Outside to work on the inner wall. The pressure slider and secondary action change the stroke.
4. Tap Cut & save. Lock the wire in the green zone and drag down to pull it through. Choose Flip & trim, hold the pot to center again, then trace the foot. You can also position the loop with the sliders and hold the carve button.
5. Save to the shelf in this browser. Choose Glaze & fire, a glaze and Dip pot. Drag the piece down into the bath and back up. Load the kiln and follow the highlighted action. Hold Heat or Vent and slide up for more power or down for less. Release to let it cool.

Saved pieces stay in this browser on this device. Sign in with Google from the start screen or the shelf to also save them to an account and open them on your other devices. Signing in is optional, and the game works offline either way. Without an account, move pots with **Back up all** on the shelf and **Load file** on the other device.

## Run on Windows 11 or macOS

If you have the standalone build, open `Bhoomi.html` directly in Chrome or Edge. No server, sign-in or installation is needed. Click the game and press a controller button. Use the development version below if the browser restricts controller permissions for local files.

### Build from source

Install Node.js 22.12 or newer. In the project folder run `npm ci` and then `npm run dev`. Open the localhost URL printed by Vite in Chrome or Edge. Click in the game and press a button on your controller. The footer switches to gamepad bindings when the browser detects a standard gamepad.

## Choose a studio

Select **Enter fullscreen** on the startup screen or under **Controls**. Press Esc or select **Exit fullscreen** to return. Browsers may require you to re-enter fullscreen after switching tabs.

Choose Wheel throwing or Coil building with the D-pad and Cross. Return with L1 + Options, H or the Bhoomi logo. A coil draft keeps the last completed layers in this browser. Circle leaves the bench and keeps a partial layer for this session.

### Build a coil pot

Start on the prepared clay base. Release both triggers between actions.

| Action | PlayStation controller |
| --- | --- |
| Roll | Squeeze L2 + R2 together. Rock the left stick up and down for speed. Lighter pressure leaves a thicker rope. |
| Score | Hold L2 to scratch the rim and rope. |
| Slip | Hold R2 to wet the scored seam with liquid clay. |
| Stack | Hold R2 and steer the left stick left to narrow or right to flare. Centered holds the same diameter. The bench compares the previous and new coil centerlines. For a vase, flare a few layers and then narrow the neck. |
| Blend | Squeeze L2 + R2 together. Press Cross early to keep a ridge. |
| Inspect or undo | Right stick left/right turns the board. Square undoes the current pass or last completed layer. |
| Decorate | Press Triangle between layers. The stopped wheel opens with Brush selected. Circle opens Trim & save. |

Cross can also skip scoring or slip. Incomplete joins increase the risk of cracking during firing. Complete one to ten layers. Finishing transfers the draft to the wheel and clears the draft slot. Save to the shelf before leaving the page.

With a keyboard, hold Space to work and use A/D to shape. Enter skips, Z undoes and F finishes. On touch, hold the large action button and use a second finger for inward or outward steering.

## Throw a pot

| Action | PlayStation controller | Keyboard |
| --- | --- | --- |
| Center a spinning lump | Match L2 and R2 pressure | Hold A + D |
| Press into the center until a well opens | Hold R2 | Hold D |
| Pinch the wall and pull upward | L2 + R2 and left stick up | A + D + W |
| Move the contact ring without reshaping | Release triggers and move left stick up or down | W / S |
| Narrow with outside pressure | L2 | A |
| Widen with inside pressure | R2 | D |
| Next tool / wet hands | R1 / L1 | T / Space |
| Switch shape / change color | D-pad up/down or left/right | Starting shape menu / swatches |
| Decrease / increase weight | L3 / R3 | Clay menu |
| Decrease / increase wheel speed | Right stick left/right | Left / right arrow |
| Stop or resume the wheel | Cross | X |
| Raise / lower camera | Right stick up/down | Up / down arrow |
| Undo stroke / reset current form | Square / Triangle | Z / R |
| Start or cancel a cut | Circle | F |
| Lock wire height in the green zone | Cross | Space |
| Draw the wire through the foot | Hold L2 + R2 and move the left stick down | Hold S |
| Flip from the name dialog | Triangle | Flip & trim |
| Recenter the inverted pot | Hold both triggers evenly | A + D |
| Move the loop / cut / widen the cut | Left stick ↔ / R2 / add L2 | ← → / D / add A |
| Undo a pass / finish / discard trim | Square / Cross / Circle | Z / F / Esc |
| Save from the name dialog | Cross | Enter |

For a vase, start a steady pull at the foot. At the rim, release both triggers and move the stick down. Repeat with a lighter squeeze. Widen the belly with R2, then move up and narrow the neck with L2. The wall reading is the radial thickness at the gold guide.

Release both triggers once centered. Pressing R2 alone early locks in the remaining wobble. Uneven walls are thinner on one side, increasing the risk of collapse or cracking. With a mouse, hold the lump to center it, release, then hold again until it opens, then release. Drag upward from near the base and hold to raise the walls. Drag sideways toward or away from the center to shape them. Clay swatches change the appearance.

## Optional two-hand throwing

Enable **Controls → Two-hand throwing**. Center and open normally. Once the pot is open with Hands active, hold L1 to place the blue inside guide and R1 to place the gold outside guide. Each stick moves its own hand up and down. L2 presses outward and R2 presses inward. Align the guides, squeeze both triggers and raise both sticks together to pull. Offset their heights to bend the wall.

Release the shoulders for normal camera and wheel controls. In this mode, L3 wets the hands and R3 switches to the rib. Use the Clay menu for weight. The browser remembers the setting locally.

Each hand reads pressure and wall thickness at its own height as the pot turns, including carved areas. Look for millimeters next to L2 and R2. A red guide and a pulse under the pressing hand warn below 5 mm. The pulse speeds up below 3 mm. These are game thresholds. Ease off the indicated trigger and move the hand.

## Shapes and tools

Choose Lump to throw from scratch, or Cup, Bowl, Vase or Plate for an opened starting form. Reset keeps the selected weight. Switching forms starts a new piece and is undoable. The weight selector changes the whole piece in 250 g steps. Lump supports 0.5–5 kg. Each blank has its own upper limit so it fits on the wheel. The simulator assumes a wet density of 1.8 kg per liter. Scaling changes the physical dimensions and resistance while keeping the same proportions.

Once the center is open, use R1 or T to cycle tools. With a tool selected, press Options or I to change sides. Inside starts overhead for open forms and in cutaway for vases. Lower the camera below 65° to see a section of the interior. This display aid disappears when you cut the piece free.

| Tool | L2 or A | R2 or D |
| --- | --- | --- |
| Hands | Narrow | Widen |
| Rib | Straighten the wall across the rib | Straighten and push from the chosen side |
| Brush | Erase | Apply the selected motif |
| Carve | Cut a wide channel | Cut a narrow groove |

Create or P cycles Round, Fine, Wash, Wave, Diamonds and Checks. The first three record smooth paths between samples. Fine draws details and Wash builds translucent layers. A pressure-sensitive pen or trigger controls stroke width. D-pad left/right selects a pigment. The brush, rib and carving tool act only where they touch. Hold still for a full revolution to work a complete band. Stop the wheel with Cross or X for freehand designs. Steer with the left stick or Q/E and W/S, or drag the mouse on the pot. Round gives a plain stroke. Each face keeps its own paint and cuts. Carving takes material away and can cut through. The weight selector represents the starting mass.

### Close-up painting

Select Brush and stop the wheel with Cross or X. At 0 RPM, move the right stick up/down to zoom between 1× and 4× and left/right to turn the pot by hand. R3 resets zoom. Steer with the left stick and hold R2 to paint or L2 to erase. Release both triggers to turn without marking. Press Create to choose Fine. Steering slows at higher magnification.

On keyboard use +/−, J/L and 0. On touch, drag the zoom slider, hold either curved arrow to turn and tap the magnification to reset. Restarting the motor returns the right stick to speed and camera elevation.

## Water bowl and studio sounds

Tap L1 for a quick splash on both hands. Hold it to open the bowl. When throwing with two hands on an open pot, use L3 instead. The bowl beside the wheel shows the active shortcut. You can also select the bowl or press B.

- Hold L2 for the left hand or R2 for the right. Use both together or release early for a partial dip. These dips avoid splash runoff.
- Hold D-pad ↑ to soak the sponge or ↓ to wring it into the bowl. Hold ← to absorb excess water from clay or → to dampen the pot. A full sponge holds 24 percentage points of clay moisture.
- Circle or Escape returns to the wheel. Changes apply as you hold. Back out before dipping to leave everything untouched.
- Keyboard players can hold A and D for hands and use the arrow keys for the sponge. Touch players can hold the matching buttons.

Click, tap or press a keyboard key once to enable browser audio. Adjust wheel, contact and ambience sound or mute in Controls. On the shelf select a fired piece and use **Tap to ring** or Create. All sounds are synthesized in [sound.js](sound.js) with Web Audio oscillators and filtered noise.

## Wheel speed and wet clay

The motor starts at 45 RPM. Adjust it from 0 to 150 RPM and watch the actual speed as the wheel accelerates or coasts. Heavier pieces take longer to respond. Spin to center, open and pull with Hands. Pinch pot also works without power. Other tools work at rest. Spinning spreads their action over more clay. Gravity still acts after it stops.

Hand moisture and clay wetness are separate. The blue fill on Wet hands shows the drier hand. In two-hand mode, read each hand’s moisture beside its wall thickness. Each trigger dries its own hand according to pressure and wheel speed. Below 60% the pressed trigger gradually stiffens and its vibration gets rougher. Brief taps still warn of thin clay. A quick splash restores both hands. Turn Wheel down and Clay up in Controls to isolate contact feedback. Below 25%, the button turns amber and dry fingers start to drag. A pale matte band marks dry contact on the wheel. Wet contact leaves a darker glossy trail. These marks fade over a few seconds and do not change paint or saved designs.

Press L1 (L3 while using independent hands), Space or Wet hands to refill. A splash adds 3.5 percentage points of clay wetness with completely dry hands, rising to 14 points at 60% hand moisture or above. Repeated splashes soften the clay and can weaken the walls. Watch the condition below Wet hands and the red warning ring. When the clay is unstable, slow down, switch to Rib and press a trigger to take off excess water. Narrow a thin area with L2. Undo gives an unstable piece four seconds to recover before it can start sagging again.

High pressure held in one place makes the wall lean and fold. Release when the ring goes red or move along the wall. A severely slumped wall, a fold or a breakthrough ends the throw. Use Square or Z to undo, or Triangle or R to start over.

## Techniques and recovery

Select **More** with L1 + Create or M. Use the D-pad to choose and Cross to apply. R1 returns to Hands from a special tool.

- **Pinch pot** stops the wheel. Squeeze L2 + R2 (A + D) to open a lump. Release, then pinch at different heights. Move the left stick sideways or use Q/E to turn it by hand.
- **Stamp** uses L2 for a diamond or R2 for a circle. Squeeze for depth and release between impressions.
- **Chatter** cuts with R2. L2 increases bounce rate and angles the cut. Higher RPM spreads the cuts apart.
- **Sgraffito** lays colored slip with L2. Light R2 pressure scratches through the color. Deeper pressure cuts clay.
- **Marble** folds cream-colored veins through the clay. Apply again to change the fold. Cuts reveal different layers.
- **Lidded jars** use Throw lid on an unfired shelf piece. D-pad up/down cycles straight, tapered and beaded collars. Check clearance after glazing and firing.

Stopped Hands dent a local patch. On a moving wheel, local marks travel with the clay while the main pull still raises rings. Repeated stretch weakens a patch. A rib pass firms it. If a wall tears, turn the left stick sideways, drag or press Q/E to inspect. Reloading the same tab keeps a failed piece and one undo when session storage is available.

**Recover** (Circle or F) previews the grams you can keep by trimming below local damage. Low cuts, folds and slumps may leave too little to save. Undo restores the original tear and removes the loose offcut. Saving a wire cut or foot trim also collects shavings. Open More to crush, soak, then knead loose scraps or a failed wheel piece. The last step clears wheel undo and deposits the batch in this browser. Water never increases the gram count. Replace the current piece with reclaimed clay in 250 g increments, starting at 500 g. Shelf copies carry no loose scraps. Fired pieces cannot be reclaimed.

## Cutting and saving

Once the center is open, select Cut & save. The wheel coasts to a stop. The wire moves up and down. Press Cross or Space in the green zone to lock a low cut. A high cut leaves less clay in the floor. Tension the wire with both triggers and pull the left stick toward you, or hold S or the on-screen button. Release to pause. Use Circle or Back to wheel to cancel. After the cut, enter a name or accept the default and save to the shelf.

To make two pieces, choose **Split body** before locking the wire. Press Square or B, then use the left stick vertically, the arrow keys or the slider to move the guide. The upper height includes a new slab of clay to close the bottom. Lock the height and pull the wire as usual. Choose **Save both** to put two separate pieces on the shelf. Each can be glazed, fired and exported independently.

### Rework either half

With Hands selected, press Options to open the shelf. Choose an unfired piece with D-pad up or down and press Triangle, or select **Rework on wheel**. The wheel starts at 45 RPM. Match L2 and R2 to bring the mounting offset to zero, then release both. This aligns the foot without removing unevenness in the original clay. On touch, hold the piece to center it.

Reshape with the usual throwing controls. Press Circle for **Trim & save**. The piece is already detached, so you can skip the wire. Press Triangle to flip, center again with both triggers, then release. Move the loop with the left stick and cut with R2. L2 widens the cut. Press Cross to finish and Cross again to save a new copy. Both original pieces remain on the shelf.

To trim, choose Flip & trim before saving. Match trigger pressure to center the foot, then release both triggers. Move the left stick horizontally for radius and vertically for angle. R3 or X stops or restarts the wheel for local cuts. Cut a shallow recess from the center outward. Lift the loop to skip a ring and bevel the outside edge. Watch the floor thickness at the loop. Cutting through blocks finishing until you undo or discard the trim. The counter estimates wet weight from clay volume and density. Removed grams count the current trimming session, excluding the wire cut and water loss.

Open **Shelf** to see the collection on wooden shelves. Select a piece with the D-pad, arrow keys, a click or a tap. Drag across a pot or move the right stick sideways to turn it. Use the arrows below the shelves to see more. The gold nameplate marks the piece that the actions below will affect. Display sizes adjust to fit each space. Check the height in the details for actual dimensions. Turning a pot does not edit its saved shape.

Shelf entries include a preview, paint, clay body, mass, wetness and deformed shape. They are stored in IndexedDB for this browser profile and site, which has far more room than the 5 MB earlier versions could use. Pots from those versions move across the first time the shelf opens. Clearing site data or ending a private browsing session can remove them, and Safari can clear a site that has not been opened for a week, so keep a backup. **Back up all** saves the whole shelf to one file. **Load file** adds the pots in it and skips any already there. Open copy restores an editable piece to the stopped wheel. **Export**, on the shelf and beside Save to shelf, offers USDZ for iPad and iPhone, GLB for 3D programs, STL in millimeters for printing, a PNG picture and a backup file. On a tablet it opens the share sheet. Elsewhere it downloads. Only the backup file loads back in as an editable pot.

## Make handles and spouts

Finish throwing, trimming and any body joins first. Save the pot. On the shelf, highlight an unfired piece with the D-pad and press L1 or select **Handle / spout**. The studio works on a copy.

- L1 or R1 switches between a handle and a hollow spout. Move the left stick sideways for reach and vertically for rise. The right stick controls bend and placement. L2 thins the clay and R2 thickens it.
- Press Cross to separate the attachment from the pot. Use R2 at about 60% to score the vessel, score the attachment and apply slip. Release after each step. Match L2 and R2 and pull the left stick down to seat the part. Release, then use R2 for the rib pass.
- Inspect the bond, then press Cross to save. Square returns to shaping and Circle cancels. Mouse and touch players can use the sliders and hold button.
- To make a teapot, reopen the handled copy and add the spout. One part of each kind fits on opposite sides. Each can be reshaped and reattached. Weak joints can crack in the kiln. Attachments receive glaze and export as separate meshes in the same GLB. The spout has a hollow bore.

## Learn from a lump

Choose Learn, or press Create with Hands active. D-pad left/right browses Pot, Vase, Plate, Teapot and Cup. Up/down scrolls the instructions. Circle closes the guide without changing your work. Cross starts a fresh lump with live hints based on your wall profile. Open Learn again and press Square to stop coaching without losing the piece. These are suggested shapes, so you can cut and save at any time.

The dashed navy outline is the target body, scaled to your clay weight. After opening, the match percentage compares height and outer radii. Follow the arrow to lift, widen or narrow. It indicates direction, not the distance to move. A teapot is judged before attachments. Press Triangle in Learn or uncheck Ghost outline to hide it, then close the guide to resume.

## Throw a jar or teapot lid

Choose an unfired pot on the shelf and press L2. Match L2 and R2 to center the lid blank on its own wheel. Release, then use R2 to widen and L2 to narrow the locating collar. Left stick up/down changes dome height, left/right shapes the knob and right stick up/down adjusts collar depth. Touch players can hold Center and use the four sliders. Try a 9–12 mm collar depth. The pot opening shows its inside diameter (Ø) and radius. Match Your collar to Target collar, the diameter of the ring that sits inside the neck. This target changes with depth and collar profile. The triggers slow down near the target. Look for the green fit message. Square restarts, Circle cancels and Cross saves a separate copy.

Fire the copy to see its fit. Both pieces shrink 10% in this game. Each glaze coat uses another 0.4 mm of diametral clearance at the seating edges. The model estimates when the lid slips from its depth, clearance, rim overlap and top height. A tight collar rides above the mouth. A very small lid can drop inside. Once uncovered, water can spill over the rim. Refill resets the test. Open the unfired copy to throw a replacement.

## Test a pour

On the shelf, choose an uncracked fired pot with a spout. Press R2 or select **Pour test**. Move the left stick right to tip, left to return, and release to hold an angle. Q/E and the tilt slider also work. Cross refills and Circle returns to the shelf. The test uses your handmade lid or supplies a temporary vented lid and starts at 75% of estimated cavity capacity. It leaves your saved piece unchanged.

Try a shallow tilt and increase it slowly. The simulation estimates the horizontal water level inside the tilted pot, flow over the spout crest, and separation at the lip. Reach, rise, bend, mount and bore all matter. Compare clean and dribbled millilitres. The test approximates steady flow and ignores sloshing and leaks.

## Pull past the old limit

Release the triggers at the rim, lower your hands and pull again. Resistance builds below 8 mm. Below 5 mm, supported controllers pulse while you press. Below 3 mm the wall can wobble and tear near 1.5 mm, sooner with wet clay or heavy pressure. Broad or top-heavy forms may slump first. Square undoes a failed stroke.
- Copies with attachments stay off the throwing wheel. Rework the original if you want to change the body.

## Join two unfired halves

Open the shelf with Options while using Hands. Use D-pad up or down to highlight a split piece, press R1, then highlight the opposite half and press R1 again. You can also use the Join buttons. Select the same clay body and scale. If the edges differ too much, reshape the lower rim first. The temporary upper base comes off automatically.

1. Hold R2 near 60% while the wheel rotates. Score the lower rim, release, then score the upper edge. The scratches help the slip grip.
2. Release and use R2 to brush slip (liquid clay) onto the edges.
3. Match L2 and R2 while pulling the left stick down to seat the halves.
4. Release and hold R2 gently for a rib pass. Excess pressure and mismatched edges weaken the join and increase crack risk in the kiln.
5. Inspect the joined piece. Press Cross to save a separate copy, Square to retry or Circle to cancel. The original halves remain available. Touch and mouse players can use the hold button at each step.

## Glazing and firing

On the shelf choose a piece with the D-pad and press Square for Glaze & fire. Choose a glaze with left/right, set a depth limit with L1/R1 and a firing schedule with up/down. The tiles explain the finishes. Press R2 to compare the next coat against the actual piece. A preview never adds glaze or changes kiln risk.

Cross starts dipping. Push the left stick down to immerse the rim, then pull up until clear. The pot picks up a coat down to the deepest point you reached. Try a full dip followed by a shallow dip to build up color near the rim. Apply up to three coats of the same glaze. Triangle rinses them off so you can change colors.

Press Square to load the kiln. Follow the highlighted step and action. During Dry and Heat the meter shows R2 pressure. Aim for the green zone near halfway. During Hold the meter switches to temperature. Release near 1180 °C, then use R2 to heat and L2 to vent as needed to stay within 1145–1215 °C. Let the piece cool naturally or use L2 to accelerate cooling at the risk of cracking. Keyboard controls are S/W for immersion and withdrawal, D/A for heat and vent. Hold the corresponding on-screen buttons for mouse control.

The game uses a simplified single firing. Each ring heats and cools according to the thickness at its deepest cut. Moisture, uneven heating, carved grooves, lean, stretching and glaze thickness contribute to stress. If peak stress reaches the failure threshold, a visible crack appears at the weakest band. The result shows the cause and the height above the original foot. Firing uses a fixed 10% linear shrinkage. Glaze color affects appearance, while coat count and dip depth affect firing. Temperatures and times are gameplay parameters.

## Controller feedback

A PS4 DualShock 4 uses the same sticks, analog triggers and face buttons when the browser reports a standard gamepad. Use Share for Create. Connect via USB or Bluetooth, focus the game and press a button. Rumble depends on the browser and connection. Try **Controls → Test rumble**. DualShock 4 has no adaptive triggers. Direct USB and Bluetooth feedback in this game is specific to DualSense.

Controls includes independent wheel and clay intensity sliders and a test pulse. Set both sliders to zero to mute game rumble. A gentle vibration follows the spinning wheel. With contact, the two motors also vary with pressure, thickness, wetness and tool. Feedback stops on loss of focus or when the dialog opens. The FPS meter counts rendered frames using real elapsed time.

Standard controls and analog pressure use the Gamepad API. The browser may provide rumble on its own. For direct motor control and optional adaptive trigger resistance, use a standard PS5 DualSense with a current desktop Chrome or Edge tab on HTTPS or localhost.

1. Plug in a USB data cable, or unplug it and pair over Bluetooth. With the controller off, hold Create + PS until the light flashes. Select Wireless Controller or DualSense in Windows or macOS Bluetooth settings.
2. Focus the game and press a controller button. In Controls, choose Connect DualSense and allow the controller in the browser picker. The game detects USB or Bluetooth from the device's output reports.
3. Enable Adaptive triggers for resistance. Use Test left and Test right to check each grip and trigger separately. Test rumble checks both motors together. Disconnect in Controls before switching connection types. Reconnect after refreshing the page.

Two-hand mode sends pressure-dependent resistance to L2 and R2 separately over WebHID. Direct rumble uses the left and right compatible vibration channels. The wheel adds a shared background vibration, which you can mute using the Wheel slider. Browser Gamepad fallback exposes strong and weak vibration and may blend them depending on the driver.

If the picker is empty or output fails, close other games and controller software such as Steam or DS4Windows. Check site permissions for HID devices, then reconnect. Try USB if wireless output is unavailable. Compatibility depends on the controller firmware, operating system and browser. The game uses vibration motors and trigger resistance. Native audio-driven haptic waveforms are outside this build.

## Model and tests

One scene unit represents 10 cm. During opening, a volume-corrected profile rolls the center down to a protected floor. During pulling, the wall is modeled as 64 bands of clay with fixed shares of the available material. As the two fingers rise, pinching reduces local cross-sectional area. Signed frustum volumes set band heights, including compensation for the rounded lip. Unequal pressure shifts the radius. Each band carries the material above it. A simplified yield threshold combines load, wall thickness, centrifugal force and clay wetness. Sustained overload shortens and spreads the weak bands and displaces the stack above them sideways. Circular sections keep their volume as they lean. This is a game approximation with localized tearing and simplified folds. Surface grain and small irregularities are visual.

Run `npm run standalone` to create the self-contained `dist/Bhoomi.html` with the standard studio. Run `npm test` for model and input tests, or `npm run build` for a production build.

Optional Blender environment: export the surroundings as `public/studio.glb` (Blender Z up, wheel center at origin, wheel radius 1.78 units). Load `/?studio`. The clay is generated at runtime.

## Publishing

Cloudflare serves the game at https://bhumi.playmala.workers.dev/ and deploys every push to the `release` branch. To publish, you need write access to this repository. You do not need a Cloudflare login.

1. Commit your change and push it to `main`.
2. Run `npm run release -- --dry-run` to run the tests, build the game and see which version would go out.
3. Run `npm run release` to publish. It finishes when the live site serves the new version, usually within a few minutes.

The script stops if you have uncommitted changes, if your copy differs from `main` on GitHub, or if a test fails. To go back to an earlier version, revert the change on `main` and publish again. The look from before the Bhūmi design is commit `9529f95`.

If a release does not appear, open the `bhumi` Worker in the Cloudflare dashboard and check its latest build.

### Updates in open tabs

A visible tab checks for new releases every 30 seconds and when you return to it. It waits for a pause in input with dialogs closed and the wire put away, then transfers the current form, material, paint, weight, moisture, lean, wheel speed, tool, camera and undo stack through tab session storage. This transfer is specific to live updates. Separately, the pot on the wheel is saved a moment after each touch and every few seconds while you work, so a reload or closed tab brings it back without its undo history. A reload during cutting or trimming brings back the uncut pot. Reconnect direct controller feedback after a reload. Offline and development copies never check for updates.
