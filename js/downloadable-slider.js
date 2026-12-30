(function (window, document) {
    const DIRECT_API_BASE = 'https://winappserver.com/playstore/api/';
    const DIRECT_API_KEY = '1661e8b60126d9f9';
    const LIST_TTL_MS = 1000 * 60 * 30; // 30m
    const DETAIL_TTL_MS = 1000 * 60 * 30; // 30m
    const TMDB_TTL_MS = 1000 * 60 * 60 * 12; // 12h
    const RESOLVED_CACHE_KEY = 'fmc_dl_slider_v1';
    const DEFAULT_LIMIT = 14;
    const MAX_CANDIDATES = 24;
    const CONCURRENCY = 4;

    function apiUrl(endpoint, extra) {
        return `${DIRECT_API_BASE}${endpoint}?api_secret_key=${DIRECT_API_KEY}&&version=4.5.0&&sp=1&&country=IR${extra ? `&&${extra}` : ''}`;
    }

    function escapeHtml(value) {
        if (window?.FreeMovieUI?.escapeHtml) {
            return window.FreeMovieUI.escapeHtml(String(value ?? ''));
        }
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function safeUrl(raw) {
        try {
            const u = new URL(String(raw || ''));
            return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
        } catch {
            return '';
        }
    }

    function buildTmdbPoster(path, size = 'w342') {
        if (!path) return '';
        if (/^https?:\/\//i.test(path)) return safeUrl(path);
        const raw = `https://image.tmdb.org/t/p/${size}${path}`;
        return `https://wsrv.nl/?url=${encodeURIComponent(raw)}&output=webp`;
    }

    function countAvailableMovieLinks(detail) {
        if (!detail || typeof detail !== 'object') return 0;
        const raw = Array.isArray(detail.download_links) && detail.download_links.length
            ? detail.download_links
            : (Array.isArray(detail.videos) ? detail.videos : []);
        const seen = new Set();
        for (const entry of raw) {
            const url = safeUrl(entry?.download_url || entry?.file_url);
            if (!url || seen.has(url)) continue;
            const label = String(entry?.label || '');
            if (/تیزر|trailer/i.test(label) || /\/teaser\//i.test(url)) continue;
            seen.add(url);
        }
        return seen.size;
    }

    function countAvailableSeriesEpisodes(detail) {
        if (!detail || !Array.isArray(detail.season)) return { seasons: 0, episodes: 0 };
        let seasons = 0;
        let episodes = 0;
        for (const season of detail.season) {
            const list = Array.isArray(season?.episodes) ? season.episodes : [];
            const validCount = list.filter(ep => Boolean(safeUrl(ep?.file_url || ep?.download_url))).length;
            if (validCount > 0) {
                seasons += 1;
                episodes += validCount;
            }
        }
        return { seasons, episodes };
    }

    function extractAvailability(detail, mediaType) {
        if (mediaType === 'tv') {
            const { seasons, episodes } = countAvailableSeriesEpisodes(detail);
            return {
                available: episodes > 0,
                badgeText: seasons > 1 ? `${seasons} فصل` : `${episodes} قسمت`,
                linksCount: episodes
            };
        }
        const count = countAvailableMovieLinks(detail);
        return {
            available: count > 0,
            badgeText: `${count} لینک`,
            linksCount: count
        };
    }

    function mergeAndRankCandidates(movies, series, maxCandidates = MAX_CANDIDATES) {
        const movieList = (Array.isArray(movies) ? movies : [])
            .filter(item => item && item.videos_id && item.title)
            .map(item => ({ ...item, __type: 'movie', __sortId: parseInt(item.videos_id, 10) || 0 }));
        const seriesList = (Array.isArray(series) ? series : [])
            .filter(item => item && item.videos_id && item.title)
            .map(item => ({ ...item, __type: 'tv', __sortId: parseInt(item.videos_id, 10) || 0 }));

        const seen = new Set();
        const merged = [];
        // Interleave latest movies and series so both types are always well represented
        const maxLen = Math.max(movieList.length, seriesList.length);
        for (let i = 0; i < maxLen; i++) {
            for (const src of [movieList[i], seriesList[i]]) {
                if (!src) continue;
                const key = `${src.__type}:${src.videos_id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                merged.push(src);
            }
        }
        return merged
            .sort((a, b) => b.__sortId - a.__sortId)
            .slice(0, maxCandidates);
    }

    function filterItemsByType(items, filter) {
        if (!Array.isArray(items)) return [];
        if (filter === 'movie' || filter === 'tv') {
            return items.filter(item => item.type === filter);
        }
        return items;
    }

    function readResolvedCache() {
        try {
            const raw = window.localStorage?.getItem(RESOLVED_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || Date.now() > parsed.exp || !Array.isArray(parsed.items)) {
                window.localStorage?.removeItem(RESOLVED_CACHE_KEY);
                return null;
            }
            return parsed.items;
        } catch {
            return null;
        }
    }

    function writeResolvedCache(items) {
        try {
            window.localStorage?.setItem(
                RESOLVED_CACHE_KEY,
                JSON.stringify({ items, exp: Date.now() + LIST_TTL_MS })
            );
        } catch {
            // ignore quota errors
        }
    }

    async function mapWithConcurrency(items, concurrency, fn) {
        const results = new Array(items.length);
        let cursor = 0;
        const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
            while (cursor < items.length) {
                const idx = cursor++;
                results[idx] = await fn(items[idx], idx);
            }
        });
        await Promise.all(workers);
        return results;
    }

    function normalizeVerifiedFallback(raw) {
        return (Array.isArray(raw) ? raw : [])
            .filter(item => item && item.id && (item.poster || item.backdrop))
            .map(item => ({
                id: item.id,
                type: item.type === 'tvseries' || item.type === 'tv' ? 'tv' : 'movie',
                title: item.title || '',
                year: item.year ? String(item.year).slice(0, 4) : '',
                rating: Number.isFinite(Number(item.rating)) && Number(item.rating) > 0
                    ? Number(item.rating).toFixed(1)
                    : '',
                quality: 'آماده دانلود',
                badgeText: item.filesCount ? `${item.filesCount} لینک` : 'فعال',
                poster: buildTmdbPoster(item.poster, 'w342')
            }));
    }

    class DownloadableSlider {
        constructor(containerId, options = {}) {
            this.container = document.getElementById(containerId);
            if (!this.container) return;
            this.limit = options.limit || DEFAULT_LIMIT;
            this.filter = 'all';
            this.items = [];
            this.init();
        }

        async fetchJson(url, cacheTtlMs) {
            const client = window.FreeMovieApi;
            if (!client || typeof client.json !== 'function') {
                throw new Error('FreeMovieApi unavailable');
            }
            return client.json(url, { cacheTtlMs, timeoutMs: 12000 });
        }

        async resolveTmdbMatch(detail, candidate) {
            const client = window.FreeMovieApi;
            if (!client || typeof client.tmdbUrl !== 'function') return null;
            const mediaType = candidate.__type;
            const imdbId = String(detail?.imdbid || '').trim();

            if (/^tt\d+$/i.test(imdbId)) {
                try {
                    const findUrl = client.tmdbUrl(`find/${encodeURIComponent(imdbId)}`, {
                        external_source: 'imdb_id',
                        language: 'fa-IR'
                    });
                    const found = await this.fetchJson(findUrl, TMDB_TTL_MS);
                    const bucket = mediaType === 'tv' ? found?.tv_results : found?.movie_results;
                    if (Array.isArray(bucket) && bucket[0]?.id) {
                        return bucket[0];
                    }
                } catch {
                    // fall back to title search below
                }
            }

            try {
                const searchPath = mediaType === 'tv' ? 'search/tv' : 'search/movie';
                const params = {
                    query: String(candidate.title || '').trim(),
                    language: 'fa-IR'
                };
                const year = String(candidate.release || '').slice(0, 4);
                if (/^\d{4}$/.test(year)) {
                    params[mediaType === 'tv' ? 'first_air_date_year' : 'year'] = year;
                }
                const searchData = await this.fetchJson(client.tmdbUrl(searchPath, params), TMDB_TTL_MS);
                if (Array.isArray(searchData?.results) && searchData.results[0]?.id) {
                    return searchData.results[0];
                }
            } catch {
                // ignore
            }
            return null;
        }

        async enrichCandidate(candidate) {
            const bucket = candidate.__type === 'tv' ? 'tvseries' : 'movie';
            let detail;
            try {
                detail = await this.fetchJson(
                    apiUrl('get_single_details', `type=${bucket}&&id=${encodeURIComponent(candidate.videos_id)}`),
                    DETAIL_TTL_MS
                );
            } catch {
                return null;
            }

            const availability = extractAvailability(detail, candidate.__type);
            if (!availability.available) return null;

            const tmdb = await this.resolveTmdbMatch(detail, candidate);
            if (!tmdb?.id) return null;

            const rawTitle = tmdb.title || tmdb.name || candidate.title || '';
            const rawDate = tmdb.release_date || tmdb.first_air_date || candidate.release || '';
            const rawRating = Number(tmdb.vote_average) || Number(candidate.imdb_rating) || 0;
            const poster = tmdb.poster_path
                ? buildTmdbPoster(tmdb.poster_path, 'w342')
                : safeUrl(candidate.poster_url || candidate.thumbnail_url);

            return {
                id: tmdb.id,
                type: candidate.__type,
                videosId: candidate.videos_id,
                title: String(rawTitle).trim(),
                year: String(rawDate).slice(0, 4),
                rating: rawRating > 0 ? rawRating.toFixed(1) : '',
                quality: String(candidate.video_quality || '').trim() || 'لینک مستقیم',
                badgeText: availability.badgeText,
                linksCount: availability.linksCount,
                poster: poster || (window.FreeMovieConfig?.defaultPosterSmall || '/images/default-freemovie-300.png')
            };
        }

        async loadLiveItems() {
            const cached = readResolvedCache();
            if (cached && cached.length > 0) return cached;

            const [movies, series] = await Promise.all([
                this.fetchJson(apiUrl('get_latest_movies'), LIST_TTL_MS).catch(() => []),
                this.fetchJson(apiUrl('get_latest_tvseries'), LIST_TTL_MS).catch(() => [])
            ]);

            const candidates = mergeAndRankCandidates(movies, series, MAX_CANDIDATES);
            if (!candidates.length) return [];

            const enriched = await mapWithConcurrency(candidates, CONCURRENCY, item => this.enrichCandidate(item));
            const seen = new Set();
            const valid = [];
            for (const item of enriched) {
                if (!item) continue;
                const key = `${item.type}:${item.id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                valid.push(item);
                if (valid.length >= this.limit) break;
            }

            if (valid.length > 0) writeResolvedCache(valid);
            return valid;
        }

        async loadFallbackItems() {
            const res = await fetch('/js/featured-verified.json');
            if (!res.ok) return [];
            const data = await res.json();
            return normalizeVerifiedFallback(data).slice(0, this.limit);
        }

        async init() {
            let items = [];
            try {
                items = await this.loadLiveItems();
            } catch {
                items = [];
            }

            if (!items.length) {
                try {
                    items = await this.loadFallbackItems();
                } catch {
                    items = [];
                }
            }

            this.items = items;
            if (!this.items.length) {
                this.container.closest('section')?.classList.add('hidden');
                return;
            }

            this.render();
            this.bindFilterButtons();
            this.bindControls();
        }

        bindFilterButtons() {
            const section = this.container.closest('section') || document;
            const buttons = section.querySelectorAll('[data-dl-filter]');
            buttons.forEach(btn => {
                btn.addEventListener('click', () => {
                    const next = btn.getAttribute('data-dl-filter') || 'all';
                    if (next === this.filter) return;
                    this.filter = next;
                    buttons.forEach(b => {
                        const active = b.getAttribute('data-dl-filter') === this.filter;
                        b.classList.toggle('is-active', active);
                        b.setAttribute('aria-pressed', active ? 'true' : 'false');
                    });
                    this.render();
                    this.bindControls();
                });
            });
        }

        render() {
            const visible = filterItemsByType(this.items, this.filter);
            if (!visible.length) {
                this.container.innerHTML = `<p class="dl-slider-empty">موردی در این دسته‌بندی موجود نیست.</p>`;
                return;
            }

            const cardsHtml = visible.map(item => {
                const isTv = item.type === 'tv';
                const href = isTv
                    ? `/series/index.html?id=${encodeURIComponent(String(item.id))}`
                    : `/movie/index.html?id=${encodeURIComponent(String(item.id))}`;
                const safeTitle = escapeHtml(item.title);
                const safePoster = escapeHtml(item.poster);
                const safeYear = escapeHtml(item.year);
                const safeRating = escapeHtml(item.rating);
                const safeQuality = escapeHtml(item.quality);
                const safeBadge = escapeHtml(item.badgeText);
                const typeLabel = isTv ? 'سریال' : 'فیلم';
                const typeClass = isTv ? 'is-tv' : 'is-movie';

                return `
                    <a href="${href}" class="dl-slider-card" aria-label="${safeTitle} — ${typeLabel} — آماده دانلود">
                        <div class="dl-slider-poster-wrap">
                            <img src="${safePoster}" alt="${safeTitle}" loading="lazy" class="dl-slider-poster" onerror="this.onerror=null;this.src='/images/default-freemovie-300.png';">
                            <span class="dl-slider-type ${typeClass}">${typeLabel}</span>
                            <span class="dl-slider-status"><i class="fas fa-check-circle" aria-hidden="true"></i> ${safeBadge}</span>
                            ${safeRating ? `<span class="dl-slider-rating"><i class="fas fa-star" aria-hidden="true"></i> ${safeRating}</span>` : ''}
                        </div>
                        <div class="dl-slider-meta">
                            <h3 class="dl-slider-title" title="${safeTitle}">${safeTitle}</h3>
                            <div class="dl-slider-sub">
                                ${safeYear ? `<span>${safeYear}</span>` : ''}
                                <span class="dl-slider-quality">${safeQuality}</span>
                            </div>
                        </div>
                    </a>
                `;
            }).join('');

            this.container.innerHTML = `
                <div class="dl-slider-shell" role="region" aria-roledescription="carousel" aria-label="اسلایدر جدیدترین فیلم و سریال‌های دارای لینک دانلود">
                    <button type="button" class="dl-slider-nav dl-slider-prev" aria-label="قبلی">
                        <i class="fas fa-chevron-right" aria-hidden="true"></i>
                    </button>
                    <div class="dl-slider-track" tabindex="0">
                        ${cardsHtml}
                    </div>
                    <button type="button" class="dl-slider-nav dl-slider-next" aria-label="بعدی">
                        <i class="fas fa-chevron-left" aria-hidden="true"></i>
                    </button>
                </div>
            `;
        }

        bindControls() {
            const track = this.container.querySelector('.dl-slider-track');
            const prevBtn = this.container.querySelector('.dl-slider-prev');
            const nextBtn = this.container.querySelector('.dl-slider-next');
            if (!track) return;

            const scrollByStep = (direction) => {
                const step = Math.max(track.clientWidth * 0.75, 260);
                // RTL scroll direction: negative moves visually left (next items)
                track.scrollBy({ left: direction * -step, behavior: 'smooth' });
            };

            if (prevBtn) prevBtn.addEventListener('click', () => scrollByStep(-1));
            if (nextBtn) nextBtn.addEventListener('click', () => scrollByStep(1));

            track.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    scrollByStep(1);
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    scrollByStep(-1);
                }
            });
        }
    }

    const helpers = {
        escapeHtml,
        safeUrl,
        countAvailableMovieLinks,
        countAvailableSeriesEpisodes,
        extractAvailability,
        mergeAndRankCandidates,
        filterItemsByType
    };

    window.DownloadableSlider = DownloadableSlider;
    window.DownloadableSliderHelpers = helpers;

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', () => {
            if (document.getElementById('downloadable-slider-container')) {
                new DownloadableSlider('downloadable-slider-container');
            }
        });
    }
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : undefined);
