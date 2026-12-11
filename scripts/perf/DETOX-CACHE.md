# Detox app cache (screenshots)

Deployments that need screenshots (Android and iOS) run Detox against an iOS
simulator build of TagMangoApp. Building it (pod install + `detox build`) is
the slow part, and the app is the same for every host on a release, so one
build per version is kept at `builds/detox/<versionName>/TagMango.app`.

## When the worker uses it

At job start, the cached app is used when the deployment builds the release
branch `v/<versionName>` from `data/release.json` and
`builds/detox/<versionName>/TagMango.app` exists. A per-app release
override (another branch) never reads or writes the cache.

The cache is not checked against the branch: after new commits on
`v/<versionName>` that change the app, **delete `builds/detox/<versionName>`
by hand**. The next release-branch deployment that needs screenshots then
does a full build and fills it again.

## How it gets filled

Automatically: when a release-branch deployment does a full build, the
worker runs `scripts/cache-detox-app.js` right after `detox build` and
**before** `app-screenshots.js --rename` (which writes the host's app name
into the app). The script:

- skips if xcodebuild failed (`$pipestatus[1]` of `detox build | xcbeautify`)
  or the app's executable is missing;
- skips if `TagMango.app` is already cached;
- copies the app to `.TagMango.app.tmp-<deploymentId>` and renames it into
  place; a rename onto a non-empty folder fails, so when two deployments
  race, the first one wins;
- never fails the deployment: problems are logged as `[detox-cache] skipped: …`.

Host branding can't leak into the cache: `create-icons.js` (the task before
the build) writes only under `icons/` (icon-set-creator resolves paths from
its cwd, `TagMangoApp/icons`), and `app-build.js` copies icons into `ios/`
after the build.

By hand: `npm run build:detox` builds `v/<versionName>` and replaces the
cached app.
