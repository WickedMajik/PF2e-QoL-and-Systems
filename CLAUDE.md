# PF2e WickedMajik - QoL and tweaks

Foundry VTT module for Pathfinder 2e, id `pf2e-tweaks`. Foundry v14, PF2e 8.7.x, plain JavaScript, no build step.
Read `PROJECT_NOTES.md` first: layout, feature rules and lessons learned.

## Rules for every change
- One feature or fix at a time. Keep logic in pure modules (no Foundry globals) and test it with node when a `tests/` folder exists. Check window HTML with a Playwright screenshot.
- Every release: bump `version` in `module.json` and add a section at the top of `CHANGELOG.md` (newest first, `## x.y.z - Title`). `README.md` is only the list of current features: update it when a feature is added, changed or removed, never put release notes in it.
- Players cannot edit other documents: use the module socket and the active GM client.
- Update `PROJECT_NOTES.md` when the layout, rules or lessons change.
- Commit with a short message (`0.13.0: Title`) and push to `main`. The user installs from the repo (or a zip made from it) and tests in their own world.
- Releases are automatic: pushing a new `version` in `module.json` to `main` runs `.github/workflows/release.yml`, which publishes a GitHub release (module.json + module.zip). The user installs and updates in Foundry from the manifest link in `module.json`, so no zip needs to be sent. Never reuse a version number.
