# Wheelwork release workflow

The owner wants each completed game change to reach the existing private Wheelwork Site. Preserve its owner-only access. Unless the owner requests a local change, finish game edits by publishing and verifying the same Site through the Sites skill.

- The editable Three.js source is in this directory. Use the existing deployment checkout at /workspace/sites/wheelwork and its .openai/hosting.json project ID. Confirm the remote source is current and refresh the short-lived Sites write credential for each release.
- Run `npm run stage-live` here to test, build and stage dist/index.html and dist/version.json in the deployment checkout. Keep those two files together so open tabs can detect the new version. Never store tokens.
- Commit and push the prepared Site revision through the Sites workflow. If automatic publication on push is unconfirmed, save and deploy the private version using its verified commit and archive. Check the final deployment status and URL before reporting the live update. Keep the main local game's Git history separate from the Site repository.
