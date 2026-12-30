# Feature Specification: Android-Style Online Web Player

## Summary
Upgrade the FreeMovie website online player (`/player/`) and detail-page entry points (`js/direct-links.js`) so users can easily watch movies and series online in the browser with the same polished, reliable experience as the Android / Android TV app (`PlayerScreen.kt`, `PlayerLogic.kt`, `MobilePlayerGestures.kt`).

## Goals
1. **Effortless Entry from Detail Pages**: Add a prominent primary **"پخش آنلاین"** CTA button in the direct-links header of movie and series pages so users immediately start watching in the browser without hunting for a small icon.
2. **Android-Style In-Player Side Drawer Panel**: Replace cramped floating popovers with a smooth slide-in glassmorphic drawer inside `#player-shell` (working cleanly inside **fullscreen** and on mobile/desktop) with tabs/panels for:
   - Subtitles (Vazirmatn guaranteed, sanitizer active, size/color/bg/bottom/bold/delay/upload)
   - Quality switcher (movies & HLS ABR)
   - Episodes browser (series seasons & episodes directly inside fullscreen!)
   - Speed & Aspect Ratio
   - Bookmarks (`نشانک‌ها` — save, jump, delete timestamps per title/episode)
   - Sleep Timer (`تایمر خواب` — 0, 15, 30, 60, 90 min with live countdown)
   - Audio Boost (`تقویت صدا` — Web Audio GainNode 0 / +3 / +6 / +9 dB with safe CORS fallback)
   - Stream Info (`اطلاعات فنی` — resolution, buffer ahead, playback rate, URL type, aspect ratio)
3. **Android Playback Logic Parity (`player/player-logic.js`)**:
   - Auto-reconnect with exponential backoff (`2s → 4s → 8s`, up to 3 attempts) before showing an error card.
   - Skip Intro (`رد کردن تیتراژ`) button for TV series (shown during the first 10s when duration > 170s, jumps +85s).
   - Finish Time readout (`پایان: ۲۳:۴۵`, adjusted for playback speed) & remaining time toggle (`-01:12:30`).
   - Digit keys `0–9` to jump to `0%–90%` of the video.
   - Persian error classification (`network`, `source_not_found`, `unsupported_format`, `unknown`) with smart guidance and fallback actions.
4. **Mobile Touch Gestures (`MobilePlayerGestures.kt` parity)**:
   - Single tap toggles controls.
   - Double-tap left/right third seeks `-10s / +10s` with visual feedback.
   - Vertical drag on left side adjusts visual brightness (CSS dim filter overlay) with centered HUD bar.
   - Vertical drag on right side adjusts audio volume with centered HUD bar.

## Non-Goals / Constraints
- Preserve all existing FreeMovie subtitle sanitization guarantees (`tests/site/player.test.js`).
- Zero new backend required — reuse existing `winappserver.com` direct-links contract.
- Zero upstream provider names leaked in UI strings.
- Keep `localStorage` persistence scoped safely inside `try/catch`.
