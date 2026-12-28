// js/detailExtras.js
// Cast row + legal watch providers (TMDb / JustWatch) for detail pages.
(function (window) {
    const esc = s => (window.FreeMovieUI?.escapeHtml || (x => String(x ?? '')))(s);

    function renderCast(credits) {
        const section = document.getElementById('cast-section');
        const row = document.getElementById('cast-row');
        const cast = (credits?.cast || []).filter(person => person.name).slice(0, 12);
        if (!section || !row || cast.length === 0) return;
        row.innerHTML = cast.map(person => {
            const photo = person.profile_path
                ? window.FreeMovieUI.getProxiedImageUrl(person.profile_path, 185)
                : window.FreeMovieUI.DEFAULT_POSTER;
            return `<div class="cast-card">
                <img src="${photo}" alt="${esc(person.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">
                <div class="cast-name">${esc(person.name)}</div>
                ${person.character ? `<div class="cast-role">${esc(person.character)}</div>` : ''}
            </div>`;
        }).join('');
        section.hidden = false;
    }

    async function loadWatchProviders(type, id) {
        const section = document.getElementById('providers-section');
        const container = document.getElementById('watch-providers');
        if (!section || !container || !id || !window.FreeMovieApi) return;
        try {
            const data = await window.FreeMovieApi.json(
                window.FreeMovieApi.tmdbUrl(`${type}/${id}/watch/providers`, { language: 'en-US' })
            );
            const results = data?.results || {};
            const country = results.IR ? 'IR' : (results.US ? 'US' : null);
            if (!country) return;
            const entry = results[country];
            const seen = new Map();
            ['flatrate', 'free', 'ads', 'rent', 'buy'].forEach(kind => {
                (entry[kind] || []).forEach(provider => {
                    if (!seen.has(provider.provider_id)) seen.set(provider.provider_id, provider);
                });
            });
            if (seen.size === 0) return;
            const chips = [...seen.values()].map(provider => {
                const logo = provider.logo_path
                    ? window.FreeMovieUI.getProxiedImageUrl(provider.logo_path, 92)
                    : '';
                return `<span class="provider-chip">${logo ? `<img src="${logo}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${esc(provider.provider_name)}</span>`;
            }).join('');
            container.innerHTML = `<div class="provider-row">${chips}</div>
                <p class="provider-note">دسترسی قانونی ${country === 'IR' ? 'در ایران' : 'در آمریکا (برای ایران اطلاعاتی ثبت نشده)'} — داده از TMDb و JustWatch${entry.link ? ` · <a class="footer-link" href="${esc(entry.link)}" target="_blank" rel="noopener">جزئیات بیشتر</a>` : ''}</p>`;
            section.hidden = false;
        } catch (error) {
            // Legal-provider info is optional; never break the detail page for it.
        }
    }

    window.FreeMovieDetailExtras = { renderCast, loadWatchProviders };
})(window);
