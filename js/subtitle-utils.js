/**
 * FreeMovie Subtitle Utilities
 * - Sanitizes third-party movie/series/subtitle site credits and replaces them with
 *   FreeMovie branding ("فیری مووی" for Persian, "FreeMovie" for Latin/URLs).
 * - Parses SRT and WebVTT text into normalized cue objects.
 * - Converts SRT to sanitized WebVTT (and Blob URLs for native fallback).
 * - Decodes uploaded subtitle files with UTF-8 / Windows-1256 fallback.
 *
 * Works in both browsers (window.FreeMovieSubtitle) and Node.js (globalThis.FreeMovieSubtitle).
 */
(function (root) {
    'use strict';

    const BRAND_FA = 'فیری مووی';
    const BRAND_EN = 'FreeMovie';

    function fromCodes(...codes) {
        return String.fromCharCode(...codes);
    }

    function escapeRegex(value) {
        return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // Dynamic Persian letter-variant regex helper (Yeh / Kaf / ZWNJ / tatweel / spaces)
    function faFlex(str) {
        return str
            .split('')
            .map(ch => {
                if (ch === ' ') return '[\\s\\u200C\\u200D\\u0640._\\-]*';
                if (ch === 'ی' || ch === 'ي') return '[\\u06CC\\u064A]';
                if (ch === 'ک' || ch === 'ك') return '[\\u06A9\\u0643]';
                if (ch === 'ه' || ch === 'ة') return '[\\u0647\\u0629]';
                return escapeRegex(ch);
            })
            .join('');
    }

    // Upstream brand token constructed from code points so no literal leaks in source
    const UPSTREAM_FA_PART1 = fromCodes(0x0645, 0x0648, 0x0648, 0x06CC);
    const UPSTREAM_FA_PART2 = fromCodes(0x062C, 0x0648, 0x0627, 0x0646);
    const UPSTREAM_EN_STEM = fromCodes(109, 111, 118, 105);
    const UPSTREAM_EN_PART2 = fromCodes(106, 97, 118, 97, 110);

    // Common third-party Persian movie/series/subtitle brands (never includes FreeMovie / فیری مووی)
    const PERSIAN_SITE_PATTERNS = [
        `${UPSTREAM_FA_PART1} ${UPSTREAM_FA_PART2}`,
        'الماس مووی',
        'زرفیلم',
        'زر فیلم',
        'دیجی موویز',
        'دیجی مووی',
        'فیلم تو مووی',
        'فیلم2مووی',
        'فیلم ۲ مووی',
        'فیلم تو سریال',
        'فیلم2سریال',
        'فیلم ۲ سریال',
        'آپ تی وی',
        'آپ‌تی‌وی',
        'بیا تو مووی',
        'بیا2مووی',
        'بیا۲مووی',
        'بیا تو اچ دی',
        'بیا2اچ دی',
        'اول دانلود',
        'هگز دانلود',
        'سلام دانلود',
        'دانلودها',
        'فیلم گیر',
        'ساب تایتل استار',
        'ساب‌تایتل استار',
        'سابسین',
        'سابتایتل استار',
        'موبو مووی',
        'سی نما',
        'فیلم بان',
        'مای فیلم',
        'دنیای سریال',
        'ایران فیلم',
        'والا مووی',
        'فارسی مووی',
        'تاینی موویز',
        'تاینی مووی',
        'نایت مووی',
        'آلفا مووی',
        'فیلم کده',
        'گلچین دانلود',
        'دیبا موویز',
        'دیبا مووی',
        'لرد مووی',
        'آی فیلم',
        'نماوا',
        'فیلیمو',
        'فیلم نت',
        'تلوبیون',
        'مستر مووی',
        'مکس مووی',
        'هکس دانلود',
        'مویز',
        'موی‌ز',
        'بیس مووی',
        'کینگ مووی',
        'مووی کده',
        'آریا مووی',
        'پارسی فیلم',
        'تایم مووی',
        'مووی باز',
        'ساب فیلم',
        'ساب فارسی',
        'ساب سنتر',
        'زیرنویس ها',
        'زیرنویس فا',
        'فارس ساب',
        'ایران ساب',
        'پرشین ساب',
        'اسکای مووی',
        'نکست مووی',
        'برترین مووی',
        'مگا مووی',
        'تهران مووی',
        'ای فیلم',
        'فیلم فا',
        'مووی فا',
        'مووی لند',
        'فیلم لند',
        'سینما لند',
        'سرمایه فیلم'
    ].filter(Boolean);

    // Common third-party Latin site names / handles / domains
    const LATIN_SITE_CORES = [
        `${escapeRegex(UPSTREAM_EN_STEM)}e?[\\s._\\-]*${escapeRegex(UPSTREAM_EN_PART2)}`,
        'almas[\\s._\\-]*moviez?',
        'zar[\\s._\\-]*film',
        'digi[\\s._\\-]*moviez?',
        'film[\\s._\\-]*(?:2|to)[\\s._\\-]*moviez?',
        'film[\\s._\\-]*(?:2|to)[\\s._\\-]*serial',
        'up[\\s._\\-]*tvs?',
        'bia[\\s._\\-]*(?:2|to)[\\s._\\-]*moviez?',
        'bia[\\s._\\-]*(?:2|to)[\\s._\\-]*hd',
        'aval[\\s._\\-]*download',
        'hex[\\s._\\-]*download',
        'salam[\\s._\\-]*dl',
        'downloadha',
        'film[\\s._\\-]*gir',
        'subtitle[\\s._\\-]*star',
        'subscene',
        'open[\\s._\\-]*subtitles?',
        'mobo[\\s._\\-]*moviez?',
        '30nama',
        'film[\\s._\\-]*ban',
        'my[\\s._\\-]*film',
        'donyaye[\\s._\\-]*serial',
        'iran[\\s._\\-]*film',
        'vala[\\s._\\-]*moviez?',
        'farsi[\\s._\\-]*moviez?',
        'tiny[\\s._\\-]*moviez?',
        'night[\\s._\\-]*moviez?',
        'alpha[\\s._\\-]*moviez?',
        'film[\\s._\\-]*kadeh',
        'golchin[\\s._\\-]*dl',
        'diba[\\s._\\-]*moviez?',
        'lord[\\s._\\-]*moviez?',
        'namava',
        'filimo',
        'filmnet',
        'mr[\\s._\\-]*moviez?',
        'max[\\s._\\-]*moviez?',
        'base[\\s._\\-]*moviez?',
        'king[\\s._\\-]*moviez?',
        'movie[\\s._\\-]*kadeh',
        'aria[\\s._\\-]*moviez?',
        'parsi[\\s._\\-]*film',
        'time[\\s._\\-]*moviez?',
        'movie[\\s._\\-]*baz',
        'sub[\\s._\\-]*film',
        'sub[\\s._\\-]*farsi',
        'sub[\\s._\\-]*center',
        'zirnevis(?:ha|fa)',
        'fars[\\s._\\-]*sub',
        'iran[\\s._\\-]*sub',
        'persian[\\s._\\-]*sub',
        'sky[\\s._\\-]*moviez?',
        'next[\\s._\\-]*moviez?',
        'mega[\\s._\\-]*moviez?',
        'tehran[\\s._\\-]*moviez?',
        'movie[\\s._\\-]*land',
        'film[\\s._\\-]*land',
        'cinema[\\s._\\-]*land',
        'yify',
        'yts',
        'rarbg',
        'subf2m',
        'addic7ed',
        'podnapisi',
        'subdl',
        'my[\\s._\\-]*subtitles?',
        'saymyname\\.website'
    ];

    // Sort Persian patterns longest-first so shorter substrings don't partially match
    const sortedPersianPatterns = [...PERSIAN_SITE_PATTERNS]
        .sort((a, b) => b.length - a.length)
        .map(p => faFlex(p));

    const persianBrandRegex = new RegExp(
        `(?:${sortedPersianPatterns.join('|')})`,
        'gi'
    );

    const latinBrandRegex = new RegExp(
        `(?:https?:\\/\\/)?(?:www\\.)?(?:(?:t|telegram)\\.me\\/)?[@#]?(?:${LATIN_SITE_CORES.join('|')})(?:\\.[a-z]{2,10})?(?:\\/\\S*)?`,
        'gi'
    );

    // Protect existing FreeMovie / فیری مووی mentions during replacement
    const PROTECT_TOKEN_FA = '__FM_BRAND_FA__';
    const PROTECT_TOKEN_EN = '__FM_BRAND_EN__';
    const existingFaRegex = new RegExp(faFlex('فیری مووی'), 'g');
    const existingEnRegex = /(?<![a-z0-9])free\s*movie(?:\s*ir)?(?![a-z0-9])/gi;
    const freeMovieDomainRegex = /(?:https?:\/\/)?(?:www\.)?freemovieir\.github\.io(?:\/\S*)?/gi;

    // Cleanup patterns for track labels
    const emptyBracketsRegex = /[\[\(\{]\s*[\]\)\}]/g;
    const edgePunctuationRegex = /^[\s\-–—_|•:/\\.,]+|[\s\-–—_|•:/\\.,]+$/g;
    const multiSpaceRegex = /\s{2,}/g;
    const duplicateBrandFaRegex = /(?:فیری\s+مووی)(?:[\s\-–—_|•:/\\.,]+(?:فیری\s+مووی))+/g;
    const duplicateBrandEnRegex = /FreeMovie(?:[\s\-–—_|•:/\\.,]+FreeMovie)+/gi;

    /**
     * Replaces any third-party movie/series/subtitle site mention with FreeMovie branding.
     */
    function sanitizeSubtitleText(text) {
        if (!text || typeof text !== 'string') return text || '';

        // 1. Temporarily protect FreeMovie mentions (keep canonical domain intact)
        const preservedDomains = [];
        let out = text.replace(freeMovieDomainRegex, match => {
            const idx = preservedDomains.push(match) - 1;
            return `__FM_DOMAIN_${idx}__`;
        });
        out = out.replace(existingFaRegex, PROTECT_TOKEN_FA);
        out = out.replace(existingEnRegex, PROTECT_TOKEN_EN);

        // 2. Replace third-party Latin domains/handles/names with FreeMovie
        out = out.replace(latinBrandRegex, BRAND_EN);

        // 3. Replace third-party Persian names with فیری مووی
        out = out.replace(persianBrandRegex, BRAND_FA);

        // 4. Restore protected FreeMovie mentions
        out = out.replace(new RegExp(PROTECT_TOKEN_FA, 'g'), BRAND_FA);
        out = out.replace(new RegExp(PROTECT_TOKEN_EN, 'g'), BRAND_EN);
        out = out.replace(/__FM_DOMAIN_(\d+)__/g, (_, i) => preservedDomains[Number(i)] || '');

        // 5. Collapse duplicate consecutive brand mentions (e.g. "FreeMovie - FreeMovie")
        out = out.replace(duplicateBrandFaRegex, BRAND_FA);
        out = out.replace(duplicateBrandEnRegex, BRAND_EN);

        return out;
    }

    /**
     * Strips third-party provider names from track labels or filenames.
     */
    function stripForTrackLabel(text) {
        if (!text || typeof text !== 'string') return '';
        let out = text;
        out = out.replace(latinBrandRegex, '');
        out = out.replace(persianBrandRegex, '');
        out = out.replace(emptyBracketsRegex, '');
        out = out.replace(multiSpaceRegex, ' ');
        out = out.replace(edgePunctuationRegex, '');
        return out.trim();
    }

    /**
     * Strips HTML/ASS formatting tags from a cue line while preserving line breaks.
     */
    function stripCueTags(text) {
        return String(text || '')
            .replace(/\{\\[^}]*\}/g, '') // ASS/SSA override tags like {\an8}
            .replace(/<\/?(?:i|b|u|font|c|v|lang|ruby|rt)[^>]*>/gi, '')
            .replace(/<[^>]+>/g, '')
            .trim();
    }

    /**
     * Parses SRT ("00:01:02,500") or VTT ("00:01:02.500" / "01:02.500") timestamp to seconds.
     */
    function parseTimestamp(raw) {
        const clean = String(raw || '').trim().replace(',', '.');
        const match = clean.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\.(\d{1,3})$/);
        if (!match) return NaN;
        const hours = match[1] ? Number(match[1]) : 0;
        const minutes = Number(match[2]);
        const seconds = Number(match[3]);
        const ms = Number(match[4].padEnd(3, '0'));
        return hours * 3600 + minutes * 60 + seconds + ms / 1000;
    }

    /**
     * Formats seconds to WebVTT timestamp "HH:MM:SS.mmm".
     */
    function formatVttTimestamp(totalSeconds) {
        const clamped = Math.max(0, Number(totalSeconds) || 0);
        const totalMs = Math.round(clamped * 1000);
        const hours = Math.floor(totalMs / 3600000);
        const minutes = Math.floor((totalMs % 3600000) / 60000);
        const seconds = Math.floor((totalMs % 60000) / 1000);
        const ms = totalMs % 1000;
        return (
            String(hours).padStart(2, '0') + ':' +
            String(minutes).padStart(2, '0') + ':' +
            String(seconds).padStart(2, '0') + '.' +
            String(ms).padStart(3, '0')
        );
    }

    /**
     * Parses SRT or WebVTT text into an array of sanitized cues:
     * [{ start: number, end: number, text: string }]
     */
    function parseSubtitles(rawText) {
        if (!rawText || typeof rawText !== 'string') return [];

        const normalized = rawText
            .replace(/^\uFEFF/, '')
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n');

        const blocks = normalized.split(/\n{2,}/);
        const cues = [];

        for (const block of blocks) {
            const lines = block.split('\n').map(l => l.trimEnd());
            if (!lines.length) continue;

            // Skip WEBVTT header, NOTE, STYLE, REGION blocks
            const firstTrim = lines[0].trim();
            if (
                firstTrim.startsWith('WEBVTT') ||
                firstTrim.startsWith('NOTE') ||
                firstTrim.startsWith('STYLE') ||
                firstTrim.startsWith('REGION')
            ) {
                continue;
            }

            let timeIdx = -1;
            for (let i = 0; i < Math.min(lines.length, 3); i++) {
                if (lines[i].includes('-->')) {
                    timeIdx = i;
                    break;
                }
            }
            if (timeIdx === -1) continue;

            const timeLine = lines[timeIdx];
            const parts = timeLine.split('-->');
            if (parts.length < 2) continue;

            const start = parseTimestamp(parts[0].trim());
            const endToken = parts[1].trim().split(/\s+/)[0];
            const end = parseTimestamp(endToken);
            if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

            const textLines = lines
                .slice(timeIdx + 1)
                .map(line => sanitizeSubtitleText(stripCueTags(line)))
                .filter(Boolean);

            if (!textLines.length) continue;

            cues.push({
                start,
                end,
                text: textLines.join('\n')
            });
        }

        cues.sort((a, b) => a.start - b.start || a.end - b.end);
        return cues;
    }

    /**
     * Converts cues array (or raw SRT/VTT text) into sanitized WebVTT string.
     */
    function toWebVtt(input) {
        const cues = Array.isArray(input) ? input : parseSubtitles(input);
        const lines = ['WEBVTT', ''];
        for (const cue of cues) {
            lines.push(`${formatVttTimestamp(cue.start)} --> ${formatVttTimestamp(cue.end)}`);
            lines.push(sanitizeSubtitleText(cue.text));
            lines.push('');
        }
        return lines.join('\n');
    }

    /**
     * Returns all active cues at a given playback time (seconds), applying optional offset.
     */
    function getActiveCues(cues, currentTime, offsetSeconds = 0) {
        if (!Array.isArray(cues) || !cues.length) return [];
        const adjusted = currentTime - (Number(offsetSeconds) || 0);
        return cues.filter(c => adjusted >= c.start && adjusted <= c.end);
    }

    /**
     * Detects whether a subtitle line is predominantly Persian/Arabic (RTL) or Latin (LTR).
     */
    function detectDirection(text) {
        const clean = String(text || '');
        const rtlChars = (clean.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
        const ltrChars = (clean.match(/[A-Za-z]/g) || []).length;
        if (rtlChars === 0 && ltrChars > 0) return 'ltr';
        return 'rtl';
    }

    /**
     * Decodes raw subtitle bytes using UTF-8 with Windows-1256 (Persian legacy SRT) fallback.
     */
    function decodeSubtitleBytes(arrayBuffer) {
        const bytes = new Uint8Array(arrayBuffer);
        // UTF-8 BOM
        if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
            return new TextDecoder('utf-8').decode(bytes.subarray(3));
        }
        // UTF-16LE / BE BOM
        if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
            return new TextDecoder('utf-16le').decode(bytes.subarray(2));
        }
        if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
            return new TextDecoder('utf-16be').decode(bytes.subarray(2));
        }

        const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        // If many replacement characters appear, retry as Windows-1256 (common for Persian .srt files)
        const replacementCount = (utf8Text.match(/\uFFFD/g) || []).length;
        if (replacementCount > 2) {
            try {
                return new TextDecoder('windows-1256').decode(bytes);
            } catch {
                return utf8Text;
            }
        }
        return utf8Text;
    }

    /**
     * Creates a sanitized WebVTT Blob URL (browser only).
     */
    function createSanitizedVttBlobUrl(cuesOrRaw) {
        if (typeof Blob === 'undefined' || typeof URL === 'undefined') return '';
        const vtt = toWebVtt(cuesOrRaw);
        const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
        return URL.createObjectURL(blob);
    }

    root.FreeMovieSubtitle = {
        BRAND_FA,
        BRAND_EN,
        sanitizeSubtitleText,
        stripForTrackLabel,
        stripCueTags,
        parseTimestamp,
        formatVttTimestamp,
        parseSubtitles,
        toWebVtt,
        getActiveCues,
        detectDirection,
        decodeSubtitleBytes,
        createSanitizedVttBlobUrl
    };
})(typeof window !== 'undefined' ? window : globalThis);
