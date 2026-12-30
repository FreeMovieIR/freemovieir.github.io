(function (window) {
    const BASE = 'https://winappserver.com/playstore/api/';
    const KEY = '1661e8b60126d9f9';
    const DETAIL_TTL_MS = 1000 * 60 * 30; // 30m (signed links expire ~4h)
    const SEARCH_TTL_MS = 1000 * 60 * 60 * 6; // 6h

    // Plain words stripped from a source label before it is shown as a chip hint.
    const LABEL_NOISE = /(دانلود|با\s*کیفیت|کیفیت|لینک|مستقیم|فیلم|سریال|قسمت|نسخه|کامل|\bdownload\b|\blink\b|moviejavan|مووی\s*جوان)/gi;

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
            .replace(/[*\u25ba\u21e9^]+/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function formatSize(raw) {
        const mb = parseFloat(String(raw || '').replace(/[^\d.]/g, ''));
        if (!Number.isFinite(mb) || mb <= 0) return '';
        return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
    }

    // Pull the quality token out of a source label; everything else becomes a short hint.
    function describeLabel(label) {
        const text = cleanLabel(label);
        const match = text.match(/(2160|1440|1080|720|480|360)\s*p/i);
        const quality = match ? `${match[1]}p` : '';
        const hint = text
            .replace(/(2160|1440|1080|720|480|360)\s*p/gi, ' ')
            .replace(LABEL_NOISE, ' ')
            .replace(/[()\[\]«»|/\\-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        return { quality, hint };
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
                console.warn('direct-links search failed:', err.message);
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
                console.warn('direct-links detail failed:', item.videos_id, err.message);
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
            const label = cleanLabel(entry.label);
            if (/تیزر|trailer/i.test(label) || /\/teaser\//i.test(url)) continue;
            seen.add(url);
            const { quality, hint } = describeLabel(label);
            out.push({ quality, hint, url, size: formatSize(entry.file_size) });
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

    function reportButton(reportUrl, what) {
        return `
            <a class="mj-report" href="${esc(reportUrl)}"
               rel="nofollow noopener noreferrer" target="_blank"
               aria-label="گزارش خرابی ${esc(what)}" title="گزارش خرابی">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
                     stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">
                    <path stroke-linecap="round" stroke-linejoin="round"
                          d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                </svg>
            </a>`;
    }

    // One download card: quality badge, quality name over size, then the download affordance.
    function linkChip({ quality, hint, url, size, label }, reportUrl, what) {
        const badge = quality || '';
        const name = hint || (badge ? '' : (label || 'دانلود'));
        return `
            <div class="mj-link">
                <a class="mj-dl" href="${esc(url)}" rel="nofollow noopener noreferrer" target="_blank">
                    ${badge ? `<span class="mj-badge" dir="ltr">${esc(badge)}</span>` : ''}
                    <span class="mj-meta">
                        ${name ? `<span class="mj-name">${esc(name)}</span>` : ''}
                        ${size ? `<span class="mj-size" dir="ltr">${esc(size)}</span>` : ''}
                    </span>
                    <span class="mj-cta" aria-hidden="true">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
                             stroke="currentColor" stroke-width="2" focusable="false">
                            <path stroke-linecap="round" stroke-linejoin="round"
                                  d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1m-4-4-4 4m0 0-4-4m4 4V4" />
                        </svg>
                    </span>
                </a>
                ${reportButton(reportUrl, what)}
            </div>`;
    }

    function sectionHead(countText) {
        return `
            <div class="mj-head">
                <h3 class="mj-title">لینک‌های مستقیم</h3>
                <span class="mj-note">${esc(countText)}</span>
            </div>`;
    }

    const EXPIRY_NOTE = 'لینک‌ها زمان‌دار هستند؛ اگر باز نشد صفحه را دوباره بارگذاری کنید.';

    function renderMovieSection(links, context = {}) {
        if (!links.length) return '';
        const itemsHtml = links.map(item => {
            const what = item.quality || item.hint || 'این لینک';
            const reportUrl = buildIssueUrl(
                `گزارش لینک خراب: ${context.title || ''} (${context.year || ''}) ${what}`.trim(),
                [
                    `عنوان: ${context.title || ''}`,
                    `سال: ${context.year || ''}`,
                    `IMDb: ${context.imdbId || ''}`,
                    `TMDb: ${context.tmdbId || ''}`,
                    `کیفیت: ${what}`,
                    `لینک: ${item.url}`,
                    `صفحه: ${window.location.href}`
                ].join('\n')
            );
            return linkChip(item, reportUrl, what);
        }).join('');

        return `
            <div class="mj-block">
                ${sectionHead(`${links.length} لینک`)}
                <div class="mj-links">${itemsHtml}</div>
                <p class="mj-expiry">${EXPIRY_NOTE}</p>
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
                        `لینک: ${ep.url}`
                    ].join('\n')
                );
                return linkChip({ quality: '', hint: '', label, url: ep.url, size: ep.size }, reportUrl, label);
            }).join('');

            return `
                <div class="mj-season">
                    <h4 class="mj-season-name">${esc(season.name)}</h4>
                    <div class="mj-links">${epsHtml}</div>
                </div>`;
        }).join('');

        const total = seasons.reduce((sum, s) => sum + s.episodes.length, 0);
        return `
            <div class="mj-block">
                ${sectionHead(`${total} قسمت`)}
                <div class="mj-seasons">${seasonsHtml}</div>
                <p class="mj-expiry">${EXPIRY_NOTE}</p>
            </div>`;
    }

    window.DirectLinks = {
        findDetail,
        extractMovieLinks,
        extractSeasons,
        renderMovieSection,
        renderSeriesSection
    };
})(window);
