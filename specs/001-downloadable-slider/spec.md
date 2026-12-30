# Feature Specification: Latest Downloadable Movies & Series Slider

## Summary
Add a dedicated horizontal slider on the FreeMovie homepage (`index.html`) that lists the **latest movies and TV series with verified direct download links** from the existing live direct-links backend (`winappserver.com/playstore/api/`).

## User Requirements
- Display the newest **movies and series** that actually have download links available.
- Keep the existing hero featured slider (`#featured-slider-container`) intact.
- Allow filtering between All (`همه`), Movies (`فیلم`), and Series (`سریال`).
- Clicking any item navigates to its FreeMovie detail page (`/movie/index.html?id=<tmdbId>` or `/series/index.html?id=<tmdbId>`).
- Handle loading, empty, and API-failure states gracefully (with fallback to `/js/featured-verified.json`).

## Technical Approach
1. New module: `js/downloadable-slider.js`
   - Calls `get_latest_movies` and `get_latest_tvseries` via `window.FreeMovieApi.json`.
   - Interleaves/sorts candidates by `videos_id` descending (newest first).
   - Verifies each candidate via `get_single_details` so only items with real non-teaser download links (movies) or episodes (series) are included.
   - Resolves TMDb ID and crisp poster via `find/{imdbId}?external_source=imdb_id` (falling back to title search, and then the direct API poster if needed).
   - Caches the resolved list in `localStorage` for 30 minutes to keep homepage loads fast.
   - Supports RTL-aware prev/next buttons, keyboard arrows (`ArrowLeft`/`ArrowRight`), touch swipe, and filter chips (`all` / `movie` / `tv`).
2. Homepage integration: `index.html`
   - Add `<section>` with `#downloadable-slider-container` below the hero featured slider and above the grid sections.
   - Load `js/downloadable-slider.js` with `defer`.
3. Styles: `style.css`
   - Add `.dl-slider-*` rules using existing theme variables (`--surface`, `--border`, `--text`, `--text-muted`, `--accent`) so both dark and light themes look crisp.
4. Tests: `tests/site/downloadable-slider.test.js`
   - Unit test candidate merging, link verification filtering, HTML escaping, and DOM wiring in `index.html`.
