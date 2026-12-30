// settings/tviSettings.js
document.addEventListener('DOMContentLoaded', () => {
    const tokenInput = document.getElementById('tvi-token');
    const toggleBtn = document.getElementById('tvi-toggle-token');
    const connectBtn = document.getElementById('tvi-connect-btn');
    const syncBtn = document.getElementById('tvi-sync-btn');
    const disconnectBtn = document.getElementById('tvi-disconnect-btn');
    const statusBadge = document.getElementById('tvi-status-badge');
    const statusMsg = document.getElementById('tvi-status-message');
    const statsEl = document.getElementById('tvi-stats');

    if (!tokenInput || !window.TviMcpClient) return;

    function updateBadge(connected) {
        if (!statusBadge) return;
        statusBadge.textContent = connected ? 'متصل به tvi.ir' : 'متصل نیست';
        statusBadge.className = connected
            ? 'text-xs px-2 py-1 rounded bg-green-700 text-white'
            : 'text-xs px-2 py-1 rounded bg-gray-700 text-gray-300';
        if (syncBtn) syncBtn.classList.toggle('hidden', !window.TviMcpClient.getToken());
        if (disconnectBtn) disconnectBtn.classList.toggle('hidden', !window.TviMcpClient.getToken());
    }

    function showMessage(text, isError) {
        if (!statusMsg) return;
        statusMsg.textContent = text;
        statusMsg.className = isError ? 'mt-3 text-sm text-red-400' : 'mt-3 text-sm text-green-400';
    }

    const savedToken = window.TviMcpClient.getToken();
    if (savedToken) tokenInput.value = savedToken;
    updateBadge(window.TviMcpClient.isConnected());

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            const isPassword = tokenInput.type === 'password';
            tokenInput.type = isPassword ? 'text' : 'password';
            toggleBtn.textContent = isPassword ? 'مخفی کردن' : 'نمایش توکن';
        });
    }

    async function runConnect() {
        const token = tokenInput.value.trim();
        if (!token) {
            showMessage('لطفاً توکن TVI خود را وارد کنید.', true);
            return;
        }
        connectBtn.disabled = true;
        connectBtn.textContent = 'در حال اتصال…';
        showMessage('در حال بررسی اتصال به https://tvi.ir/api/v1/mcp …', false);
        if (statsEl) statsEl.textContent = '';

        const res = await window.TviMcpClient.connectAndTest(token);
        connectBtn.disabled = false;
        connectBtn.textContent = 'اتصال و تست';
        updateBadge(!!res.ok);

        if (res.ok) {
            showMessage('اتصال به TVI با موفقیت برقرار شد.', false);
            if (statsEl && (res.watchlistCount !== null || res.favoritesCount !== null)) {
                statsEl.textContent = `واچ‌لیست: ${res.watchlistCount ?? '—'} · علاقه‌مندی: ${res.favoritesCount ?? '—'}`;
            }
        } else {
            showMessage(res.error || 'خطا در اتصال به TVI', true);
        }
    }

    if (connectBtn) connectBtn.addEventListener('click', runConnect);
    if (syncBtn) syncBtn.addEventListener('click', runConnect);
    if (disconnectBtn) {
        disconnectBtn.addEventListener('click', () => {
            window.TviMcpClient.clearConnection();
            tokenInput.value = '';
            if (statsEl) statsEl.textContent = '';
            updateBadge(false);
            showMessage('اتصال به TVI قطع و توکن حذف شد.', false);
        });
    }
});
