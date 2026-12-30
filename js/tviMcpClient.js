// js/tviMcpClient.js
// Direct Streamable HTTP JSON-RPC 2.0 client for TVI Platform MCP (https://tvi.ir/api/v1/mcp)
(function (window) {
    const ENDPOINT = 'https://tvi.ir/api/v1/mcp';
    const PROTOCOL_VERSION = '2025-03-26';
    const TOKEN_KEY = 'tvi_mcp_token';
    const CONNECTED_KEY = 'tvi_mcp_connected';
    const LAST_SYNC_KEY = 'tvi_mcp_last_sync';

    let nextId = 1;

    function getToken() {
        try {
            return (localStorage.getItem(TOKEN_KEY) || '').trim();
        } catch (e) {
            return '';
        }
    }

    function setToken(token) {
        const clean = (token || '').trim();
        try {
            if (clean) {
                localStorage.setItem(TOKEN_KEY, clean);
            } else {
                clearConnection();
            }
        } catch (e) {
            console.error('TVI token save error:', e);
        }
    }

    function isConnected() {
        try {
            return localStorage.getItem(CONNECTED_KEY) === 'true' && getToken().length > 0;
        } catch (e) {
            return false;
        }
    }

    function setConnectionState(connected, lastSyncMs) {
        try {
            localStorage.setItem(CONNECTED_KEY, connected ? 'true' : 'false');
            if (typeof lastSyncMs === 'number') {
                localStorage.setItem(LAST_SYNC_KEY, String(lastSyncMs));
            }
            window.dispatchEvent(new CustomEvent('tvi:changed', { detail: { connected: !!connected } }));
        } catch (e) {
            console.error('TVI state save error:', e);
        }
    }

    function getLastSync() {
        try {
            const v = Number(localStorage.getItem(LAST_SYNC_KEY) || '0');
            return Number.isFinite(v) ? v : 0;
        } catch (e) {
            return 0;
        }
    }

    function clearConnection() {
        try {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(CONNECTED_KEY);
            localStorage.removeItem(LAST_SYNC_KEY);
            window.dispatchEvent(new CustomEvent('tvi:changed', { detail: { connected: false } }));
        } catch (e) {
            console.error('TVI clear error:', e);
        }
    }

    async function rpcCall(method, params, token) {
        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json, text/event-stream'
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        let res;
        try {
            res = await fetch(ENDPOINT, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: nextId++,
                    method,
                    params
                })
            });
        } catch (err) {
            return {
                ok: false,
                isCorsOrNetwork: true,
                error: 'اتصال مستقیم به tvi.ir برقرار نشد (ممکن است اینترنت قطع باشد یا مبدا سایت هنوز در CORS سرور tvi.ir مجاز نشده باشد).'
            };
        }

        let data = null;
        try {
            data = await res.json();
        } catch (e) {
            data = null;
        }

        if (res.status === 401) {
            return {
                ok: false,
                isUnauthorized: true,
                code: 401,
                error: (data && data.error && data.error.message) || 'توکن TVI نامعتبر است یا منقضی شده.'
            };
        }

        if (!res.ok) {
            return {
                ok: false,
                code: res.status,
                error: (data && data.error && data.error.message) || `خطای سرور TVI (${res.status})`
            };
        }

        if (data && data.error) {
            const code = data.error.code;
            return {
                ok: false,
                code,
                isUnauthorized: code === -32001 || code === 401,
                error: data.error.message || 'خطای پروتکل MCP'
            };
        }

        return { ok: true, result: data ? data.result : null };
    }

    async function initialize() {
        return rpcCall('initialize', {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {},
            clientInfo: { name: 'freemovie-web', version: '1.0.0' }
        }, null);
    }

    async function callTool(name, args, explicitToken) {
        const token = (explicitToken !== undefined ? explicitToken : getToken()).trim();
        if (!token) {
            return { ok: false, isUnauthorized: true, error: 'توکن TVI وارد نشده است.' };
        }
        const res = await rpcCall('tools/call', { name, arguments: args || {} }, token);
        if (!res.ok) return res;

        const content = (res.result && Array.isArray(res.result.content)) ? res.result.content : [];
        const rawText = content.map(c => (c && typeof c.text === 'string' ? c.text : '')).filter(Boolean).join('\n');
        let payload = null;
        const trimmed = rawText.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try { payload = JSON.parse(trimmed); } catch (e) { payload = null; }
        }
        if (res.result && res.result.isError) {
            return { ok: false, error: rawText || 'خطا در اجرای ابزار TVI' };
        }
        return { ok: true, rawText, payload };
    }

    function extractCount(payload, keys) {
        if (!payload || typeof payload !== 'object') return null;
        for (const k of keys) {
            if (Array.isArray(payload[k])) return payload[k].length;
            if (payload[k] && Array.isArray(payload[k].items)) return payload[k].items.length;
        }
        if (payload.data && typeof payload.data === 'object') {
            for (const k of keys) {
                if (Array.isArray(payload.data[k])) return payload.data[k].length;
            }
        }
        if (typeof payload.total === 'number') return payload.total;
        return null;
    }

    async function connectAndTest(rawToken) {
        const token = (rawToken || getToken()).trim();
        if (!token) {
            return { ok: false, error: 'لطفاً توکن TVI خود را وارد کنید.' };
        }
        const initRes = await initialize();
        const serverVersion = initRes.ok && initRes.result && initRes.result.serverInfo
            ? initRes.result.serverInfo.version
            : null;

        const watchRes = await callTool('get_my_watchlist', {}, token);
        if (!watchRes.ok) {
            setConnectionState(false);
            return watchRes;
        }

        setToken(token);
        const now = Date.now();
        setConnectionState(true, now);

        const favRes = await callTool('get_favorites', {}, token);
        return {
            ok: true,
            serverVersion,
            lastSyncAt: now,
            watchlistCount: extractCount(watchRes.payload, ['watchlist', 'movies', 'shows', 'items']),
            favoritesCount: favRes.ok ? extractCount(favRes.payload, ['items', 'favorites', 'shows']) : null
        };
    }

    window.TviMcpClient = {
        ENDPOINT,
        getToken,
        setToken,
        isConnected,
        getLastSync,
        clearConnection,
        initialize,
        callTool,
        connectAndTest,
        getMyWatchlist: (t) => callTool('get_my_watchlist', {}, t),
        getFavorites: (t) => callTool('get_favorites', {}, t),
        toggleFavorite: (query, action = 'toggle', t) =>
            callTool('toggle_favorite', { query, action }, t),
        markMovieStatus: (query, status = 'watched', opts = {}, t) => {
            const args = { query, status };
            if (opts.year) args.year = opts.year;
            if (opts.rating) args.rating = opts.rating;
            return callTool('mark_movie_status', args, t);
        },
        markSeriesWatched: (query, opts = {}, t) => {
            const args = { query, subscribe: opts.subscribe !== false };
            if (Array.isArray(opts.seasons) && opts.seasons.length > 0) args.seasons = opts.seasons;
            return callTool('mark_series_watched', args, t);
        },
        unmarkSeriesWatched: (query, opts = {}, t) => {
            const args = { query };
            if (Array.isArray(opts.seasons) && opts.seasons.length > 0) args.seasons = opts.seasons;
            return callTool('unmark_series_watched', args, t);
        }
    };
})(window);
