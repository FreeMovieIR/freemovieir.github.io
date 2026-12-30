# Feature Specification: Pulse Download Manager Page & Chrome Extension Links

## Summary
Introduce **Pulse Download Manager** (`TheGreatAzizi/Pulse-Download-Manager`) and its official **Chrome Web Store extension** (`fffjienehakeaedhbemeliipndndhmcf`) on the FreeMovie website (`freemovieir.github.io`). Provide a dedicated Persian RTL page at `/pulse/` and add always-latest download/install links to `/dl/`, the site footer, and `sitemap.xml`.

## Goals
1. **Dedicated Page (`/pulse/`)**:
   - Full Persian RTL page matching FreeMovie design tokens (dark/light theme, Vazirmatn font, shared `js/layout.js` header and footer).
   - Accurate overview of Pulse Download Manager features (multi-connection HTTP, yt-dlp for 1000+ sites, HLS/DASH, BitTorrent, FTP/FTPS, Pulse Sync/Share, proxy, multi-network, automation, local-first privacy, GPL-3.0).
   - Dynamic hydration of the latest release from `https://api.github.com/repos/TheGreatAzizi/Pulse-Download-Manager/releases/latest` showing tag name, publish date, file sizes, and direct download buttons per platform (Windows, macOS, Linux, Android, Chrome/Firefox ZIPs), with graceful fallback links to `/releases/latest`.
2. **Chrome Web Store Extension Integration**:
   - Dedicated `#extension` section on `/pulse/` introducing the official Pulse Chrome Extension (`https://chromewebstore.google.com/detail/fffjienehakeaedhbemeliipndndhmcf`).
   - Clear explanation of features (download takeover, HLS/DASH stream capture, YouTube cookie forwarding, context menus, `Alt+Shift+P` shortcut, domain exclusions, local `127.0.0.1` WebSocket bridge) and a 3-step setup guide.
   - Prominent Chrome Web Store install link plus fallback ZIP downloads.
3. **Downloads Hub & Discoverability**:
   - Add Pulse Download Manager and Pulse Chrome Extension cards to `/dl/index.html` with live latest-release hydration and links to `/pulse/`.
   - Add `/pulse/` link to `js/layout.js` footer, `index.html` footer, and `sitemap.xml`.

## Constraints
- Static HTML/CSS/JS only (zero new backend).
- Reuse existing FreeMovie CSS variables (`style.css`) and shared layout (`js/layout.js`).
- Keep all external links safe (`target="_blank" rel="noopener noreferrer"`).
- Always fall back gracefully to `https://github.com/TheGreatAzizi/Pulse-Download-Manager/releases/latest` if the GitHub API rate-limits or fails.
