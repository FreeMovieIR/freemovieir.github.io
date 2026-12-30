(function (document) {
    const PULSE_REPO = 'TheGreatAzizi/Pulse-Download-Manager';
    const RELEASES_API = `https://api.github.com/repos/${PULSE_REPO}/releases/latest`;
    const RELEASES_FALLBACK = `https://github.com/${PULSE_REPO}/releases/latest`;

    const ASSET_MATCHERS = [
        {
            elementId: 'pulse-win-setup-x64',
            test: name => /^pulse-setup-.*-x64\.exe$/i.test(name)
        },
        {
            elementId: 'pulse-win-setup-arm64',
            test: name => /^pulse-setup-.*-arm64\.exe$/i.test(name)
        },
        {
            elementId: 'pulse-win-portable-x64',
            test: name => /^pulse-portable-.*-x64\.exe$/i.test(name)
        },
        {
            elementId: 'pulse-mac-arm64-dmg',
            test: name => /^pulse-.*-macos-arm64\.dmg$/i.test(name)
        },
        {
            elementId: 'pulse-mac-x64-dmg',
            test: name => /^pulse-.*-macos-x64\.dmg$/i.test(name)
        },
        {
            elementId: 'pulse-mac-arm64-zip',
            test: name => /^pulse-.*-macos-arm64\.zip$/i.test(name)
        },
        {
            elementId: 'pulse-linux-appimage',
            test: name => /^pulse-.*-x86_64\.appimage$/i.test(name)
        },
        {
            elementId: 'pulse-linux-deb',
            test: name => /^pulse-.*-amd64\.deb$/i.test(name)
        },
        {
            elementId: 'pulse-android-arm64',
            test: name => /^pulse-.*-android-arm64-v8a\.apk$/i.test(name)
        },
        {
            elementId: 'pulse-android-universal',
            test: name => /^pulse-.*-android\.apk$/i.test(name)
        },
        {
            elementId: 'pulse-ext-chrome-zip',
            secondaryElementId: 'pulse-ext-chrome-zip-secondary',
            test: name => /^pulse-chrome-extension-.*\.zip$/i.test(name)
        },
        {
            elementId: 'pulse-ext-firefox-zip',
            test: name => /^pulse-firefox-extension-.*\.zip$/i.test(name)
        }
    ];

    function formatSize(bytes) {
        if (!bytes || typeof bytes !== 'number') return '';
        if (bytes < 1024 * 1024) {
            return `${Math.max(1, Math.round(bytes / 1024))} KB`;
        }
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    function formatReleaseDate(isoDate) {
        if (!isoDate) return '';
        const date = new Date(isoDate);
        if (Number.isNaN(date.getTime())) return '';
        try {
            return new Intl.DateTimeFormat('fa-IR', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            }).format(date);
        } catch (_) {
            return date.toISOString().slice(0, 10);
        }
    }

    function updateLoadingBar() {
        const loadingBar = document.getElementById('loading-bar');
        if (!loadingBar) return;
        loadingBar.style.width = '100%';
        setTimeout(() => {
            loadingBar.style.width = '0';
        }, 450);
    }

    async function hydratePulseRelease() {
        const versionEl = document.getElementById('pulse-latest-version');
        const metaEl = document.getElementById('pulse-release-meta');
        const allReleasesLink = document.getElementById('pulse-all-releases-link');

        try {
            const response = await fetch(RELEASES_API);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();

            const tag = typeof data.tag_name === 'string' ? data.tag_name : '';
            const htmlUrl = typeof data.html_url === 'string' ? data.html_url : RELEASES_FALLBACK;
            const assets = Array.isArray(data.assets) ? data.assets : [];

            if (versionEl && tag) {
                versionEl.textContent = `آخرین نسخه: ${tag}`;
            }
            if (allReleasesLink) {
                allReleasesLink.href = htmlUrl;
            }
            if (metaEl && tag) {
                const formattedDate = formatReleaseDate(data.published_at);
                metaEl.textContent = formattedDate
                    ? `نسخه ${tag} · منتشرشده در ${formattedDate} · لینک‌های مستقیم از GitHub Releases`
                    : `نسخه ${tag} · لینک‌های مستقیم از GitHub Releases`;
            }

            for (const matcher of ASSET_MATCHERS) {
                const asset = assets.find(
                    item => item && typeof item.name === 'string' && matcher.test(item.name)
                );
                const el = document.getElementById(matcher.elementId);
                if (el && asset && typeof asset.browser_download_url === 'string') {
                    el.href = asset.browser_download_url;
                }
                if (matcher.secondaryElementId) {
                    const secondaryEl = document.getElementById(matcher.secondaryElementId);
                    if (secondaryEl && asset && typeof asset.browser_download_url === 'string') {
                        secondaryEl.href = asset.browser_download_url;
                    }
                }
                const sizeEl = document.querySelector(`[data-size-for="${matcher.elementId}"]`);
                if (sizeEl && asset) {
                    const sizeText = formatSize(asset.size);
                    if (sizeText) {
                        sizeEl.textContent = sizeText;
                    }
                }
            }
        } catch (_) {
            if (versionEl) {
                versionEl.textContent = 'آخرین نسخه در گیت‌هاب';
            }
            if (metaEl) {
                metaEl.textContent = 'برای دریافت جدیدترین فایل‌ها از لینک‌های مستقیم صفحه Releases گیت‌هاب استفاده کنید.';
            }
        }
    }

    window.addEventListener('load', updateLoadingBar);
    hydratePulseRelease();
})(document);
