# WarmRoute source record

This repository continues [Om Gupta's original WarmRoute history](https://github.com/OMGITCODE/warmroute/commit/48a4f42645be82ec8fd6cb8757932be3ab3ee653). The [extended WarmRoute project by ADCobra and contributors](https://github.com/ADCobra/warmroute/tree/72edb68ec68753a08c49c95c35318405a32d6986) is the source of the Winter Hacks update. Its authors retain credit for their contributions. This is an application update in the existing repository.

| Check | Result |
| --- | --- |
| Source revision | `72edb68ec68753a08c49c95c35318405a32d6986` |
| Import commit | [f747d2d](https://github.com/OMGITCODE/warmroute/commit/f747d2d8f7f4e4728d2d4293ac2a3bf0e9a6c429) |
| Source files | 250 Git blobs, including two movie exports |
| Verified at import | 248 matching paths and blob IDs, covering all 243 text files plus the planning PDF, screenshot and three app icons |
| Existing workspace file retained | `.claude/launch.json` |
| Superseded code | The extended shared engine replaces the earlier separate allocation, storage, weather, service and seed implementations. The original commit remains available. |

The original [1080p film](https://github.com/ADCobra/warmroute/blob/72edb68ec68753a08c49c95c35318405a32d6986/video/warmroute-film.mp4) and [720p film](https://github.com/ADCobra/warmroute/blob/72edb68ec68753a08c49c95c35318405a32d6986/video/warmroute-film-720p.mp4) remain upstream. The source, editing scripts and subtitles are here. The film shows an earlier AWS demo. Use the live app for CodeStorm.

The CodeStorm changes after the import add a dedicated Dart backend, shared shift UI, distance optimiser, live map adapter, deployment preparation and end-to-end tests. They build on the previous project. For a solo entry, identify your contribution and any team-authored material you have permission to reuse. The event listing does not settle rights to third-party contributions.
