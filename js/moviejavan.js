(function (window) {
    const BASE = 'https://winappserver.com/playstore/api/';
    const KEY = '1661e8b60126d9f9';
    const DETAIL_TTL_MS = 1000 * 60 * 30; // 30m (signed links expire ~4h)
    const SEARCH_TTL_MS = 1000 * 60 * 60 * 6; // 6h

    function apiUrl(endpoint, extra) {
        return `${BASE}${endpoint}?api_secret_key=${KEY}&&version=4.5.0&&sp=1&&country=IR${extra ? `&&${extra}` : ''}`;
    }

    function esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => (
            { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
        ));
    }

    function safeUrl(raw) {
        try {
            const u = new URL(String(raw || ''));
            return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
        } catch {
            return '';
        }
    }

    function norm(value) {
        return String(value || '')
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function cleanLabel(value) {
        return String(value || '')
            .replace(/[*\u25ba\u21e9]+/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function formatSize(raw) {
        const mb = parseFloat(String(raw || '').replace(/[^\d.]/g, ''));
        if (!Number.isFinite(mb) || mb <= 0) return '';
        return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
    }

    async function fetchJson(url, cacheTtlMs) {
        const client = window.FreeMovieApi;
        if (!client || typeof client.json !== 'function') {
            throw new Error('FreeMovieApi unavailable');
        }
        return client.json(url, { cacheTtlMs, timeoutMs: 15000 });
    }

    function rankCandidates(items, targetTitle, targetYear) {
        const wantTitle = norm(targetTitle);
        const wantYear = String(targetYear || '').slice(0, 4);
        return [...items].sort((a, b) => {
            const score = item => {
                const t = norm(item.title);
                const y = String(item.release || '').slice(0, 4);
                let s = 0;
                if (t && wantTitle && t === wantTitle) s += 10;
                else if (t && wantTitle && t.includes(wantTitle)) s += 4;
                if (wantYear && y === wantYear) s += 5;
                return s;
            };
            return score(b) - score(a);
        });
    }

    async function findDetail({ title, imdbId, type, year }) {
        const queries = [...new Set([title].map(t => String(t || '').trim()).filter(Boolean))];
        if (!queries.length) return null;

        const bucket = type === 'tvseries' ? 'tvseries' : 'movie';
        const seen = new Set();
        const candidates = [];

        for (const q of queries) {
            try {
                const data = await fetchJson(apiUrl('search', `q=${encodeURIComponent(q)}`), SEARCH_TTL_MS);
                const list = Array.isArray(data?.[bucket]) ? data[bucket] : [];
                for (const item of list) {
                    if (item?.videos_id && !seen.has(item.videos_id)) {
                        seen.add(item.videos_id);
                        candidates.push(item);
                    }
                }
            } catch (err) {
                console.warn('MovieJavan search failed:', err.message);
            }
        }

        if (!candidates.length) return null;
        const ranked = rankCandidates(candidates, title, year).slice(0, 4);
        const wantImdb = String(imdbId || '').toLowerCase();
        const wantTitle = norm(title);
        const wantYear = String(year || '').slice(0, 4);

        for (const item of ranked) {
            try {
                const detail = await fetchJson(
                    apiUrl('get_single_details', `type=${bucket}&&id=${encodeURIComponent(item.videos_id)}`),
                    DETAIL_TTL_MS
                );
                if (!detail || typeof detail !== 'object') continue;
                const gotImdb = String(detail.imdbid || '').toLowerCase();
                if (wantImdb && gotImdb && gotImdb === wantImdb) {
                    return detail;
                }
                if (!wantImdb || !gotImdb) {
                    const gotYear = String(detail.release || '').slice(0, 4);
                    if (norm(detail.title) === wantTitle && (!wantYear || gotYear === wantYear)) {
                        return detail;
                    }
                }
            } catch (err) {
                console.warn('MovieJavan detail failed:', item.videos_id, err.message);
            }
        }
        return null;
    }

    function extractMovieLinks(detail) {
        if (!detail) return [];
        const raw = Array.isArray(detail.download_links) && detail.download_links.length
            ? detail.download_links
            : (Array.isArray(detail.videos) ? detail.videos : []);

        const seen = new Set();
        const out = [];
        for (const entry of raw) {
            const url = safeUrl(entry.download_url || entry.file_url);
            if (!url || seen.has(url)) continue;
            const label = cleanLabel(entry.label) || 'لینک دانلود';
            if (/تیزر|trailer/i.test(label) || /\/teaser\//i.test(url)) continue;
            seen.add(url);
            out.push({
                label,
                url,
                size: formatSize(entry.file_size)
            });
        }
        return out;
    }

    function extractSeasons(detail) {
        if (!detail || !Array.isArray(detail.season)) return [];
        return detail.season
            .map(s => {
                const episodes = (Array.isArray(s.episodes) ? s.episodes : [])
                    .map(ep => {
                        const url = safeUrl(ep.file_url || ep.download_url);
                        if (!url) return null;
                        return {
                            name: cleanLabel(ep.episodes_name) || String(ep.order || ''),
                            order: parseInt(ep.order, 10) || 0,
                            url,
                            size: formatSize(ep.file_size)
                        };
                    })
                    .filter(Boolean)
                    .sort((a, b) => a.order - b.order);
                if (!episodes.length) return null;
                return {
                    name: cleanLabel(s.seasons_name) || 'فصل',
                    episodes
                };
            })
            .filter(Boolean);
    }

    function buildIssueUrl(title, meta) {
        return `https://github.com/FreeMovieIR/freemovieir.github.io/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(meta)}`;
    }

    function renderMovieSection(links, context = {}) {
        if (!links.length) return '';
        const itemsHtml = links.map(item => {
            const reportUrl = buildIssueUrl(
                `گزارش لینک خراب: ${context.title || ''} (${context.year || ''}) - مووی جوان ${item.label}`,
                [
                    `عنوان: ${context.title || ''}`,
                    `سال: ${context.year || ''}`,
                    `IMDb: ${context.imdbId || ''}`,
                    `TMDb: ${context.tmdbId || ''}`,
                    `منبع: مووی جوان (${item.label})`,
                    `لینک: ${item.url}`,
                    `صفحه: ${window.location.href}`
                ].join('\n')
            );
            return `
                <div class="inline-flex items-center gap-1">
                    <a href="${esc(item.url)}"
                       class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-r transition duration-200 text-sm font-medium flex items-center gap-2"
                       rel="nofollow noopener noreferrer" target="_blank">
                        <span>${esc(item.label)}</span>
                        ${item.size ? `<span class="text-xs bg-black/25 px-1.5 py-0.5 rounded" dir="ltr">${esc(item.size)}</span>` : ''}
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                    </a>
                    <a href="${esc(reportUrl)}"
                       class="bg-red-800 hover:bg-red-700 text-red-100 text-xs px-2 py-2 rounded-l transition duration-200 flex items-center"
                       rel="nofollow noopener noreferrer" target="_blank" title="گزارش لینک خراب">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </a>
                </div>`;
        }).join('');

        return `
            <div class="w-full mt-3 p-4 bg-gray-900/60 border border-emerald-700/40 rounded-xl text-start">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 class="text-sm font-bold text-emerald-300">لینک‌های مستقیم مووی‌جوان</h3>
                    <span class="text-xs text-gray-400">لینک‌ها زمان‌دار هستند؛ در صورت انقضا صفحه را رفرش کنید.</span>
                </div>
                <div class="flex flex-wrap gap-2">${itemsHtml}</div>
            </div>`;
    }

    function renderSeriesSection(seasons, context = {}) {
        if (!seasons.length) return '';
        const seasonsHtml = seasons.map(season => {
            const epsHtml = season.episodes.map(ep => {
                const label = ep.name ? `قسمت ${ep.name}` : 'دانلود';
                const reportUrl = buildIssueUrl(
                    `گزارش لینک خراب سریال: ${context.title || ''} - ${season.name} ${label}`,
                    [
                        `سریال: ${context.title || ''}`,
                        `IMDb: ${context.imdbId || ''}`,
                        `TMDb: ${context.tmdbId || ''}`,
                        `فصل: ${season.name}`,
                        `قسمت: ${label}`,
                        `منبع: مووی جوان`,
                        `لینک: ${ep.url}`
                    ].join('\n')
                );
                return `
                    <div class="inline-flex items-center gap-1">
                        <a href="${esc(ep.url)}"
                           class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-r transition duration-200 text-sm font-medium flex items-center gap-1.5"
                           rel="nofollow noopener noreferrer" target="_blank">
                            <span>${esc(label)}</span>
                            ${ep.size ? `<span class="text-xs bg-black/25 px-1.5 py-0.5 rounded" dir="ltr">${esc(ep.size)}</span>` : ''}
                        </a>
                        <a href="${esc(reportUrl)}"
                           class="bg-red-800 hover:bg-red-700 text-red-100 text-xs px-2 py-2 rounded-l transition duration-200 flex items-center"
                           rel="nofollow noopener noreferrer" target="_blank" title="گزارش لینک خراب">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </a>
                    </div>`;
            }).join('');

            return `
                <div class="p-3 bg-gray-800/80 rounded-lg border border-gray-700/50">
                    <h4 class="text-base font-bold mb-2 text-emerald-300">${esc(season.name)}</h4>
                    <div class="flex flex-wrap gap-2">${epsHtml}</div>
                </div>`;
        }).join('');

        return `
            <div class="mt-4 p-4 bg-gray-900/60 border border-emerald-700/40 rounded-xl space-y-3 text-start">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="text-lg font-bold text-emerald-300">لینک‌های مستقیم مووی‌جوان</h3>
                    <span class="text-xs text-gray-400">لینک‌ها زمان‌دار هستند؛ در صورت انقضا صفحه را رفرش کنید.</span>
                </div>
                ${seasonsHtml}
            </div>`;
    }

    window.MovieJavan = {
        findDetail,
        extractMovieLinks,
        extractSeasons,
        renderMovieSection,
        renderSeriesSection
    };
})(window);
