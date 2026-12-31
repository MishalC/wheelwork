# Wheelwork
Run npm install and npm run dev. Use W/S to move the ring and A/D to shape clay. R resets.
DualSense uses the standard gamepad layout. Browser rumble depends on driver support. Experimental USB resistance requires WebHID and a standard wired DualSense. Turn off before disconnecting. Unplug if resistance persists.
Blender: export the surroundings as public/studio.glb, Z up in Blender, wheel center at origin, wheel radius 1.78 units. Load /?studio to display. Keep the deformable pot procedural.
Prototype uses fixed height and thickness without conservation of clay volume.
Windows 11 and macOS: use Node 22.12+, npm ci, npm run dev and open localhost in Chrome. Drag the clay horizontally to sculpt at any height. Z undoes a stroke. Color swatches change material.
