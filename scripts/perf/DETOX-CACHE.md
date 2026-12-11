# Detox app cache (iOS screenshots)

Deployments that need screenshots (Android and iOS) run Detox against a simulator build of
TagMangoApp. Building it (pod install + `detox build`) is the slow part, and
the app is the same for every host on a release, so one build per version is
kept in `builds/detox/<versionName>/`:

| File | What it is |
|---|---|
| `TagMango.app` | the simulator build, before any host's name is stamped in |
| `.sha` | the TagMangoApp commit it was built from (40 hex chars + newline) |

## When the worker uses it

`detoxCacheStatus` (src/job/detoxCache.ts) runs at job start (Android and iOS:
both take their screenshots from this iOS simulator build). The
cache is used only when all of these hold:

- the deployment builds the release branch `v/<versionName>` from
  `data/release.json` (a per-app release override never reads or writes it);
- `TagMango.app` and `.sha` both exist;
- `.sha` equals the head of `v/<versionName>` on origin
  (`git ls-remote` from `root/TagMangoApp`, 30 s timeout).

Anything else (no `.sha`, a stale `.sha`, a failed `ls-remote`) means a full
build. The job log says why: `Pre-built Detox app not used (<reason>)`.

## How it gets filled

Automatically: when a release-branch deployment does a full build, the
worker runs `scripts/cache-detox-app.js` right after `detox build` and
**before** `app-screenshots.js --rename` (which writes the host's app name
into the app). The script:

- skips if xcodebuild failed (`$pipestatus[1]` of `detox build | xcbeautify`)
  or the app's executable is missing;
- skips if the cache already holds this commit;
- otherwise copies the app to `.TagMango.app.tmp-<deploymentId>` and renames
  it into place, replacing a stale app; a rename onto a non-empty folder
  fails, so when two deployments race, the first one wins;
- writes `.sha` last, so a half-written cache is never taken as fresh;
- never fails the deployment: problems are logged as `[detox-cache] skipped: …`.

Host branding can't leak into the cache: `create-icons.js` (the task before
the build) writes only under `icons/` (icon-set-creator resolves paths from
its cwd, `TagMangoApp/icons`), and `app-build.js` copies icons into `ios/`
after the build.

By hand: `npm run build:detox` builds `v/<versionName>` and now writes
`.sha` too.

After a new commit on `v/<versionName>`, the next release-branch iOS
deployment that needs screenshots rebuilds once and refreshes the cache.
