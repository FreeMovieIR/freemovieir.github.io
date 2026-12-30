(function (window) {
    const config = window.FreeMovieConfig || {};
    const directSameOriginPaths = [/^\/[^/]/, /^\.\.?\//];
    const CACHE_PREFIX = 'fmc_';
    const DEFAULT_CACHE_TTL = 1000 * 60 * 60 * 4; // 4 hours
    const inflight = new Map();

    function proxify(url) {
        return `${config.proxyBaseUrl}?url=${encodeURIComponent(url)}`;
    }

    function shouldProxy(url) {
        if (!url || directSameOriginPaths.some(pattern => pattern.test(url))) {
            return false;
        }
        try {
            const parsedUrl = new URL(url, window.location.href);
            return parsedUrl.origin !== window.location.origin;
        } catch (error) {
            return false;
        }
    }

    // Never persist credentials (user API keys) inside cache keys.
    function cacheKeyFor(url) {
        try {
            const parsed = new URL(url, window.location.href);
            ['api_key', 'apikey', 'apiKey', 'token', 'access_token'].forEach(k => parsed.searchParams.delete(k));
            return parsed.toString();
        } catch (e) {
            return String(url);
        }
    }

    function getFromCache(key) {
        try {
            const raw = localStorage.getItem(CACHE_PREFIX + key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (Date.now() > parsed.exp) {
                localStorage.removeItem(CACHE_PREFIX + key);
                return null;
            }
            return parsed.val;
        } catch (e) {
            return null;
        }
    }

    function saveToCache(key, val, ttlMs = DEFAULT_CACHE_TTL) {
        try {
            localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ val, exp: Date.now() + ttlMs }));
        } catch (e) {
            try {
                const now = Date.now();
                for (let i = localStorage.length - 1; i >= 0; i--) {
                    const k = localStorage.key(i);
                    if (k && k.startsWith(CACHE_PREFIX)) {
                        try {
                            const p = JSON.parse(localStorage.getItem(k));
                            if (!p || now > p.exp) localStorage.removeItem(k);
                        } catch (err) {
                            localStorage.removeItem(k);
                        }
                    }
                }
            } catch (err) {}
        }
    }

    function friendlyError(error, status) {
        if (status === 429) return new Error('درخواست‌ها زیاد شده؛ چند لحظه صبر کن و دوباره تلاش کن.');
        if (status >= 500) return new Error('سرور منبع اطلاعات موقتاً در دسترس نیست. چند دقیقه دیگر دوباره تلاش کن.');
        if (status === 404) return new Error('این عنوان پیدا نشد.');
        if (error && error.name === 'AbortError') return new Error('اتصال خیلی طول کشید. اینترنتت را چک کن و دوباره تلاش کن.');
        return new Error('اتصال به منبع اطلاعات برقرار نشد. چند دقیقه دیگر دوباره تلاش کن.');
    }

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    async function fetchWithTimeout(url, options = {}) {
        const timeoutMs = options.timeoutMs || config.requestTimeoutMs || 12000;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const { timeoutMs: _timeoutMs, retries: _retries, cache: _cache, cacheTtlMs: _ttl, ...fetchOptions } = options;
        const externalSignal = fetchOptions.signal;
        const onExternalAbort = () => controller.abort();
        if (externalSignal) {
            if (externalSignal.aborted) controller.abort();
            else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
        }
        try {
            return await fetch(url, { ...fetchOptions, signal: controller.signal });
        } finally {
            clearTimeout(timer);
            if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
        }
    }

    async function requestOnce(url, options) {
        const useCache = options.cache !== false && (!options.method || options.method.toUpperCase() === 'GET');
        const cacheKey = cacheKeyFor(url);
        if (useCache) {
            const cached = getFromCache(cacheKey);
            if (cached !== null) {
                return new Response(JSON.stringify(cached), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }
                });
            }
        }

        const retries = Number.isInteger(options.retries) ? options.retries : (config.requestRetries ?? 1);
        const finalUrl = shouldProxy(url) ? proxify(url) : url;
        let lastError;

        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const response = await fetchWithTimeout(finalUrl, options);
                const retryable = response.status === 429 || response.status >= 500;
                if (!response.ok && retryable && attempt < retries) {
                    const retryAfter = Number(response.headers.get('Retry-After'));
                    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 5000) : 400 * (attempt + 1));
                    continue;
                }
                if (response.ok && useCache) {
                    response.clone().json()
                        .then(data => { if (data) saveToCache(cacheKey, data, options.cacheTtlMs || DEFAULT_CACHE_TTL); })
                        .catch(() => {});
                }
                return response;
            } catch (error) {
                lastError = error;
                if (attempt < retries && !(options.signal && options.signal.aborted)) {
                    await sleep(400 * (attempt + 1));
                    continue;
                }
                break;
            }
        }
        throw friendlyError(lastError);
    }

    function request(url, options = {}) {
        const isGet = !options.method || options.method.toUpperCase() === 'GET';
        if (!isGet || options.signal) return requestOnce(url, options);
        const key = cacheKeyFor(url);
        if (inflight.has(key)) return inflight.get(key).then(r => r.clone());
        const promise = requestOnce(url, options);
        inflight.set(key, promise);
        promise.then(() => inflight.delete(key), () => inflight.delete(key));
        return promise.then(r => r.clone());
    }

    async function json(url, options = {}) {
        const response = await request(url, options);
        if (!response.ok) throw friendlyError(null, response.status);
        return response.json();
    }

    window.FreeMovieApi = {
        proxify,
        request,
        json,
        getFromCache,
        saveToCache,
        friendlyError,
        getMetadataLanguage() {
            const saved = localStorage.getItem('metadataLanguage');
            return saved === 'fa-IR' ? 'fa-IR' : 'en-US';
        },
        setMetadataLanguage(lang) {
            const normalized = lang === 'fa-IR' ? 'fa-IR' : 'en-US';
            localStorage.setItem('metadataLanguage', normalized);
            return normalized;
        },
        tmdbUrl(path, params = {}) {
            const userKey = localStorage.getItem('userTmdbToken');
            const searchParams = new URLSearchParams({
                api_key: userKey || config.tmdbApiKey,
                language: this.getMetadataLanguage(),
                ...params
            });
            return `https://api.themoviedb.org/3/${path.replace(/^\/+/, '')}?${searchParams.toString()}`;
        },
        omdbUrl(params = {}) {
            const userToken = localStorage.getItem('userOmdbToken');
            const searchParams = new URLSearchParams({
                apikey: userToken || config.omdbApiKey || '',
                ...params
            });
            return `https://www.omdbapi.com/?${searchParams.toString()}`;
        }
    };
})(window);
