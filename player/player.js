(function (window, document) {
    'use strict';

    const PREFS_KEY = 'fm_player_prefs_v1';
    const PROGRESS_KEY = 'fm_watch_progress_v1';
    const CONTEXT_KEY = 'freeMoviePlayerContext';
    const BOOKMARKS_KEY = 'fm_bookmarks_v1';
    const SUB_API = window.FreeMovieSubtitle;
    const LOGIC = window.FreeMoviePlayerLogic;

    const DEFAULT_PREFS = {
        volume: 1,
        muted: false,
        playbackRate: 1,
        autoNext: true,
        subEnabled: true,
        subSize: 24,
        subColor: '#ffffff',
        subBgAlpha: 0.68,
        subBottom: 12,
        subBold: true,
        subOffset: 0,
        fitMode: 'contain',
        audioBoostDb: 0,
        showRemaining: false
    };

    const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    const FITS = [
        { id: 'contain', label: 'استاندارد (Contain)' },
        { id: 'cover', label: 'پر کردن صفحه (Cover)' },
        { id: 'fill', label: 'کشیده (Fill)' }
    ];

    const state = {
        mode: 'standalone', // 'movie' | 'tv' | 'standalone'
        title: '',
        year: '',
        tmdbId: '',
        imdbId: '',
        backUrl: '',
        currentUrl: '',
        subtitleUrl: '',
        subtitleLabel: '',
        qualities: [], // [{ quality, hint, size, url }]
        activeQualityIndex: -1,
        seasons: [], // [{ name, episodes: [{ name, order, size, url }] }]
        seasonIndex: 0,
        episodeIndex: 0,
        cues: [],
        embeddedCues: [],
        hls: null,
        hlsLevels: [],
        activeHlsLevel: -1,
        prefs: loadPrefs(),
        idleTimer: null,
        toastTimer: null,
        seekFlashTimer: null,
        autoNextTimer: null,
        autoNextRemaining: 0,
        autoNextDismissedForEp: '',
        resumePromptTarget: null,
        isDraggingProgress: false,
        lastSavedAt: 0,
        activeDrawer: '',
        reconnectAttempts: 0,
        reconnectTimer: null,
        sleepMinutes: 0,
        sleepEndsAt: 0,
        sleepTimer: null,
        audioCtx: null,
        gainNode: null,
        mediaSrcNode: null,
        audioBoostFailed: false,
        brightness: 1,
        gestureHudTimer: null
    };

    // Cached DOM references
    const el = {};

    function cacheDom() {
        const ids = [
            'player-layout', 'player-shell', 'video', 'subtitle-layer',
            'top-title', 'top-chip', 'now-title', 'now-meta', 'back-link', 'bandersnatch-link',
            'header-sub', 'toast', 'seek-left', 'seek-right',
            'spinner', 'big-play', 'error-card', 'error-title', 'error-msg',
            'error-retry', 'error-download',
            'resume-prompt', 'resume-desc', 'resume-yes', 'resume-no',
            'autonext-prompt', 'autonext-desc', 'autonext-now', 'autonext-cancel',
            'progress-wrap', 'progress-buffered', 'progress-played', 'progress-thumb', 'progress-tooltip',
            'btn-play', 'btn-prev-ep', 'btn-next-ep', 'btn-rew', 'btn-fwd',
            'btn-mute', 'volume-slider', 'time-display',
            'btn-sub', 'sub-popover', 'sub-toggle-check', 'sub-offset-val',
            'sub-offset-minus', 'sub-offset-plus', 'sub-offset-reset',
            'sub-size', 'sub-size-val', 'sub-bg', 'sub-bg-val', 'sub-bottom', 'sub-bottom-val',
            'sub-color', 'sub-bold', 'sub-file-input', 'sub-status', 'sub-clear',
            'btn-quality', 'quality-label', 'quality-popover', 'quality-list',
            'btn-settings', 'settings-popover', 'speed-list', 'fit-list', 'boost-list', 'autonext-check',
            'btn-pip', 'btn-fullscreen', 'btn-shortcuts', 'btn-watch-party', 'btn-siderow',
            'episodes-sidebar', 'season-select', 'episode-list', 'ep-count-badge',
            'quality-card', 'quality-pills',
            'input-video-url', 'input-sub-url', 'btn-load-manual', 'btn-load-sub-url',
            'shortcuts-modal', 'shortcuts-close',
            'brightness-overlay', 'gesture-hud', 'gesture-hud-label', 'gesture-hud-bar', 'gesture-hud-fill',
            'sleep-chip', 'sleep-chip-text', 'finish-chip', 'btn-skip-intro',
            'player-drawer', 'drawer-title', 'drawer-body', 'drawer-close',
            'btn-drawer-episodes', 'btn-drawer-bookmarks', 'btn-drawer-sleep', 'btn-drawer-info',
            'error-switch-quality'
        ];
        ids.forEach(id => {
            el[id] = document.getElementById(id);
        });
    }

    // ---- Persistence ----
    function loadPrefs() {
        try {
            const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
            return { ...DEFAULT_PREFS, ...raw };
        } catch {
            return { ...DEFAULT_PREFS };
        }
    }

    function savePrefs() {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
        } catch {
            // ignore storage quota errors
        }
    }

    function loadAllProgress() {
        try {
            return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {};
        } catch {
            return {};
        }
    }

    function saveAllProgress(map) {
        try {
            localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
        } catch {
            // ignore
        }
    }

    function progressKeyForCurrent() {
        if (state.mode === 'tv' && (state.tmdbId || state.title)) {
            const id = state.tmdbId || state.title;
            return `tv:${id}:s${state.seasonIndex}:e${state.episodeIndex}`;
        }
        if (state.mode === 'movie' && (state.tmdbId || state.title)) {
            return `movie:${state.tmdbId || state.title}`;
        }
        return state.currentUrl ? `url:${state.currentUrl.slice(0, 120)}` : '';
    }

    function episodeWatchedKey(sIdx, eIdx) {
        const id = state.tmdbId || state.title || 'series';
        return `tv:${id}:s${sIdx}:e${eIdx}`;
    }

    function getSavedProgress(key) {
        if (!key) return null;
        return loadAllProgress()[key] || null;
    }

    function persistProgress(force = false) {
        const v = el.video;
        if (!v || !Number.isFinite(v.duration) || v.duration <= 30) return;
        const now = Date.now();
        if (!force && now - state.lastSavedAt < 5000) return;
        state.lastSavedAt = now;

        const key = progressKeyForCurrent();
        if (!key) return;
        const map = loadAllProgress();
        const ratio = v.currentTime / v.duration;
        map[key] = {
            time: Math.floor(v.currentTime),
            duration: Math.floor(v.duration),
            watched: ratio >= 0.9,
            updatedAt: now,
            seasonIndex: state.seasonIndex,
            episodeIndex: state.episodeIndex
        };
        saveAllProgress(map);
    }

    // ---- Formatting & Helpers ----
    function formatTime(sec) {
        if (!Number.isFinite(sec) || sec < 0) return '00:00';
        const s = Math.floor(sec);
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const r = s % 60;
        if (h > 0) {
            return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
        }
        return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    function safeHttpUrl(raw) {
        try {
            const u = new URL(String(raw || '').trim());
            return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
        } catch {
            return '';
        }
    }

    function showToast(text) {
        if (!el.toast) return;
        el.toast.textContent = text;
        el.toast.classList.add('is-visible');
        clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => {
            el.toast.classList.remove('is-visible');
        }, 2000);
    }

    function flashSeek(dir, text) {
        const node = dir === 'left' ? el['seek-left'] : el['seek-right'];
        if (!node) return;
        node.querySelector('span').textContent = text;
        node.classList.add('is-visible');
        clearTimeout(state.seekFlashTimer);
        state.seekFlashTimer = setTimeout(() => {
            node.classList.remove('is-visible');
        }, 550);
    }

    function showError(title, msg, downloadUrl) {
        el.spinner.hidden = true;
        el['big-play'].hidden = true;
        el['error-card'].hidden = false;
        el['error-title'].textContent = title || 'خطا در پخش ویدیو';
        el['error-msg'].textContent = msg || 'بارگذاری ویدیو ناموفق بود. ممکن است لینک منقضی شده باشد یا مرورگر این فرمت را پشتیبانی نکند.';
        if (el['error-switch-quality']) {
            el['error-switch-quality'].hidden = !(state.qualities.length > 1 || state.hlsLevels.length > 1);
        }
        if (downloadUrl && el['error-download']) {
            el['error-download'].href = downloadUrl;
            el['error-download'].hidden = false;
        } else if (el['error-download']) {
            el['error-download'].hidden = true;
        }
    }

    function hideError() {
        if (el['error-card']) el['error-card'].hidden = true;
    }

    function setLoading(isLoading) {
        if (el.spinner) el.spinner.hidden = !isLoading;
        if (isLoading && el['big-play']) el['big-play'].hidden = true;
    }

    function closeAllPopovers(except = null) {
        ['sub-popover', 'quality-popover', 'settings-popover'].forEach(id => {
            const p = el[id];
            if (p && p !== except) p.hidden = true;
        });
    }

    function togglePopover(popover) {
        if (!popover) return;
        const willOpen = popover.hidden;
        closeAllPopovers(willOpen ? popover : null);
        popover.hidden = !willOpen;
        resetIdleTimer();
    }

    // ---- Subtitle Styling & Rendering (Vazirmatn guaranteed) ----
    function applySubtitleStyles() {
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--fm-sub-size', `${state.prefs.subSize}px`);
        rootStyle.setProperty('--fm-sub-color', state.prefs.subColor);
        rootStyle.setProperty('--fm-sub-bg-alpha', String(state.prefs.subBgAlpha));
        rootStyle.setProperty('--fm-sub-bottom', `${state.prefs.subBottom}%`);
        rootStyle.setProperty('--fm-sub-weight', state.prefs.subBold ? '700' : '500');

        if (el['sub-toggle-check']) el['sub-toggle-check'].checked = state.prefs.subEnabled;
        if (el['sub-size']) el['sub-size'].value = String(state.prefs.subSize);
        if (el['sub-size-val']) el['sub-size-val'].textContent = `${state.prefs.subSize}px`;
        if (el['sub-bg']) el['sub-bg'].value = String(Math.round(state.prefs.subBgAlpha * 100));
        if (el['sub-bg-val']) el['sub-bg-val'].textContent = `${Math.round(state.prefs.subBgAlpha * 100)}%`;
        if (el['sub-bottom']) el['sub-bottom'].value = String(state.prefs.subBottom);
        if (el['sub-bottom-val']) el['sub-bottom-val'].textContent = `${state.prefs.subBottom}%`;
        if (el['sub-color']) el['sub-color'].value = state.prefs.subColor;
        if (el['sub-bold']) el['sub-bold'].checked = !!state.prefs.subBold;
        if (el['sub-offset-val']) {
            const o = state.prefs.subOffset;
            el['sub-offset-val'].textContent = `${o > 0 ? '+' : ''}${o.toFixed(1)}s`;
        }
        if (el['btn-sub']) el['btn-sub'].classList.toggle('is-active', state.prefs.subEnabled);
        renderActiveSubtitleCues();
    }

    function renderActiveSubtitleCues() {
        const layer = el['subtitle-layer'];
        if (!layer) return;
        if (!state.prefs.subEnabled) {
            layer.innerHTML = '';
            return;
        }

        let linesToShow = [];
        if (state.cues.length > 0 && SUB_API) {
            const active = SUB_API.getActiveCues(state.cues, el.video.currentTime, state.prefs.subOffset);
            linesToShow = active.map(c => c.text);
        } else if (state.embeddedCues.length > 0) {
            linesToShow = state.embeddedCues;
        }

        if (!linesToShow.length) {
            layer.innerHTML = '';
            return;
        }

        layer.innerHTML = '';
        for (const rawLine of linesToShow) {
            const sanitized = SUB_API ? SUB_API.sanitizeSubtitleText(rawLine) : rawLine;
            const span = document.createElement('div');
            span.className = 'fm-subtitle-line';
            span.dir = SUB_API ? SUB_API.detectDirection(sanitized) : 'rtl';
            span.textContent = sanitized;
            layer.appendChild(span);
        }
    }

    function updateSubStatus(text) {
        if (el['sub-status']) el['sub-status'].textContent = text;
    }

    function loadSubtitleFromText(rawText, label = 'زیرنویس بارگذاری شد') {
        if (!SUB_API) return;
        const cues = SUB_API.parseSubtitles(rawText);
        if (!cues.length) {
            updateSubStatus('خطا: فرمت زیرنویس نامعتبر است');
            showToast('فایل زیرنویس معتبر نیست');
            return;
        }
        state.cues = cues;
        state.prefs.subEnabled = true;
        savePrefs();
        applySubtitleStyles();
        const cleanLabel = SUB_API.stripForTrackLabel(label) || 'زیرنویس فارسی';
        state.subtitleLabel = cleanLabel;
        updateSubStatus(`${cleanLabel} (${cues.length} خط · فونت وزیرمتن · فیلتر فیری مووی فعال)`);
        showToast('زیرنویس با موفقیت اعمال شد');
    }

    async function loadSubtitleFromUrl(rawUrl) {
        const safe = safeHttpUrl(rawUrl);
        if (!safe) {
            showToast('لینک زیرنویس نامعتبر است');
            return;
        }
        state.subtitleUrl = safe;
        if (el['input-sub-url']) el['input-sub-url'].value = safe;
        updateSubStatus('در حال دریافت و پاکسازی زیرنویس...');
        try {
            const res = await fetch(safe);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = await res.arrayBuffer();
            const text = SUB_API ? SUB_API.decodeSubtitleBytes(buf) : new TextDecoder('utf-8').decode(buf);
            const fileName = safe.split('/').pop().split('?')[0] || 'زیرنویس';
            loadSubtitleFromText(text, fileName);
        } catch (err) {
            console.warn('Subtitle URL fetch failed:', err);
            updateSubStatus('دریافت مستقیم زیرنویس به‌خاطر CORS مسدود شد؛ فایل .srt یا .vtt را آپلود یا روی پلیر رها کنید.');
            showToast('خطای CORS زیرنویس — فایل را آپلود کنید');
        }
    }

    function handleSubtitleFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const buf = reader.result;
            const text = SUB_API ? SUB_API.decodeSubtitleBytes(buf) : new TextDecoder('utf-8').decode(buf);
            loadSubtitleFromText(text, file.name);
        };
        reader.onerror = () => {
            showToast('خطا در خواندن فایل زیرنویس');
        };
        reader.readAsArrayBuffer(file);
    }

    function clearSubtitle() {
        state.cues = [];
        state.subtitleUrl = '';
        state.subtitleLabel = '';
        if (el['input-sub-url']) el['input-sub-url'].value = '';
        if (el['sub-file-input']) el['sub-file-input'].value = '';
        updateSubStatus('بدون زیرنویس');
        renderActiveSubtitleCues();
        showToast('زیرنویس حذف شد');
    }

    function attachEmbeddedTrackSanitizer() {
        const v = el.video;
        if (!v || !v.textTracks) return;
        const bindTrack = track => {
            if (!track || track.__fmBound) return;
            track.__fmBound = true;
            // Always hide native rendering so raw unsanitized cues never show
            track.mode = 'hidden';
            track.addEventListener('cuechange', () => {
                if (state.cues.length > 0) return;
                const active = track.activeCues ? Array.from(track.activeCues) : [];
                state.embeddedCues = active.map(c => (c.text || '').trim()).filter(Boolean);
                renderActiveSubtitleCues();
            });
        };
        Array.from(v.textTracks).forEach(bindTrack);
        v.textTracks.addEventListener('addtrack', e => bindTrack(e.track));
    }

    // ---- HLS & Video Loading ----
    function destroyHls() {
        if (state.hls) {
            try { state.hls.destroy(); } catch { /* ignore */ }
            state.hls = null;
        }
        state.hlsLevels = [];
        state.activeHlsLevel = -1;
    }

    function loadHlsScript() {
        if (window.Hls) return Promise.resolve(window.Hls);
        return new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-fm-hls]');
            if (existing) {
                existing.addEventListener('load', () => resolve(window.Hls));
                existing.addEventListener('error', reject);
                return;
            }
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js';
            s.async = true;
            s.setAttribute('data-fm-hls', '1');
            s.onload = () => resolve(window.Hls);
            s.onerror = () => reject(new Error('Failed to load hls.js'));
            document.head.appendChild(s);
        });
    }

    async function loadMediaSource(rawUrl, options = {}) {
        const url = safeHttpUrl(rawUrl);
        if (!url) {
            showError('لینک نامعتبر', 'آدرس ویدیو معتبر نیست. لطفاً یک لینک مستقیم MP4 / MKV / WebM / M3U8 وارد کنید.');
            return;
        }

        const { preserveTime = false, resumeTime = 0, autoplay = true } = options;
        const v = el.video;
        const prevTime = preserveTime ? v.currentTime : resumeTime;
        const wasPaused = preserveTime ? v.paused : !autoplay;

        hideError();
        hideAutoNext();
        clearReconnectTimer();
        state.reconnectAttempts = 0;
        setLoading(true);
        destroyHls();

        state.currentUrl = url;
        if (el['input-video-url']) el['input-video-url'].value = url;

        const isHls = /\.m3u8(\?|$)/i.test(url);

        if (isHls && !v.canPlayType('application/vnd.apple.mpegurl')) {
            try {
                const HlsLib = await loadHlsScript();
                if (HlsLib && HlsLib.isSupported()) {
                    const hls = new HlsLib({ enableWorker: true, lowLatencyMode: false });
                    state.hls = hls;
                    hls.loadSource(url);
                    hls.attachMedia(v);
                    hls.on(HlsLib.Events.MANIFEST_PARSED, (_, data) => {
                        state.hlsLevels = data.levels || [];
                        state.activeHlsLevel = -1;
                        renderQualityControls();
                        v.playbackRate = state.prefs.playbackRate;
                        if (prevTime > 0) v.currentTime = prevTime;
                        setLoading(false);
                        if (!wasPaused) v.play().catch(() => {});
                    });
                    hls.on(HlsLib.Events.ERROR, (_, data) => {
                        if (data.fatal) {
                            showError('خطا در پخش HLS', 'جریان ویدیو قابل دریافت نیست یا قطع شده است.', url);
                        }
                    });
                    return;
                }
            } catch (err) {
                console.warn('HLS fallback error:', err);
            }
        }

    const STREAM_PROXY_BASE = 'https://freemovie-stream-proxy.pluginyoast.workers.dev/proxy?url=';

    function resolvePlaybackUrl(rawUrl) {
        if (!rawUrl) return rawUrl;
        if (window.location.protocol === 'https:' && /^http:\/\//i.test(rawUrl)) {
            return `${STREAM_PROXY_BASE}${encodeURIComponent(rawUrl)}`;
        }
        return rawUrl;
    }

        const playbackUrl = resolvePlaybackUrl(url);
        v.src = playbackUrl;
        v.load();

        const onReady = () => {
            v.removeEventListener('loadedmetadata', onReady);
            v.playbackRate = state.prefs.playbackRate;
            v.volume = state.prefs.volume;
            v.muted = state.prefs.muted;
            if (prevTime > 0 && Number.isFinite(v.duration) && prevTime < v.duration - 2) {
                try { v.currentTime = prevTime; } catch { /* ignore */ }
            }
            setLoading(false);
            if (!wasPaused) {
                v.play().catch(() => {
                    el['big-play'].hidden = false;
                });
            } else {
                el['big-play'].hidden = false;
            }
            if (!preserveTime && prevTime === 0) checkResumePrompt();
            renderQualityControls();
            updateTimeUi();
        };

        v.addEventListener('loadedmetadata', onReady, { once: true });
    }

    // ---- Quality Switcher (Movies + HLS ABR) ----
    function renderQualityControls() {
        const listEl = el['quality-list'];
        const pillsEl = el['quality-pills'];
        const labelEl = el['quality-label'];
        const cardEl = el['quality-card'];
        if (!listEl) return;

        listEl.innerHTML = '';
        if (pillsEl) pillsEl.innerHTML = '';

        // Case 1: Movie multi-quality links
        if (state.qualities.length > 0) {
            if (cardEl) cardEl.hidden = false;
            state.qualities.forEach((item, idx) => {
                const isSelected = idx === state.activeQualityIndex;
                const cleanHint = SUB_API ? SUB_API.stripForTrackLabel(item.hint || '') : (item.hint || '');
                const mainText = item.quality || cleanHint || `کیفیت ${idx + 1}`;
                const metaText = [item.quality && cleanHint ? cleanHint : '', item.size].filter(Boolean).join(' · ');

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `fm-menu-item${isSelected ? ' is-selected' : ''}`;
                btn.innerHTML = `<span>${escapeHtml(mainText)}</span><span class="fm-menu-sub">${escapeHtml(metaText)}</span>`;
                btn.addEventListener('click', () => {
                    selectMovieQuality(idx);
                    closeAllPopovers();
                });
                listEl.appendChild(btn);

                if (pillsEl) {
                    const pill = document.createElement('button');
                    pill.type = 'button';
                    pill.className = `fm-quality-pill${isSelected ? ' is-active' : ''}`;
                    pill.textContent = metaText ? `${mainText} (${metaText})` : mainText;
                    pill.addEventListener('click', () => selectMovieQuality(idx));
                    pillsEl.appendChild(pill);
                }
            });

            const active = state.qualities[state.activeQualityIndex] || state.qualities[0];
            if (labelEl) labelEl.textContent = active?.quality || 'کیفیت';
            if (el['top-chip']) {
                el['top-chip'].textContent = active?.quality || 'HD';
                el['top-chip'].hidden = false;
            }
            return;
        }

        // Case 2: HLS adaptive levels
        if (state.hlsLevels.length > 0 && state.hls) {
            if (cardEl) cardEl.hidden = false;
            const autoBtn = document.createElement('button');
            autoBtn.type = 'button';
            autoBtn.className = `fm-menu-item${state.activeHlsLevel === -1 ? ' is-selected' : ''}`;
            autoBtn.innerHTML = `<span>خودکار</span><span class="fm-menu-sub">Auto</span>`;
            autoBtn.addEventListener('click', () => {
                state.activeHlsLevel = -1;
                state.hls.currentLevel = -1;
                renderQualityControls();
                showToast('کیفیت: خودکار');
                closeAllPopovers();
            });
            listEl.appendChild(autoBtn);

            state.hlsLevels
                .map((lvl, idx) => ({ lvl, idx }))
                .sort((a, b) => (b.lvl.height || 0) - (a.lvl.height || 0))
                .forEach(({ lvl, idx }) => {
                    const label = lvl.height ? `${lvl.height}p` : `سطح ${idx + 1}`;
                    const br = lvl.bitrate ? `${Math.round(lvl.bitrate / 1000)} kbps` : '';
                    const isSelected = state.activeHlsLevel === idx;
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `fm-menu-item${isSelected ? ' is-selected' : ''}`;
                    btn.innerHTML = `<span>${escapeHtml(label)}</span><span class="fm-menu-sub">${escapeHtml(br)}</span>`;
                    btn.addEventListener('click', () => {
                        state.activeHlsLevel = idx;
                        state.hls.currentLevel = idx;
                        renderQualityControls();
                        showToast(`کیفیت: ${label}`);
                        closeAllPopovers();
                    });
                    listEl.appendChild(btn);
                });

            const activeLbl = state.activeHlsLevel === -1
                ? 'خودکار'
                : `${state.hlsLevels[state.activeHlsLevel]?.height || ''}p`;
            if (labelEl) labelEl.textContent = activeLbl;
            return;
        }

        // Case 3: Single direct source
        if (cardEl) cardEl.hidden = true;
        if (labelEl) labelEl.textContent = 'کیفیت';
        listEl.innerHTML = '<div class="fm-note-text" style="padding:8px;">کیفیت دیگری برای این لینک موجود نیست.</div>';
    }

    function selectMovieQuality(idx) {
        if (idx < 0 || idx >= state.qualities.length) return;
        if (idx === state.activeQualityIndex && el.video.src) return;
        state.activeQualityIndex = idx;
        const item = state.qualities[idx];
        showToast(`تغییر کیفیت به ${item.quality || item.hint || idx + 1}`);
        loadMediaSource(item.url, { preserveTime: true });
        renderQualityControls();
    }

    // ---- Series Navigation (Seasons / Episodes / Prev / Next / Auto-Next) ----
    function getFlatEpisodes() {
        const list = [];
        state.seasons.forEach((s, sIdx) => {
            (s.episodes || []).forEach((ep, eIdx) => {
                list.push({ sIdx, eIdx, seasonName: s.name, ep });
            });
        });
        return list;
    }

    function getCurrentFlatIndex() {
        return getFlatEpisodes().findIndex(x => x.sIdx === state.seasonIndex && x.eIdx === state.episodeIndex);
    }

    function updateEpisodeNavButtons() {
        const isSeries = state.mode === 'tv' && state.seasons.length > 0;
        const prevBtn = el['btn-prev-ep'];
        const nextBtn = el['btn-next-ep'];
        if (!prevBtn || !nextBtn) return;

        if (!isSeries) {
            prevBtn.hidden = true;
            nextBtn.hidden = true;
            return;
        }

        const flat = getFlatEpisodes();
        const idx = getCurrentFlatIndex();
        prevBtn.hidden = false;
        nextBtn.hidden = false;
        prevBtn.disabled = idx <= 0;
        nextBtn.disabled = idx === -1 || idx >= flat.length - 1;
    }

    function renderEpisodesSidebar() {
        const isSeries = state.mode === 'tv' && state.seasons.length > 0;
        el['episodes-sidebar'].hidden = !isSeries;
        el['player-layout'].classList.toggle('has-sidebar', isSeries);
        if (el['btn-drawer-episodes']) el['btn-drawer-episodes'].hidden = !isSeries;
        if (!isSeries) {
            updateEpisodeNavButtons();
            return;
        }

        const totalEps = state.seasons.reduce((sum, s) => sum + (s.episodes?.length || 0), 0);
        if (el['ep-count-badge']) el['ep-count-badge'].textContent = `${totalEps} قسمت`;

        const select = el['season-select'];
        select.innerHTML = '';
        state.seasons.forEach((s, idx) => {
            const opt = document.createElement('option');
            opt.value = String(idx);
            opt.textContent = `${s.name || `فصل ${idx + 1}`} (${s.episodes.length} قسمت)`;
            if (idx === state.seasonIndex) opt.selected = true;
            select.appendChild(opt);
        });

        const list = el['episode-list'];
        list.innerHTML = '';
        const season = state.seasons[state.seasonIndex];
        const progressMap = loadAllProgress();

        (season?.episodes || []).forEach((ep, eIdx) => {
            const isActive = eIdx === state.episodeIndex;
            const saved = progressMap[episodeWatchedKey(state.seasonIndex, eIdx)];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `fm-ep-item${isActive ? ' is-active' : ''}`;
            const epLabel = ep.name ? `قسمت ${ep.name}` : `قسمت ${ep.order || eIdx + 1}`;
            btn.innerHTML = `
                <span class="fm-ep-name">${escapeHtml(epLabel)}</span>
                <span class="fm-ep-meta">
                    ${saved?.watched ? '<i class="fas fa-check-circle fm-ep-watched" title="تماشا شده"></i>' : ''}
                    ${ep.size ? `<span>${escapeHtml(ep.size)}</span>` : ''}
                </span>`;
            btn.addEventListener('click', () => playEpisode(state.seasonIndex, eIdx));
            list.appendChild(btn);
        });

        updateEpisodeNavButtons();
    }

    function playEpisode(sIdx, eIdx, opts = {}) {
        const season = state.seasons[sIdx];
        const ep = season?.episodes?.[eIdx];
        if (!ep) return;
        state.seasonIndex = sIdx;
        state.episodeIndex = eIdx;
        state.autoNextDismissedForEp = '';
        hideAutoNext();
        updateNowPlayingHeader();
        renderEpisodesSidebar();
        loadMediaSource(ep.url, { preserveTime: false, resumeTime: opts.resumeTime || 0, autoplay: true });
        showToast(`${season.name} · ${ep.name ? `قسمت ${ep.name}` : `قسمت ${eIdx + 1}`}`);
    }

    function goNextEpisode() {
        const flat = getFlatEpisodes();
        const idx = getCurrentFlatIndex();
        if (idx >= 0 && idx < flat.length - 1) {
            const next = flat[idx + 1];
            playEpisode(next.sIdx, next.eIdx);
        }
    }

    function goPrevEpisode() {
        const flat = getFlatEpisodes();
        const idx = getCurrentFlatIndex();
        if (idx > 0) {
            const prev = flat[idx - 1];
            playEpisode(prev.sIdx, prev.eIdx);
        }
    }

    // ---- Continue Watching & Auto-Next Prompts ----
    function checkResumePrompt() {
        const saved = getSavedProgress(progressKeyForCurrent());
        if (!saved || saved.watched || saved.time < 20 || (saved.duration && saved.time > saved.duration - 25)) {
            if (el['resume-prompt']) el['resume-prompt'].hidden = true;
            return;
        }
        state.resumePromptTarget = saved.time;
        if (el['resume-desc']) {
            el['resume-desc'].textContent = `ادامه تماشا از دقیقه ${formatTime(saved.time)}؟`;
        }
        if (el['resume-prompt']) el['resume-prompt'].hidden = false;
    }

    function maybeTriggerAutoNext() {
        if (!state.prefs.autoNext || state.mode !== 'tv') return;
        const flat = getFlatEpisodes();
        const idx = getCurrentFlatIndex();
        if (idx < 0 || idx >= flat.length - 1) return;

        const epKey = `${state.seasonIndex}:${state.episodeIndex}`;
        if (state.autoNextDismissedForEp === epKey) return;
        if (state.autoNextTimer) return;

        const next = flat[idx + 1];
        const nextLabel = `${next.seasonName} · قسمت ${next.ep.name || next.eIdx + 1}`;
        state.autoNextRemaining = 10;
        el['autonext-prompt'].hidden = false;
        el['autonext-desc'].textContent = `پخش خودکار ${nextLabel} تا ${state.autoNextRemaining} ثانیه دیگر...`;

        state.autoNextTimer = setInterval(() => {
            state.autoNextRemaining -= 1;
            if (state.autoNextRemaining <= 0) {
                hideAutoNext();
                goNextEpisode();
            } else {
                el['autonext-desc'].textContent = `پخش خودکار ${nextLabel} تا ${state.autoNextRemaining} ثانیه دیگر...`;
            }
        }, 1000);
    }

    function hideAutoNext(dismiss = false) {
        if (state.autoNextTimer) {
            clearInterval(state.autoNextTimer);
            state.autoNextTimer = null;
        }
        if (dismiss) {
            state.autoNextDismissedForEp = `${state.seasonIndex}:${state.episodeIndex}`;
        }
        if (el['autonext-prompt']) el['autonext-prompt'].hidden = true;
    }

    // ---- Header & Meta ----
    function updateNowPlayingHeader() {
        const displayTitle = state.title || 'پخش آنلاین فیری مووی';
        if (el['now-title']) el['now-title'].textContent = displayTitle;
        if (el['header-sub']) el['header-sub'].textContent = displayTitle;
        if (el['top-title']) {
            if (state.mode === 'tv' && state.seasons[state.seasonIndex]?.episodes?.[state.episodeIndex]) {
                const s = state.seasons[state.seasonIndex];
                const ep = s.episodes[state.episodeIndex];
                el['top-title'].textContent = `${displayTitle} — ${s.name} · قسمت ${ep.name || state.episodeIndex + 1}`;
            } else {
                el['top-title'].textContent = displayTitle;
            }
        }
        if (el['now-meta']) {
            const parts = [];
            if (state.year) parts.push(`<span class="fm-badge">${escapeHtml(state.year)}</span>`);
            if (state.mode === 'tv' && state.seasons[state.seasonIndex]?.episodes?.[state.episodeIndex]) {
                const s = state.seasons[state.seasonIndex];
                const ep = s.episodes[state.episodeIndex];
                parts.push(`<span class="fm-badge">${escapeHtml(s.name)} · قسمت ${escapeHtml(ep.name || state.episodeIndex + 1)}</span>`);
            } else if (state.mode === 'movie') {
                parts.push(`<span class="fm-badge">فیلم</span>`);
            }
            parts.push(`<span>فونت زیرنویس: وزیرمتن · برندسازی: فیری مووی</span>`);
            el['now-meta'].innerHTML = parts.join('');
        }
        if (el['back-link']) {
            if (state.backUrl) {
                el['back-link'].href = state.backUrl;
                el['back-link'].hidden = false;
            } else if (state.tmdbId) {
                el['back-link'].href = state.mode === 'tv'
                    ? `/series/?id=${encodeURIComponent(state.tmdbId)}`
                    : `/movie/?id=${encodeURIComponent(state.tmdbId)}`;
                el['back-link'].hidden = false;
            } else {
                el['back-link'].hidden = true;
            }
        }
        if (el['bandersnatch-link']) {
            const isBandersnatch = String(state.tmdbId || '') === '569547'
                || String(state.imdbId || '').toLowerCase() === 'tt9495224';
            if (isBandersnatch) {
                const base = 'https://freemovieir.github.io/BandersnatchInteractive/';
                el['bandersnatch-link'].href = state.currentUrl
                    ? `${base}?src=${encodeURIComponent(state.currentUrl)}`
                    : base;
                el['bandersnatch-link'].hidden = false;
            } else {
                el['bandersnatch-link'].hidden = true;
            }
        }
        document.title = `${displayTitle} | پلیر فیری مووی`;
    }

    // ---- Settings Menu ----
    function renderSettingsMenu() {
        if (el['speed-list']) {
            el['speed-list'].innerHTML = '';
            SPEEDS.forEach(spd => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `fm-menu-item${state.prefs.playbackRate === spd ? ' is-selected' : ''}`;
                btn.innerHTML = `<span>${spd === 1 ? 'عادی (1x)' : `${spd}x`}</span>`;
                btn.addEventListener('click', () => {
                    setPlaybackRate(spd);
                    renderSettingsMenu();
                    closeAllPopovers();
                });
                el['speed-list'].appendChild(btn);
            });
        }
        if (el['fit-list']) {
            el['fit-list'].innerHTML = '';
            FITS.forEach(fit => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `fm-menu-item${state.prefs.fitMode === fit.id ? ' is-selected' : ''}`;
                btn.innerHTML = `<span>${fit.label}</span>`;
                btn.addEventListener('click', () => {
                    setFitMode(fit.id);
                    renderSettingsMenu();
                    closeAllPopovers();
                });
                el['fit-list'].appendChild(btn);
            });
        }
        if (el['autonext-check']) el['autonext-check'].checked = !!state.prefs.autoNext;
        renderBoostButtons();
    }

    function renderBoostButtons() {
        if (!el['boost-list']) return;
        const opts = LOGIC ? LOGIC.AUDIO_BOOST_DB_OPTIONS : [0, 3, 6, 9];
        el['boost-list'].innerHTML = '';
        opts.forEach(db => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `fm-chip-btn${(state.prefs.audioBoostDb || 0) === db ? ' is-active' : ''}`;
            btn.textContent = db === 0 ? 'عادی' : `+${db}dB`;
            btn.addEventListener('click', () => {
                applyAudioBoost(db);
                renderBoostButtons();
            });
            el['boost-list'].appendChild(btn);
        });
    }

    function applyAudioBoost(db) {
        const nextDb = Number(db) || 0;
        state.prefs.audioBoostDb = nextDb;
        savePrefs();
        if (nextDb === 0 && !state.gainNode) {
            showToast('تقویت صدا: عادی');
            return;
        }
        try {
            if (state.currentUrl) {
                const mediaOrigin = new URL(state.currentUrl, window.location.href).origin;
                if (mediaOrigin !== window.location.origin) {
                    state.audioBoostFailed = true;
                }
            }
        } catch {
            // ignore
        }
        if (state.audioBoostFailed) {
            showToast('تقویت صدا برای این سرور به‌دلیل محدودیت مرورگر فعال نمی‌شود');
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!state.audioCtx) {
                state.audioCtx = new AudioCtx();
                state.mediaSrcNode = state.audioCtx.createMediaElementSource(el.video);
                state.gainNode = state.audioCtx.createGain();
                state.mediaSrcNode.connect(state.gainNode);
                state.gainNode.connect(state.audioCtx.destination);
            }
            if (state.audioCtx.state === 'suspended') {
                state.audioCtx.resume().catch(() => {});
            }
            const gainVal = LOGIC ? LOGIC.dbToGain(nextDb) : Math.pow(10, nextDb / 20);
            state.gainNode.gain.value = gainVal;
            showToast(nextDb === 0 ? 'تقویت صدا: عادی' : `تقویت صدا: +${nextDb}dB`);
        } catch {
            state.audioBoostFailed = true;
            showToast('تقویت صدا در این پخش پشتیبانی نمی‌شود');
        }
    }

    // ---- Android-Style Bookmarks, Sleep Timer, Auto-Reconnect, Drawer ----
    function loadAllBookmarks() {
        try {
            return JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '{}') || {};
        } catch {
            return {};
        }
    }

    function saveAllBookmarks(map) {
        try {
            localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(map));
        } catch {
            // ignore
        }
    }

    function getCurrentBookmarks() {
        const key = progressKeyForCurrent();
        if (!key) return [];
        const raw = loadAllBookmarks()[key] || [];
        return LOGIC ? LOGIC.sortBookmarks(raw) : raw;
    }

    function addCurrentBookmark() {
        const key = progressKeyForCurrent();
        const cur = Number.isFinite(el.video.currentTime) ? Math.floor(el.video.currentTime) : 0;
        if (!key || cur <= 0) {
            showToast('ابتدا پخش ویدیو را شروع کنید');
            return;
        }
        const map = loadAllBookmarks();
        const list = Array.isArray(map[key]) ? map[key] : [];
        if (list.some(b => Math.abs(b.time - cur) <= 3)) {
            showToast('این لحظه قبلاً نشانک‌گذاری شده است');
            return;
        }
        list.push({
            id: `bm_${Date.now()}`,
            time: cur,
            label: `نشانک در ${formatTime(cur)}`
        });
        map[key] = LOGIC ? LOGIC.sortBookmarks(list) : list;
        saveAllBookmarks(map);
        showToast(`نشانک ذخیره شد: ${formatTime(cur)}`);
        if (state.activeDrawer === 'bookmarks') renderDrawer();
    }

    function deleteBookmark(id) {
        const key = progressKeyForCurrent();
        if (!key) return;
        const map = loadAllBookmarks();
        map[key] = (map[key] || []).filter(b => b.id !== id);
        saveAllBookmarks(map);
        if (state.activeDrawer === 'bookmarks') renderDrawer();
    }

    function setSleepTimer(minutes) {
        clearInterval(state.sleepTimer);
        state.sleepTimer = null;
        state.sleepMinutes = Number(minutes) || 0;
        if (state.sleepMinutes <= 0) {
            state.sleepEndsAt = 0;
            updateSleepUi();
            showToast('تایمر خواب خاموش شد');
            if (state.activeDrawer === 'sleep') renderDrawer();
            return;
        }
        state.sleepEndsAt = Date.now() + state.sleepMinutes * 60 * 1000;
        updateSleepUi();
        showToast(`تایمر خواب تنظیم شد: ${state.sleepMinutes} دقیقه`);
        state.sleepTimer = setInterval(() => {
            const remMs = state.sleepEndsAt - Date.now();
            if (remMs <= 0) {
                clearInterval(state.sleepTimer);
                state.sleepTimer = null;
                state.sleepMinutes = 0;
                state.sleepEndsAt = 0;
                el.video.pause();
                showToast('تایمر خواب به پایان رسید — پخش متوقف شد');
                updateSleepUi();
                if (state.activeDrawer === 'sleep') renderDrawer();
                return;
            }
            updateSleepUi();
        }, 1000);
        if (state.activeDrawer === 'sleep') renderDrawer();
    }

    function updateSleepUi() {
        const active = state.sleepEndsAt > Date.now();
        if (el['btn-drawer-sleep']) el['btn-drawer-sleep'].classList.toggle('is-active', active);
        if (!el['sleep-chip'] || !el['sleep-chip-text']) return;
        if (!active) {
            el['sleep-chip'].hidden = true;
            return;
        }
        const remSec = Math.ceil((state.sleepEndsAt - Date.now()) / 1000);
        el['sleep-chip'].hidden = false;
        el['sleep-chip-text'].textContent = formatTime(remSec);
    }

    function clearReconnectTimer() {
        if (state.reconnectTimer) {
            clearTimeout(state.reconnectTimer);
            state.reconnectTimer = null;
        }
    }

    function tryAutoReconnect() {
        const maxAttempts = LOGIC ? LOGIC.MAX_AUTO_RECONNECT_ATTEMPTS : 3;
        if (!state.currentUrl || state.reconnectAttempts >= maxAttempts) {
            return false;
        }
        state.reconnectAttempts += 1;
        const delay = LOGIC ? LOGIC.reconnectBackoffMs(state.reconnectAttempts) : 2000 * state.reconnectAttempts;
        const savedTime = Number.isFinite(el.video.currentTime) ? el.video.currentTime : 0;
        setLoading(true);
        showToast(`تلاش مجدد برای اتصال (${state.reconnectAttempts}/${maxAttempts})...`);
        clearReconnectTimer();
        state.reconnectTimer = setTimeout(() => {
            loadMediaSource(state.currentUrl, { preserveTime: false, resumeTime: savedTime, autoplay: true });
        }, delay);
        return true;
    }

    function showGestureHud(label, fraction = null) {
        if (!el['gesture-hud'] || !el['gesture-hud-label']) return;
        el['gesture-hud-label'].textContent = label;
        if (fraction == null) {
            el['gesture-hud-bar'].hidden = true;
        } else {
            el['gesture-hud-bar'].hidden = false;
            el['gesture-hud-fill'].style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
        }
        el['gesture-hud'].hidden = false;
        clearTimeout(state.gestureHudTimer);
        state.gestureHudTimer = setTimeout(() => {
            el['gesture-hud'].hidden = true;
        }, 850);
    }

    function toggleDrawer(kind) {
        if (state.activeDrawer === kind) {
            closeDrawer();
            return;
        }
        closeAllPopovers();
        state.activeDrawer = kind;
        renderDrawer();
        el['player-drawer'].hidden = false;
        resetIdleTimer();
    }

    function closeDrawer() {
        state.activeDrawer = '';
        if (el['player-drawer']) el['player-drawer'].hidden = true;
        ['btn-drawer-episodes', 'btn-drawer-bookmarks', 'btn-drawer-sleep', 'btn-drawer-info'].forEach(id => {
            if (el[id]) el[id].classList.remove('is-active');
        });
    }

    function renderDrawer() {
        const titleEl = el['drawer-title'];
        const bodyEl = el['drawer-body'];
        if (!titleEl || !bodyEl) return;

        ['btn-drawer-episodes', 'btn-drawer-bookmarks', 'btn-drawer-sleep', 'btn-drawer-info'].forEach(id => {
            if (el[id]) el[id].classList.remove('is-active');
        });

        bodyEl.innerHTML = '';

        if (state.activeDrawer === 'episodes') {
            el['btn-drawer-episodes']?.classList.add('is-active');
            titleEl.textContent = 'فصل‌ها و قسمت‌ها';
            if (!state.seasons.length) {
                bodyEl.innerHTML = '<p class="fm-note-text">قسمتی برای نمایش وجود ندارد.</p>';
                return;
            }
            const select = document.createElement('select');
            select.className = 'fm-season-select';
            state.seasons.forEach((s, idx) => {
                const opt = document.createElement('option');
                opt.value = String(idx);
                opt.textContent = `${s.name} (${s.episodes.length} قسمت)`;
                if (idx === state.seasonIndex) opt.selected = true;
                select.appendChild(opt);
            });
            select.addEventListener('change', e => {
                state.seasonIndex = parseInt(e.target.value, 10) || 0;
                renderEpisodesSidebar();
                renderDrawer();
            });
            bodyEl.appendChild(select);

            const progressMap = loadAllProgress();
            const season = state.seasons[state.seasonIndex];
            (season?.episodes || []).forEach((ep, eIdx) => {
                const saved = progressMap[episodeWatchedKey(state.seasonIndex, eIdx)];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `fm-ep-item${eIdx === state.episodeIndex ? ' is-active' : ''}`;
                btn.innerHTML = `
                    <span class="fm-ep-name">${escapeHtml(ep.name ? `قسمت ${ep.name}` : `قسمت ${eIdx + 1}`)}</span>
                    <span class="fm-ep-meta">${saved?.watched ? '<i class="fas fa-check-circle fm-ep-watched"></i>' : ''}${ep.size ? escapeHtml(ep.size) : ''}</span>`;
                btn.addEventListener('click', () => {
                    playEpisode(state.seasonIndex, eIdx);
                    closeDrawer();
                });
                bodyEl.appendChild(btn);
            });
            return;
        }

        if (state.activeDrawer === 'bookmarks') {
            el['btn-drawer-bookmarks']?.classList.add('is-active');
            titleEl.textContent = 'نشانک‌های زمانی';
            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'fm-btn fm-btn-primary';
            addBtn.style.width = '100%';
            addBtn.innerHTML = `<i class="fas fa-bookmark"></i> افزودن نشانک در ${formatTime(el.video.currentTime)}`;
            addBtn.addEventListener('click', addCurrentBookmark);
            bodyEl.appendChild(addBtn);

            const list = getCurrentBookmarks();
            if (!list.length) {
                const empty = document.createElement('p');
                empty.className = 'fm-note-text';
                empty.textContent = 'هنوز نشانکی ذخیره نکرده‌اید. می‌توانید لحظات مهم را اینجا ثبت کنید (کلید L).';
                bodyEl.appendChild(empty);
                return;
            }
            list.forEach(bm => {
                const row = document.createElement('div');
                row.className = 'fm-bookmark-row';
                const jump = document.createElement('button');
                jump.type = 'button';
                jump.className = 'fm-bookmark-jump';
                jump.innerHTML = `<span>${escapeHtml(bm.label || 'نشانک')}</span><span class="fm-bookmark-time">${formatTime(bm.time)}</span>`;
                jump.addEventListener('click', () => {
                    if (Number.isFinite(el.video.duration)) {
                        el.video.currentTime = Math.min(el.video.duration, Math.max(0, bm.time));
                        renderActiveSubtitleCues();
                        updateTimeUi();
                        showToast(`پرش به ${formatTime(bm.time)}`);
                    }
                });
                const del = document.createElement('button');
                del.type = 'button';
                del.className = 'fm-mini-btn';
                del.setAttribute('aria-label', 'حذف نشانک');
                del.innerHTML = '<i class="fas fa-trash"></i>';
                del.addEventListener('click', () => deleteBookmark(bm.id));
                row.appendChild(jump);
                row.appendChild(del);
                bodyEl.appendChild(row);
            });
            return;
        }

        if (state.activeDrawer === 'sleep') {
            el['btn-drawer-sleep']?.classList.add('is-active');
            titleEl.textContent = 'تایمر خواب';
            const opts = LOGIC ? LOGIC.SLEEP_TIMER_MINUTES : [0, 15, 30, 60, 90];
            opts.forEach(min => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `fm-menu-item${state.sleepMinutes === min ? ' is-selected' : ''}`;
                btn.innerHTML = `<span>${min === 0 ? 'خاموش' : `${min} دقیقه`}</span>`;
                btn.addEventListener('click', () => setSleepTimer(min));
                bodyEl.appendChild(btn);
            });
            const note = document.createElement('p');
            note.className = 'fm-note-text';
            note.textContent = state.sleepEndsAt > Date.now()
                ? `پخش به‌صورت خودکار پس از پایان شمارش متوقف می‌شود.`
                : 'با فعال‌سازی تایمر خواب، ویدیو در زمان مشخص متوقف خواهد شد.';
            bodyEl.appendChild(note);
            return;
        }

        if (state.activeDrawer === 'info') {
            el['btn-drawer-info']?.classList.add('is-active');
            titleEl.textContent = 'اطلاعات فنی پخش';
            const v = el.video;
            const resLabel = (LOGIC && v.videoWidth && v.videoHeight)
                ? `${v.videoWidth}×${v.videoHeight} (${LOGIC.resolveQualityLabel(v.videoWidth, v.videoHeight)})`
                : 'نامشخص';
            let bufferedAhead = 0;
            if (v.buffered && v.buffered.length > 0) {
                bufferedAhead = Math.max(0, Math.round(v.buffered.end(v.buffered.length - 1) - v.currentTime));
            }
            const formatGuess = /\.m3u8(\?|$)/i.test(state.currentUrl) ? 'HLS (M3U8)'
                : /\.mkv(\?|$)/i.test(state.currentUrl) ? 'MKV'
                : /\.webm(\?|$)/i.test(state.currentUrl) ? 'WebM'
                : state.currentUrl ? 'MP4 / Direct' : '—';
            const speedLbl = LOGIC ? LOGIC.formatSpeedLabel(state.prefs.playbackRate) : `${state.prefs.playbackRate}x`;
            const rows = [
                ['کیفیت / رزولوشن', resLabel],
                ['نوع جریان', formatGuess],
                ['بافر آماده', `${bufferedAhead}s`],
                ['سرعت پخش', speedLbl],
                ['نسبت تصویر', state.prefs.fitMode],
                ['تقویت صدا', (state.prefs.audioBoostDb || 0) === 0 ? '0dB' : `+${state.prefs.audioBoostDb}dB`],
                ['تعداد خطوط زیرنویس', String(state.cues.length)]
            ];
            const grid = document.createElement('div');
            grid.className = 'fm-info-grid';
            rows.forEach(([k, val]) => {
                const r = document.createElement('div');
                r.className = 'fm-info-row';
                r.innerHTML = `<span>${escapeHtml(k)}</span><strong>${escapeHtml(val)}</strong>`;
                grid.appendChild(r);
            });
            bodyEl.appendChild(grid);
        }
    }

    function setPlaybackRate(rate) {
        state.prefs.playbackRate = rate;
        el.video.playbackRate = rate;
        savePrefs();
        showToast(`سرعت پخش: ${rate}x`);
    }

    function setFitMode(mode) {
        state.prefs.fitMode = mode;
        el.video.classList.remove('fit-cover', 'fit-fill');
        if (mode === 'cover') el.video.classList.add('fit-cover');
        if (mode === 'fill') el.video.classList.add('fit-fill');
        savePrefs();
        showToast(`نسبت تصویر: ${FITS.find(f => f.id === mode)?.label || mode}`);
    }

    // ---- Timeline & Playback UI ----
    function updateTimeUi() {
        const v = el.video;
        if (!v) return;
        const cur = Number.isFinite(v.currentTime) ? v.currentTime : 0;
        const dur = Number.isFinite(v.duration) ? v.duration : 0;
        if (el['time-display']) {
            if (state.prefs.showRemaining && dur > 0) {
                const remText = LOGIC ? LOGIC.formatRemainingTime(cur, dur) : `-${formatTime(dur - cur)}`;
                el['time-display'].textContent = `${formatTime(cur)} / ${remText}`;
            } else {
                el['time-display'].textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
            }
        }
        if (el['finish-chip']) {
            if (dur > 60 && LOGIC) {
                const finish = LOGIC.formatFinishTimePersian(Date.now(), Math.max(0, dur - cur), state.prefs.playbackRate);
                el['finish-chip'].textContent = finish ? `پایان: ${finish}` : '';
                el['finish-chip'].hidden = !finish;
            } else {
                el['finish-chip'].hidden = true;
            }
        }
        if (el['btn-skip-intro']) {
            const showSkip = LOGIC
                ? LOGIC.shouldShowSkipIntro(state.mode === 'tv', cur, dur)
                : false;
            el['btn-skip-intro'].hidden = !showSkip;
        }
        if (dur > 0 && !state.isDraggingProgress) {
            const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
            el['progress-played'].style.width = `${pct}%`;
            el['progress-thumb'].style.left = `${pct}%`;
        }
        if (v.buffered && v.buffered.length > 0 && dur > 0) {
            const end = v.buffered.end(v.buffered.length - 1);
            el['progress-buffered'].style.width = `${Math.min(100, (end / dur) * 100)}%`;
        }
    }

    function updatePlayButtonUi() {
        const paused = el.video.paused;
        el['btn-play'].innerHTML = paused
            ? '<i class="fas fa-play"></i>'
            : '<i class="fas fa-pause"></i>';
        el['btn-play'].setAttribute('aria-label', paused ? 'پخش' : 'مکث');
        el['player-shell'].classList.toggle('is-playing', !paused);
        if (paused && el['error-card'].hidden && el.spinner.hidden) {
            el['big-play'].hidden = false;
        } else {
            el['big-play'].hidden = true;
        }
    }

    function updateVolumeUi() {
        const v = el.video;
        const muted = v.muted || v.volume === 0;
        if (el['volume-slider']) el['volume-slider'].value = muted ? '0' : String(v.volume);
        if (el['btn-mute']) {
            let icon = 'fa-volume-high';
            if (muted) icon = 'fa-volume-xmark';
            else if (v.volume < 0.5) icon = 'fa-volume-low';
            el['btn-mute'].innerHTML = `<i class="fas ${icon}"></i>`;
        }
    }

    function togglePlay() {
        const v = el.video;
        if (!v.src && !state.hls) {
            showToast('ابتدا یک لینک ویدیو وارد کنید');
            return;
        }
        if (v.paused) v.play().catch(() => {});
        else v.pause();
    }

    function seekBy(delta) {
        const v = el.video;
        if (!Number.isFinite(v.duration)) return;
        v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + delta));
        flashSeek(delta < 0 ? 'left' : 'right', `${Math.abs(delta)} ثانیه`);
        updateTimeUi();
        renderActiveSubtitleCues();
    }

    function toggleFullscreen() {
        const shell = el['player-shell'];
        if (!document.fullscreenElement) {
            (shell.requestFullscreen || shell.webkitRequestFullscreen || shell.msRequestFullscreen)?.call(shell);
        } else {
            (document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen)?.call(document);
        }
    }

    async function togglePiP() {
        try {
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else if (el.video.requestPictureInPicture) {
                await el.video.requestPictureInPicture();
            }
        } catch {
            showToast('حالت تصویر در تصویر در این مرورگر پشتیبانی نمی‌شود');
        }
    }

    function resetIdleTimer() {
        const shell = el['player-shell'];
        shell.classList.add('controls-visible');
        shell.classList.remove('is-idle');
        clearTimeout(state.idleTimer);
        state.idleTimer = setTimeout(() => {
            if (!el.video.paused && el['sub-popover'].hidden && el['quality-popover'].hidden && el['settings-popover'].hidden) {
                shell.classList.remove('controls-visible');
                shell.classList.add('is-idle');
            }
        }, 3000);
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => (
            { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
        ));
    }

    // ---- Initialization from Session Context or URL Params ----
    async function hydrateFromContextOrParams() {
        const params = new URLSearchParams(window.location.search);
        let ctx = null;
        try {
            const raw = sessionStorage.getItem(CONTEXT_KEY);
            if (raw) {
                ctx = JSON.parse(raw);
            }
        } catch {
            ctx = null;
        }

        const paramSrc = safeHttpUrl(params.get('src') || params.get('video') || '');
        const paramSub = safeHttpUrl(params.get('sub') || params.get('subtitle') || '');
        const paramType = (params.get('type') || '').toLowerCase();
        const paramTmdb = params.get('tmdb') || params.get('id') || '';
        const paramTitle = params.get('title') || '';
        const paramYear = params.get('year') || '';
        const paramSeason = parseInt(params.get('season') || '0', 10) || 0;
        const paramEp = parseInt(params.get('episode') || '0', 10) || 0;

        // If session context matches or URL has no conflicting source, use full context
        const useCtx = ctx && (!paramSrc || paramSrc === ctx.activeUrl || (paramTmdb && String(paramTmdb) === String(ctx.tmdbId)));

        if (useCtx) {
            state.mode = ctx.type === 'tv' || ctx.type === 'tvseries' ? 'tv' : (ctx.type === 'movie' ? 'movie' : 'standalone');
            state.title = ctx.title || paramTitle;
            state.year = ctx.year || paramYear;
            state.tmdbId = ctx.tmdbId || paramTmdb;
            state.imdbId = ctx.imdbId || '';
            state.backUrl = ctx.backUrl || '';
            if (Array.isArray(ctx.qualities) && ctx.qualities.length) {
                state.qualities = ctx.qualities;
                state.activeQualityIndex = Math.max(0, ctx.qualities.findIndex(q => q.url === (paramSrc || ctx.activeUrl)));
            }
            if (Array.isArray(ctx.seasons) && ctx.seasons.length) {
                state.seasons = ctx.seasons;
                state.seasonIndex = Math.min(Math.max(0, ctx.seasonIndex || 0), ctx.seasons.length - 1);
                state.episodeIndex = Math.min(
                    Math.max(0, ctx.episodeIndex || 0),
                    (ctx.seasons[state.seasonIndex]?.episodes?.length || 1) - 1
                );
            }
        } else {
            state.mode = paramType === 'tv' || paramType === 'tvseries' ? 'tv' : (paramType === 'movie' ? 'movie' : 'standalone');
            state.title = paramTitle;
            state.year = paramYear;
            state.tmdbId = paramTmdb;
            state.seasonIndex = Math.max(0, paramSeason);
            state.episodeIndex = Math.max(0, paramEp);
        }

        updateNowPlayingHeader();
        renderEpisodesSidebar();
        renderQualityControls();

        // Pick initial video URL
        let initialUrl = paramSrc;
        if (!initialUrl && state.mode === 'tv' && state.seasons[state.seasonIndex]?.episodes?.[state.episodeIndex]) {
            initialUrl = state.seasons[state.seasonIndex].episodes[state.episodeIndex].url;
        } else if (!initialUrl && state.qualities.length) {
            initialUrl = state.qualities[state.activeQualityIndex >= 0 ? state.activeQualityIndex : 0].url;
        }

        if (initialUrl) {
            await loadMediaSource(initialUrl, { autoplay: true });
        } else {
            el['big-play'].hidden = true;
            setLoading(false);
        }

        if (paramSub) {
            await loadSubtitleFromUrl(paramSub);
        } else if (useCtx && ctx.subtitleUrl) {
            await loadSubtitleFromUrl(ctx.subtitleUrl);
        }

        // If navigated directly with ?type=movie|tv&tmdb=<id>&title=<t> without session context, fetch qualities/episodes
        if (!useCtx && state.tmdbId && state.title && window.DirectLinks && (state.mode === 'movie' || state.mode === 'tv')) {
            try {
                const detail = await window.DirectLinks.findDetail({
                    title: state.title,
                    imdbId: state.imdbId,
                    type: state.mode === 'tv' ? 'tvseries' : 'movie',
                    year: state.year
                });
                if (state.mode === 'movie') {
                    const links = window.DirectLinks.extractMovieLinks(detail);
                    if (links.length) {
                        state.qualities = links;
                        state.activeQualityIndex = Math.max(0, links.findIndex(q => q.url === state.currentUrl));
                        renderQualityControls();
                        if (!state.currentUrl) loadMediaSource(links[0].url);
                    }
                } else {
                    const seasons = window.DirectLinks.extractSeasons(detail);
                    if (seasons.length) {
                        state.seasons = seasons;
                        renderEpisodesSidebar();
                        if (!state.currentUrl) playEpisode(state.seasonIndex, state.episodeIndex);
                    }
                }
            } catch (err) {
                console.warn('DirectLinks hydrate failed:', err);
            }
        }
    }

    // ---- Event Wiring ----
    function bindEvents() {
        const v = el.video;
        const shell = el['player-shell'];

        // Playback buttons
        el['btn-play'].addEventListener('click', togglePlay);
        el['big-play'].addEventListener('click', togglePlay);
        el['btn-rew'].addEventListener('click', () => seekBy(-10));
        el['btn-fwd'].addEventListener('click', () => seekBy(10));
        el['btn-prev-ep'].addEventListener('click', goPrevEpisode);
        el['btn-next-ep'].addEventListener('click', goNextEpisode);
        el['btn-fullscreen'].addEventListener('click', toggleFullscreen);
        el['btn-pip'].addEventListener('click', togglePiP);

        // Video events
        v.addEventListener('play', () => { updatePlayButtonUi(); resetIdleTimer(); });
        v.addEventListener('pause', () => { updatePlayButtonUi(); persistProgress(true); resetIdleTimer(); });
        v.addEventListener('waiting', () => setLoading(true));
        v.addEventListener('playing', () => {
            state.reconnectAttempts = 0;
            clearReconnectTimer();
            setLoading(false);
            hideError();
            updatePlayButtonUi();
        });
        v.addEventListener('canplay', () => setLoading(false));
        v.addEventListener('timeupdate', () => {
            updateTimeUi();
            renderActiveSubtitleCues();
            persistProgress(false);
            if (state.mode === 'tv' && Number.isFinite(v.duration) && v.duration > 60 && v.duration - v.currentTime <= 12) {
                maybeTriggerAutoNext();
            }
        });
        v.addEventListener('progress', updateTimeUi);
        v.addEventListener('ended', () => {
            persistProgress(true);
            renderEpisodesSidebar();
            if (state.mode === 'tv') maybeTriggerAutoNext();
        });
        v.addEventListener('error', () => {
            if (!state.currentUrl) return;
            const code = v.error?.code || 0;
            // Auto-reconnect on transient network/unknown errors before showing blocking card
            if ((code === 2 || code === 0) && tryAutoReconnect()) return;
            const info = LOGIC
                ? LOGIC.classifyMediaError(code, state.currentUrl)
                : { title: 'خطا در پخش ویدیو', message: 'ممکن است لینک منقضی شده باشد یا مرورگر این فرمت را پشتیبانی نکند.' };
            showError(info.title, info.message, state.currentUrl);
        });
        v.addEventListener('volumechange', updateVolumeUi);

        // Double click seek on video & single click play/pause
        let clickTimer = null;
        v.addEventListener('click', e => {
            if (e.detail === 2) {
                clearTimeout(clickTimer);
                const rect = shell.getBoundingClientRect();
                const isLeft = (e.clientX - rect.left) < rect.width / 2;
                seekBy(isLeft ? -10 : 10);
            } else {
                clearTimeout(clickTimer);
                clickTimer = setTimeout(() => {
                    closeAllPopovers();
                    togglePlay();
                }, 200);
            }
        });

        // Volume
        el['btn-mute'].addEventListener('click', () => {
            v.muted = !v.muted;
            state.prefs.muted = v.muted;
            savePrefs();
            updateVolumeUi();
        });
        el['volume-slider'].addEventListener('input', e => {
            const val = parseFloat(e.target.value);
            v.volume = val;
            v.muted = val === 0;
            state.prefs.volume = val;
            state.prefs.muted = v.muted;
            savePrefs();
            updateVolumeUi();
        });

        // Scrubber
        const scrubFromEvent = e => {
            const rect = el['progress-wrap'].getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            return { ratio, leftPx: e.clientX - rect.left };
        };
        el['progress-wrap'].addEventListener('pointerdown', e => {
            state.isDraggingProgress = true;
            el['progress-wrap'].classList.add('is-dragging');
            const { ratio } = scrubFromEvent(e);
            if (Number.isFinite(v.duration)) {
                v.currentTime = ratio * v.duration;
                el['progress-played'].style.width = `${ratio * 100}%`;
                el['progress-thumb'].style.left = `${ratio * 100}%`;
            }
        });
        window.addEventListener('pointermove', e => {
            if (!state.isDraggingProgress) return;
            const { ratio } = scrubFromEvent(e);
            if (Number.isFinite(v.duration)) {
                v.currentTime = ratio * v.duration;
                el['progress-played'].style.width = `${ratio * 100}%`;
                el['progress-thumb'].style.left = `${ratio * 100}%`;
            }
        });
        window.addEventListener('pointerup', () => {
            if (state.isDraggingProgress) {
                state.isDraggingProgress = false;
                el['progress-wrap'].classList.remove('is-dragging');
                renderActiveSubtitleCues();
            }
        });
        el['progress-wrap'].addEventListener('mousemove', e => {
            if (!Number.isFinite(v.duration)) return;
            const { ratio, leftPx } = scrubFromEvent(e);
            el['progress-tooltip'].style.left = `${leftPx}px`;
            el['progress-tooltip'].textContent = formatTime(ratio * v.duration);
        });

        // Popover triggers
        el['btn-sub'].addEventListener('click', e => { e.stopPropagation(); togglePopover(el['sub-popover']); });
        el['btn-quality'].addEventListener('click', e => { e.stopPropagation(); togglePopover(el['quality-popover']); });
        el['btn-settings'].addEventListener('click', e => { e.stopPropagation(); renderSettingsMenu(); togglePopover(el['settings-popover']); });
        document.addEventListener('click', e => {
            if (!e.target.closest('.fm-menu-anchor')) closeAllPopovers();
        });

        // Subtitle controls
        el['sub-toggle-check'].addEventListener('change', e => {
            state.prefs.subEnabled = e.target.checked;
            savePrefs();
            applySubtitleStyles();
        });
        el['sub-offset-minus'].addEventListener('click', () => {
            state.prefs.subOffset = Math.max(-10, Number((state.prefs.subOffset - 0.5).toFixed(1)));
            savePrefs(); applySubtitleStyles();
        });
        el['sub-offset-plus'].addEventListener('click', () => {
            state.prefs.subOffset = Math.min(10, Number((state.prefs.subOffset + 0.5).toFixed(1)));
            savePrefs(); applySubtitleStyles();
        });
        el['sub-offset-reset'].addEventListener('click', () => {
            state.prefs.subOffset = 0;
            savePrefs(); applySubtitleStyles();
        });
        el['sub-size'].addEventListener('input', e => {
            state.prefs.subSize = Number(e.target.value);
            savePrefs(); applySubtitleStyles();
        });
        el['sub-bg'].addEventListener('input', e => {
            state.prefs.subBgAlpha = Number(e.target.value) / 100;
            savePrefs(); applySubtitleStyles();
        });
        el['sub-bottom'].addEventListener('input', e => {
            state.prefs.subBottom = Number(e.target.value);
            savePrefs(); applySubtitleStyles();
        });
        el['sub-color'].addEventListener('input', e => {
            state.prefs.subColor = e.target.value;
            savePrefs(); applySubtitleStyles();
        });
        el['sub-bold'].addEventListener('change', e => {
            state.prefs.subBold = e.target.checked;
            savePrefs(); applySubtitleStyles();
        });
        el['sub-file-input'].addEventListener('change', e => {
            if (e.target.files?.[0]) handleSubtitleFile(e.target.files[0]);
        });
        el['sub-clear'].addEventListener('click', clearSubtitle);

        // Auto-next toggle
        el['autonext-check'].addEventListener('change', e => {
            state.prefs.autoNext = e.target.checked;
            savePrefs();
            if (!state.prefs.autoNext) hideAutoNext();
        });

        // Prompts & Retry
        el['error-retry'].addEventListener('click', () => {
            state.reconnectAttempts = 0;
            if (state.currentUrl) loadMediaSource(state.currentUrl, { autoplay: true });
        });
        if (el['error-switch-quality']) {
            el['error-switch-quality'].addEventListener('click', () => {
                if (state.qualities.length > 1) {
                    const nextIdx = (state.activeQualityIndex + 1) % state.qualities.length;
                    selectMovieQuality(nextIdx);
                } else {
                    togglePopover(el['quality-popover']);
                }
            });
        }
        if (el['time-display']) {
            el['time-display'].addEventListener('click', () => {
                state.prefs.showRemaining = !state.prefs.showRemaining;
                savePrefs();
                updateTimeUi();
            });
        }
        if (el['btn-skip-intro']) {
            el['btn-skip-intro'].addEventListener('click', () => {
                const jump = LOGIC ? LOGIC.SKIP_INTRO_SECONDS : 85;
                seekBy(jump);
                el['btn-skip-intro'].hidden = true;
            });
        }
        el['btn-drawer-episodes']?.addEventListener('click', e => { e.stopPropagation(); toggleDrawer('episodes'); });
        el['btn-drawer-bookmarks']?.addEventListener('click', e => { e.stopPropagation(); toggleDrawer('bookmarks'); });
        el['btn-drawer-sleep']?.addEventListener('click', e => { e.stopPropagation(); toggleDrawer('sleep'); });
        el['btn-drawer-info']?.addEventListener('click', e => { e.stopPropagation(); toggleDrawer('info'); });
        el['drawer-close']?.addEventListener('click', closeDrawer);

        // Mobile vertical swipe gestures (left = brightness dim, right = volume)
        let touchState = null;
        shell.addEventListener('touchstart', e => {
            if (e.touches.length !== 1 || e.target.closest('.fm-controls, .fm-drawer, .fm-popover, .fm-prompt-overlay, .fm-error-card, button, input, select')) {
                touchState = null;
                return;
            }
            const t = e.touches[0];
            const rect = shell.getBoundingClientRect();
            touchState = {
                startX: t.clientX,
                startY: t.clientY,
                isLeft: (t.clientX - rect.left) < rect.width / 2,
                startBrightness: state.brightness,
                startVolume: v.muted ? 0 : v.volume,
                active: false
            };
        }, { passive: true });
        shell.addEventListener('touchmove', e => {
            if (!touchState || e.touches.length !== 1) return;
            const t = e.touches[0];
            const dy = touchState.startY - t.clientY;
            const dx = Math.abs(t.clientX - touchState.startX);
            if (!touchState.active && Math.abs(dy) > 16 && Math.abs(dy) > dx * 1.4) {
                touchState.active = true;
            }
            if (!touchState.active) return;
            const delta = dy / (shell.clientHeight * 0.7 || 240);
            if (touchState.isLeft) {
                const next = Math.min(1, Math.max(0.25, touchState.startBrightness + delta));
                state.brightness = next;
                if (el['brightness-overlay']) {
                    el['brightness-overlay'].style.opacity = String((1 - next) * 0.85);
                }
                const pct = Math.round(((next - 0.25) / 0.75) * 100);
                showGestureHud(`روشنایی ${LOGIC ? LOGIC.toPersianDigits(pct) : pct}٪`, (next - 0.25) / 0.75);
            } else {
                const nextVol = Math.min(1, Math.max(0, touchState.startVolume + delta));
                v.volume = nextVol;
                v.muted = nextVol === 0;
                state.prefs.volume = nextVol;
                state.prefs.muted = v.muted;
                savePrefs();
                updateVolumeUi();
                const pct = Math.round(nextVol * 100);
                showGestureHud(`صدا ${LOGIC ? LOGIC.toPersianDigits(pct) : pct}٪`, nextVol);
            }
        }, { passive: true });
        shell.addEventListener('touchend', () => { touchState = null; }, { passive: true });
        el['resume-yes'].addEventListener('click', () => {
            if (state.resumePromptTarget != null) {
                el.video.currentTime = state.resumePromptTarget;
                el.video.play().catch(() => {});
            }
            el['resume-prompt'].hidden = true;
        });
        el['resume-no'].addEventListener('click', () => {
            el['resume-prompt'].hidden = true;
        });
        el['autonext-now'].addEventListener('click', () => {
            hideAutoNext();
            goNextEpisode();
        });
        el['autonext-cancel'].addEventListener('click', () => hideAutoNext(true));

        // Season select
        el['season-select'].addEventListener('change', e => {
            state.seasonIndex = parseInt(e.target.value, 10) || 0;
            renderEpisodesSidebar();
        });

        // Manual inputs
        el['btn-load-manual'].addEventListener('click', () => {
            const videoUrl = el['input-video-url'].value.trim();
            const subUrl = el['input-sub-url'].value.trim();
            if (videoUrl) loadMediaSource(videoUrl, { autoplay: true });
            if (subUrl) loadSubtitleFromUrl(subUrl);
        });
        el['btn-load-sub-url'].addEventListener('click', () => {
            const subUrl = el['input-sub-url'].value.trim();
            if (subUrl) loadSubtitleFromUrl(subUrl);
        });

        // Watch Party handoff
        el['btn-watch-party'].addEventListener('click', () => {
            if (!state.currentUrl) {
                showToast('ابتدا یک لینک ویدیو بارگذاری کنید');
                return;
            }
            sessionStorage.setItem('watchPartyPrefill', JSON.stringify({
                videoUrl: state.currentUrl,
                subtitleUrl: state.subtitleUrl || ''
            }));
            window.location.href = '/watch-party/';
        });

        // SideRow desktop watch-together handoff
        if (el['btn-siderow']) {
            el['btn-siderow'].addEventListener('click', () => {
                if (!state.currentUrl) {
                    showToast('ابتدا یک لینک ویدیو بارگذاری کنید');
                    return;
                }
                const params = new URLSearchParams();
                params.set('url', state.currentUrl);
                if (state.title) params.set('title', state.title);
                window.location.href = `siderow://play?${params.toString()}`;
                showToast('در حال باز کردن در SideRow…');
            });
        }

        // Shortcuts modal
        el['btn-shortcuts'].addEventListener('click', () => { el['shortcuts-modal'].hidden = false; });
        el['shortcuts-close'].addEventListener('click', () => { el['shortcuts-modal'].hidden = true; });
        el['shortcuts-modal'].addEventListener('click', e => {
            if (e.target === el['shortcuts-modal']) el['shortcuts-modal'].hidden = true;
        });

        // Idle mouse detection
        shell.addEventListener('mousemove', resetIdleTimer);
        shell.addEventListener('touchstart', resetIdleTimer, { passive: true });
        document.addEventListener('fullscreenchange', () => {
            el['btn-fullscreen'].innerHTML = document.fullscreenElement
                ? '<i class="fas fa-compress"></i>'
                : '<i class="fas fa-expand"></i>';
            resetIdleTimer();
        });

        // Drag & drop subtitle file onto player
        shell.addEventListener('dragover', e => {
            e.preventDefault();
            shell.classList.add('is-dragover');
        });
        shell.addEventListener('dragleave', () => shell.classList.remove('is-dragover'));
        shell.addEventListener('drop', e => {
            e.preventDefault();
            shell.classList.remove('is-dragover');
            const file = e.dataTransfer?.files?.[0];
            if (file && /\.(srt|vtt|txt)$/i.test(file.name)) {
                handleSubtitleFile(file);
            } else if (file) {
                showToast('فقط فایل‌های زیرنویس .srt یا .vtt پشتیبانی می‌شوند');
            }
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', e => {
            if (/input|textarea|select/i.test(document.activeElement?.tagName)) return;
            if (e.key === 'Escape') {
                closeAllPopovers();
                closeDrawer();
                el['shortcuts-modal'].hidden = true;
                return;
            }
            if (/^[0-9]$/.test(e.key) && Number.isFinite(v.duration) && v.duration > 0) {
                const digit = Number(e.key);
                const target = LOGIC ? LOGIC.calculatePercentJumpTarget(digit, v.duration) : (v.duration * digit) / 10;
                if (target != null) {
                    v.currentTime = target;
                    updateTimeUi();
                    renderActiveSubtitleCues();
                    showToast(`پرش به ${digit * 10}٪ (${formatTime(target)})`);
                }
                return;
            }
            switch (e.key.toLowerCase()) {
                case ' ':
                case 'k':
                    e.preventDefault();
                    togglePlay();
                    break;
                case 'arrowleft':
                    e.preventDefault();
                    if (e.shiftKey) {
                        state.prefs.subOffset = Math.max(-10, Number((state.prefs.subOffset - 0.5).toFixed(1)));
                        savePrefs(); applySubtitleStyles(); showToast(`زمان زیرنویس: ${state.prefs.subOffset}s`);
                    } else {
                        seekBy(-10);
                    }
                    break;
                case 'arrowright':
                    e.preventDefault();
                    if (e.shiftKey) {
                        state.prefs.subOffset = Math.min(10, Number((state.prefs.subOffset + 0.5).toFixed(1)));
                        savePrefs(); applySubtitleStyles(); showToast(`زمان زیرنویس: ${state.prefs.subOffset}s`);
                    } else {
                        seekBy(10);
                    }
                    break;
                case 'arrowup':
                    e.preventDefault();
                    v.volume = Math.min(1, Number((v.volume + 0.1).toFixed(2)));
                    v.muted = false;
                    state.prefs.volume = v.volume; state.prefs.muted = false; savePrefs();
                    showToast(`صدا: ${Math.round(v.volume * 100)}%`);
                    break;
                case 'arrowdown':
                    e.preventDefault();
                    v.volume = Math.max(0, Number((v.volume - 0.1).toFixed(2)));
                    state.prefs.volume = v.volume; savePrefs();
                    showToast(`صدا: ${Math.round(v.volume * 100)}%`);
                    break;
                case 'm':
                    v.muted = !v.muted;
                    state.prefs.muted = v.muted; savePrefs();
                    showToast(v.muted ? 'بی‌صدا' : 'صدا وصل شد');
                    break;
                case 'f':
                    toggleFullscreen();
                    break;
                case 'p':
                    togglePiP();
                    break;
                case 'c':
                    state.prefs.subEnabled = !state.prefs.subEnabled;
                    savePrefs(); applySubtitleStyles();
                    showToast(state.prefs.subEnabled ? 'زیرنویس روشن' : 'زیرنویس خاموش');
                    break;
                case 'n':
                    if (state.mode === 'tv') goNextEpisode();
                    break;
                case 'b':
                    if (state.mode === 'tv') goPrevEpisode();
                    break;
                case ']': {
                    const idx = SPEEDS.indexOf(state.prefs.playbackRate);
                    if (idx < SPEEDS.length - 1) setPlaybackRate(SPEEDS[idx + 1]);
                    break;
                }
                case '[': {
                    const idx = SPEEDS.indexOf(state.prefs.playbackRate);
                    if (idx > 0) setPlaybackRate(SPEEDS[idx - 1]);
                    break;
                }
                case 'l':
                    addCurrentBookmark();
                    break;
                case 'i':
                    toggleDrawer('info');
                    break;
                case 'e':
                    if (state.mode === 'tv') toggleDrawer('episodes');
                    break;
                case '?':
                    el['shortcuts-modal'].hidden = !el['shortcuts-modal'].hidden;
                    break;
            }
        });
    }

    // ---- Boot ----
    document.addEventListener('DOMContentLoaded', () => {
        cacheDom();
        attachEmbeddedTrackSanitizer();
        applySubtitleStyles();
        setFitMode(state.prefs.fitMode);
        el.video.volume = state.prefs.volume;
        el.video.muted = state.prefs.muted;
        updateVolumeUi();
        renderSettingsMenu();
        bindEvents();
        resetIdleTimer();
        hydrateFromContextOrParams();
    });
})(window, document);
