# Wheelwork

A Three.js pottery wheel for laptops. Start with a centered lump, open it and draw up the walls.

## Run on Windows 11 or macOS

If you have the standalone build, open `Wheelwork.html` directly in Chrome or Edge. No server, sign-in or installation is needed. Click the game and press a controller button. Use the development version below if the browser restricts USB permissions for local files.

### Build from source

Install Node.js 22.12 or newer. In the project folder run `npm ci` and then `npm run dev`. Open the localhost URL printed by Vite in Chrome or Edge. Click in the game and press a button on your controller. The footer switches to gamepad bindings when the browser detects a standard gamepad.

## Throw a pot

| Action | DualSense | Keyboard |
| --- | --- | --- |
| Press into the center until a well opens | Hold R2 | Hold D |
| Pinch the wall and pull upward | L2 + R2 and left stick up | A + D + W |
| Move the contact ring without reshaping | Release triggers and move left stick up or down | W / S |
| Narrow with outside pressure | L2 | A |
| Widen with inside pressure | R2 | D |
| Next tool / wet hands | R1 / L1 | T / Space |
| Switch shape / change color | D-pad up/down or left/right | Starting shape menu / swatches |
| Decrease / increase weight | L3 / R3 | Clay menu |
| Raise / lower camera | Right stick up/down | Up / down arrow |
| Undo stroke / reset current form | Square / Triangle | Z / R |

For a vase, start a steady pull at the foot. At the rim, release both triggers and move the stick down. Repeat with a lighter squeeze. Widen the belly with R2, then move up and narrow the neck with L2. The wall reading is the radial thickness at the gold guide.

With a mouse, press and hold on the lump until it opens, then release. Drag upward from near the base and hold to raise the walls. Drag sideways toward or away from the center to shape them. Clay swatches change the appearance.

## Shapes and tools

Choose Lump to throw from scratch, or Cup, Bowl, Vase or Plate for an opened starting form. Reset keeps the selected weight. Switching forms starts a new piece and is undoable. The weight selector changes the whole piece in 250 g steps. Lump supports 0.5–5 kg. Each blank has its own upper limit so it fits on the wheel. The simulator assumes a wet density of 1.8 kg per liter. Scaling changes the physical dimensions and resistance while keeping the same proportions.

Once the center is open, use Hands to shape, Rib to smooth with either trigger, or Brush to apply a band with R2 and erase with L2. Widen the brush stroke with more pressure. Each band wraps the inside and outside of the same clay rings. Wet hands for smoother, easier shaping. Moisture dries gradually and falls faster when pressing the clay. The camera starts at 35 degrees and adjusts from 10 to 70 degrees.

## Controller feedback

Controls includes independent wheel and clay intensity sliders and a test pulse. Set both sliders to zero to mute game rumble. A gentle vibration follows the spinning wheel. With contact, the two motors also vary with pressure, thickness, wetness and tool. Feedback stops on loss of focus or when the dialog opens. The FPS meter counts rendered frames using real elapsed time.

Analog pressure works through the standard Gamepad API. Rumble depends on browser and driver support. For experimental trigger resistance, connect a standard DualSense over USB and choose Controls → Toggle USB resistance. Allow the device in the browser prompt. Use a top-level localhost or HTTPS tab. Disable resistance before disconnecting and unplug if force persists. Native waveform haptics and Bluetooth adaptive triggers are not implemented.

## Model and tests

One scene unit represents 10 cm. During opening, a volume-corrected profile rolls the center down to a protected floor. During pulling, the wall is modeled as 64 bands of clay with fixed shares of the available material. As the two fingers rise, pinching reduces local cross-sectional area. Signed frustum volumes set band heights, including compensation for the rounded lip. Unequal pressure shifts the radius. The model assumes rotational symmetry, a fixed wheel speed and plastic deformation with limits on stretch and bore. It does not simulate free-form folds, tearing or gravity-driven collapse. Surface grain and small irregularities are visual.

Run `npm run standalone` to create the self-contained `dist/Wheelwork.html` with the standard studio. Run `npm test` for model and input tests, or `npm run build` for a production build.

Optional Blender environment: export the surroundings as `public/studio.glb` (Blender Z up, wheel center at origin, wheel radius 1.78 units). Load `/?studio`. The clay is generated at runtime.

## Private live version

The private Site uses the standalone build plus a version marker. From this Cloud workspace, run `npm run stage-live` to run tests and regenerate the two deployment files in the existing Sites checkout. Publish the resulting revision with Sites. A visible tab checks for new releases every 30 seconds and when you return to it. It waits for a pause in input with Controls closed, then transfers the current form, material, paint, weight, moisture, tool, camera and undo stack through tab session storage. This transfer is specific to live updates. A manual reload or closing the tab can discard the piece. Browser USB permission may need to be reconnected after a reload.
