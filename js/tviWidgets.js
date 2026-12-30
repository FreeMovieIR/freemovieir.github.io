// js/tviWidgets.js
// Lightweight TVI MCP UI widgets for /watchlist/, /movie/, and /series/
(function (window, document) {
    function getClient() {
        return window.TviMcpClient;
    }

    function getPageTitle() {
        const h1 = document.querySelector('main h1, h1');
        if (h1 && h1.textContent.trim()) return h1.textContent.trim();
        return document.title.replace(/\s*[-–|]\s*فیری مووی.*$/, '').trim();
    }

    function mountWatchlistBar() {
        const client = getClient();
        if (!client || !client.getToken()) return;
        const main = document.querySelector('main');
        if (!main || document.getElementById('tvi-watchlist-bar')) return;

        const bar = document.createElement('div');
        bar.id = 'tvi-watchlist-bar';
        bar.className = 'max-w-3xl mx-auto mb-6 p-4 rounded-lg bg-gray-800 border border-gray-700 flex flex-wrap items-center justify-between gap-3';
        bar.innerHTML = `
            <div>
                <div class="font-bold text-amber-400 text-sm">همگام‌سازی با TVI (MCP)</div>
                <div id="tvi-wl-status" class="text-xs text-gray-300">${client.isConnected() ? 'متصل به tvi.ir' : 'برای همگام‌سازی دکمه زیر را بزنید'}</div>
            </div>
            <div class="flex items-center gap-2">
                <button id="tvi-wl-sync-btn" type="button" class="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-gray-900 font-bold text-xs">همگام‌سازی الآن</button>
                <a href="/settings/" class="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white text-xs">تنظیمات TVI</a>
            </div>
        `;
        main.prepend(bar);

        const syncBtn = document.getElementById('tvi-wl-sync-btn');
        const statusEl = document.getElementById('tvi-wl-status');
        if (syncBtn && statusEl) {
            syncBtn.addEventListener('click', async () => {
                syncBtn.disabled = true;
                syncBtn.textContent = 'در حال دریافت…';
                const res = await client.connectAndTest();
                syncBtn.disabled = false;
                syncBtn.textContent = 'همگام‌سازی الآن';
                if (res.ok) {
                    statusEl.textContent = `متصل · واچ‌لیست TVI: ${res.watchlistCount ?? '—'} · علاقه‌مندی: ${res.favoritesCount ?? '—'}`;
                    statusEl.className = 'text-xs text-green-400';
                } else {
                    statusEl.textContent = res.error || 'خطا در اتصال به TVI';
                    statusEl.className = 'text-xs text-red-400';
                }
            });
        }
    }

    function mountDetailBar(isSeries) {
        const client = getClient();
        if (!client || !client.getToken()) return;
        const main = document.querySelector('main') || document.body;
        if (document.getElementById('tvi-detail-bar')) return;

        const bar = document.createElement('div');
        bar.id = 'tvi-detail-bar';
        bar.className = 'max-w-4xl mx-auto my-4 px-4 py-3 rounded-lg bg-gray-800 border border-gray-700 flex flex-wrap items-center gap-2';
        bar.innerHTML = isSeries
            ? `
                <span class="text-xs font-bold text-amber-400 ml-2">TVI:</span>
                <button data-tvi-action="series-watched" type="button" class="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-gray-900 font-bold text-xs">ثبت دیده‌شده</button>
                <button data-tvi-action="series-unwatch" type="button" class="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white text-xs">لغو دیده‌شده</button>
                <button data-tvi-action="favorite" type="button" class="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white text-xs">علاقه‌مندی</button>
                <span id="tvi-detail-feedback" class="text-xs mr-2"></span>
            `
            : `
                <span class="text-xs font-bold text-amber-400 ml-2">TVI:</span>
                <button data-tvi-action="movie-watched" type="button" class="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-gray-900 font-bold text-xs">ثبت دیده‌شده</button>
                <button data-tvi-action="movie-watchlist" type="button" class="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white text-xs">افزودن به واچ‌لیست</button>
                <button data-tvi-action="favorite" type="button" class="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white text-xs">علاقه‌مندی</button>
                <span id="tvi-detail-feedback" class="text-xs mr-2"></span>
            `;

        if (main.firstChild) {
            main.insertBefore(bar, main.firstChild);
        } else {
            main.appendChild(bar);
        }

        const feedbackEl = document.getElementById('tvi-detail-feedback');
        function setFeedback(text, isError) {
            if (!feedbackEl) return;
            feedbackEl.textContent = text;
            feedbackEl.className = isError ? 'text-xs mr-2 text-red-400' : 'text-xs mr-2 text-green-400';
        }

        bar.querySelectorAll('[data-tvi-action]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const title = getPageTitle();
                if (!title) {
                    setFeedback('عنوان فیلم/سریال پیدا نشد.', true);
                    return;
                }
                const action = btn.getAttribute('data-tvi-action');
                btn.disabled = true;
                let res;
                if (action === 'movie-watched') {
                    res = await client.markMovieStatus(title, 'watched');
                    if (res.ok) setFeedback('در TVI به‌عنوان دیده‌شده ثبت شد.', false);
                } else if (action === 'movie-watchlist') {
                    res = await client.markMovieStatus(title, 'watchlist');
                    if (res.ok) setFeedback('به واچ‌لیست TVI اضافه شد.', false);
                } else if (action === 'series-watched') {
                    res = await client.markSeriesWatched(title);
                    if (res.ok) setFeedback('سریال در TVI دیده‌شده ثبت شد.', false);
                } else if (action === 'series-unwatch') {
                    res = await client.unmarkSeriesWatched(title);
                    if (res.ok) setFeedback('وضعیت تماشا در TVI لغو شد.', false);
                } else if (action === 'favorite') {
                    res = await client.toggleFavorite(title, 'toggle');
                    if (res.ok) setFeedback('وضعیت علاقه‌مندی در TVI به‌روزرسانی شد.', false);
                }
                btn.disabled = false;
                if (res && !res.ok) setFeedback(res.error || 'خطا در ارتباط با TVI', true);
            });
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        const path = (window.location.pathname || '').toLowerCase();
        if (path.includes('/watchlist')) {
            mountWatchlistBar();
        } else if (path.includes('/series')) {
            mountDetailBar(true);
        } else if (path.includes('/movie')) {
            mountDetailBar(false);
        }
    });
})(window, document);
