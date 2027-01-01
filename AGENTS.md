# Wheelwork release workflow

The game is live at https://bhumi.playmala.workers.dev/. Cloudflare serves it and deploys every push to the `release` branch. The source is on `main`. This replaces GitHub Pages and the earlier private Site, so do not publish there.

- Ask the owner before each release. Finishing a change does not include publishing it.
- Commit the change and push it to `main` first. The release script refuses uncommitted work and any copy that differs from `main` on GitHub.
- Run `npm run release`. It runs the tests, builds the single-file game, stamps `index.html` and `version.json` with the same version, pushes them to `release`, and waits until the live site serves that version. Report the release as live only after it prints "Live at".
- Run `npm run release -- --dry-run` to do everything except push.
- Do not edit `release` by hand or force-push it. Each release replaces every file. To add a file to the site, add it to `files` in `release.js`. The Cloudflare settings are in `config` in the same script.
- Saved pots are tied to the web address. A new address starts with an empty shelf, so agree any change of address with the owner first.
- The look from before the Bhūmi design is tagged `classic-look`.
- Never commit tokens or private details.
