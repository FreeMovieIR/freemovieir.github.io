(function (global) {
    'use strict';

    const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

    const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    const SLEEP_TIMER_MINUTES = [0, 15, 30, 60, 90];
    const AUDIO_BOOST_DB_OPTIONS = [0, 3, 6, 9];
    const SUBTITLE_SIZE_OPTIONS = [16, 20, 24, 28, 34, 40];
    const MAX_AUTO_RECONNECT_ATTEMPTS = 3;
    const RESUME_THRESHOLD_SECONDS = 15;
    const SKIP_INTRO_SECONDS = 85;
    const SKIP_INTRO_WINDOW_MAX_SECONDS = 10;

    function toPersianDigits(value) {
        return String(value ?? '').replace(/\d/g, d => PERSIAN_DIGITS[Number(d)] ?? d);
    }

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

    function formatRemainingTime(currentSeconds, durationSeconds) {
        if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return '';
        const rem = Math.max(0, durationSeconds - Math.max(0, currentSeconds || 0));
        return `-${formatTime(rem)}`;
    }

    function formatFinishTimePersian(nowMs, remainingSeconds, speed = 1) {
        if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) return '';
        const safeSpeed = Number.isFinite(speed) && speed >= 0.25 ? speed : 1;
        const adjustedMs = Math.max(0, (remainingSeconds / safeSpeed) * 1000);
        const d = new Date(nowMs + adjustedMs);
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return toPersianDigits(`${hh}:${mm}`);
    }

    function reconnectBackoffMs(attempt) {
        const n = Math.max(1, Math.floor(Number(attempt) || 1));
        if (n === 1) return 2000;
        if (n === 2) return 4000;
        return 8000;
    }

    function calculatePercentJumpTarget(digit, durationSeconds) {
        if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
        if (!Number.isInteger(digit) || digit < 0 || digit > 9) return null;
        return Math.min(durationSeconds, Math.max(0, (durationSeconds * digit) / 10));
    }

    function shouldShowSkipIntro(isSeries, currentSeconds, durationSeconds) {
        if (!isSeries) return false;
        if (!Number.isFinite(durationSeconds) || durationSeconds < SKIP_INTRO_SECONDS * 2) return false;
        return Number.isFinite(currentSeconds) && currentSeconds >= 0 && currentSeconds <= SKIP_INTRO_WINDOW_MAX_SECONDS;
    }

    function shouldShowResumePrompt(savedSeconds, durationSeconds) {
        if (!Number.isFinite(savedSeconds) || savedSeconds < RESUME_THRESHOLD_SECONDS) return false;
        if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return true;
        return savedSeconds / durationSeconds < 0.95 && savedSeconds < durationSeconds - 20;
    }

    function resolveQualityLabel(width, height) {
        const w = Number(width) || 0;
        const h = Number(height) || 0;
        if (w <= 0 || h <= 0) return '';
        const maxDim = Math.max(w, h);
        const minDim = Math.min(w, h);
        if (maxDim >= 3800 || minDim >= 2000) return '4K';
        if (maxDim >= 1900 || minDim >= 1000) return '1080p';
        if (maxDim >= 1200 || minDim >= 700) return '720p';
        if (maxDim >= 800 || minDim >= 460) return '480p';
        return `${minDim}p`;
    }

    function dbToGain(db) {
        const num = Number(db) || 0;
        if (num <= 0) return 1;
        return Number(Math.pow(10, num / 20).toFixed(3));
    }

    function formatSpeedLabel(speed) {
        const n = Number(speed) || 1;
        const text = Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
        return `${toPersianDigits(text)}×`;
    }

    function sortBookmarks(list) {
        if (!Array.isArray(list)) return [];
        return [...list]
            .filter(item => item && Number.isFinite(item.time) && item.time >= 0)
            .sort((a, b) => a.time - b.time);
    }

    function classifyMediaError(mediaErrorCode, url = '') {
        const isMkv = /\.mkv(\?|$)/i.test(String(url || ''));
        switch (Number(mediaErrorCode)) {
            case 2: // MEDIA_ERR_NETWORK
                return {
                    kind: 'network',
                    title: 'اختلال در ارتباط با سرور',
                    message: 'اتصال اینترنت یا سرور ویدیو قطع شد. می‌توانید دوباره تلاش کنید یا کیفیت دیگری را انتخاب نمایید.'
                };
            case 3: // MEDIA_ERR_DECODE
                return {
                    kind: 'unsupported_format',
                    title: 'کدک ویدیو قابل پخش نیست',
                    message: isMkv
                        ? 'مرورگر شما کدک صوتی یا تصویری این فایل MKV را پشتیبانی نمی‌کند. کیفیت دیگر را امتحان کنید یا مستقیم دانلود نمایید.'
                        : 'رمزگشایی این ویدیو در مرورگر ناموفق بود. کیفیت دیگر را امتحان کنید یا فایل را دانلود نمایید.'
                };
            case 4: // MEDIA_ERR_SRC_NOT_SUPPORTED
                return {
                    kind: 'source_not_found',
                    title: 'منبع ویدیو در دسترس نیست',
                    message: isMkv
                        ? 'لینک منقضی شده یا مرورگر این فرمت MKV را پخش نمی‌کند. می‌توانید فایل را مستقیماً دانلود کنید یا به صفحه اثر برگردید.'
                        : 'ممکن است لینک منقضی شده باشد یا دسترسی مستقیم به آن محدود شده باشد. صفحه اثر را مجدداً بارگذاری کنید.'
                };
            default:
                return {
                    kind: 'unknown',
                    title: 'خطا در پخش ویدیو',
                    message: 'بارگذاری ویدیو ناموفق بود. می‌توانید دوباره تلاش کنید، کیفیت دیگری را انتخاب نمایید یا فایل را مستقیم دانلود کنید.'
                };
        }
    }

    const api = {
        SPEED_OPTIONS,
        SLEEP_TIMER_MINUTES,
        AUDIO_BOOST_DB_OPTIONS,
        SUBTITLE_SIZE_OPTIONS,
        MAX_AUTO_RECONNECT_ATTEMPTS,
        RESUME_THRESHOLD_SECONDS,
        SKIP_INTRO_SECONDS,
        SKIP_INTRO_WINDOW_MAX_SECONDS,
        toPersianDigits,
        formatTime,
        formatRemainingTime,
        formatFinishTimePersian,
        reconnectBackoffMs,
        calculatePercentJumpTarget,
        shouldShowSkipIntro,
        shouldShowResumePrompt,
        resolveQualityLabel,
        dbToGain,
        formatSpeedLabel,
        sortBookmarks,
        classifyMediaError
    };

    if (typeof global !== 'undefined') {
        global.FreeMoviePlayerLogic = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : window);
