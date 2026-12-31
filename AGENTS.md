# Wheelwork release workflow

The game is public at https://mishalc.github.io/wheelwork/. GitHub Pages serves it from the `gh-pages` branch. The source is on `main`. This replaces the earlier private Site, so do not publish there.

- Ask the owner before each release. Finishing a change does not include publishing it.
- Commit the change and push it to `main` first. The release script refuses uncommitted work and any copy that differs from `main` on GitHub.
- Run `npm run release`. It runs the tests, builds the single-file game, stamps `index.html` and `version.json` with the same version, pushes them to `gh-pages`, and waits until the live site serves that version. Report the release as live only after it prints "Live at".
- Run `npm run release -- --dry-run` to do everything except push.
- Do not edit `gh-pages` by hand or force-push it. Each release replaces every file on that branch. To add a file to the site, add it to `files` in `release.js`.
- The repository is public. Never commit tokens or private details.
