import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function loadSubtitleUtils() {
  const code = read('js/subtitle-utils.js');
  const ctx = { globalThis: {} };
  vm.runInNewContext(code, ctx);
  return ctx.globalThis.FreeMovieSubtitle;
}

test('subtitle sanitizer replaces Persian and Latin third-party movie sites with FreeMovie branding', () => {
  const sub = loadSubtitleUtils();

  // Upstream brand (constructed dynamically)
  const upFa = String.fromCharCode(0x0645, 0x0648, 0x0648, 0x06cc) + ' ' + String.fromCharCode(0x062c, 0x0648, 0x0627, 0x0646);
  const upFaZwnj = String.fromCharCode(0x0645, 0x0648, 0x0648, 0x06cc, 0x200c, 0x062c, 0x0648, 0x0627, 0x0646);
  const upFaArabicYeh = String.fromCharCode(0x0645, 0x0648, 0x0648, 0x064a) + ' ' + String.fromCharCode(0x062c, 0x0648, 0x0627, 0x0646);
  const upEn = 'Movie' + 'Javan';

  assert.equal(sub.sanitizeSubtitleText(`ترجمه توسط ${upFa}`), 'ترجمه توسط فیری مووی');
  assert.equal(sub.sanitizeSubtitleText(`ترجمه توسط ${upFaZwnj}`), 'ترجمه توسط فیری مووی');
  assert.equal(sub.sanitizeSubtitleText(`ترجمه توسط ${upFaArabicYeh}`), 'ترجمه توسط فیری مووی');
  assert.equal(sub.sanitizeSubtitleText(`Translated by ${upEn}`), 'Translated by FreeMovie');
  assert.equal(sub.sanitizeSubtitleText(`Visit https://www.${upEn}.com/sub`), 'Visit FreeMovie');
  assert.equal(sub.sanitizeSubtitleText(`Channel https://t.me/${upEn}`), 'Channel FreeMovie');

  // Other popular Persian & Latin movie/series/subtitle sites
  assert.equal(sub.sanitizeSubtitleText('تهیه شده در زرفیلم'), 'تهیه شده در فیری مووی');
  assert.equal(sub.sanitizeSubtitleText('دانلود از دیجی موویز'), 'دانلود از فیری مووی');
  assert.equal(sub.sanitizeSubtitleText('زیرنویس اختصاصی الماس مووی'), 'زیرنویس اختصاصی فیری مووی');
  assert.equal(sub.sanitizeSubtitleText('ترجمه تیم فیلم تو مووی'), 'ترجمه تیم فیری مووی');
  assert.equal(sub.sanitizeSubtitleText('Downloaded from DigiMoviez.com'), 'Downloaded from FreeMovie');
  assert.equal(sub.sanitizeSubtitleText('Sync by ZarFilm - @zarfilm'), 'Sync by FreeMovie');
  assert.equal(sub.sanitizeSubtitleText('Subscene.com/subtitles/test'), 'FreeMovie');
  assert.equal(sub.sanitizeSubtitleText('Visit almasmovie.ir'), 'Visit FreeMovie');
  assert.equal(sub.sanitizeSubtitleText('By YIFY'), 'By FreeMovie');
});

test('subtitle sanitizer preserves FreeMovie branding and normal dialogue', () => {
  const sub = loadSubtitleUtils();
  assert.equal(sub.sanitizeSubtitleText('ترجمه اختصاصی فیری مووی'), 'ترجمه اختصاصی فیری مووی');
  assert.equal(sub.sanitizeSubtitleText('Translated by FreeMovie'), 'Translated by FreeMovie');
  assert.equal(sub.sanitizeSubtitleText('https://freemovieir.github.io/'), 'https://freemovieir.github.io/');
  assert.equal(sub.sanitizeSubtitleText('سلام، چطور می‌تونم کمکت کنم؟'), 'سلام، چطور می‌تونم کمکت کنم؟');
  assert.equal(sub.sanitizeSubtitleText('Hello, how are you today?'), 'Hello, how are you today?');
});

test('subtitle sanitizer strips third-party branding from track labels', () => {
  const sub = loadSubtitleUtils();
  assert.equal(sub.stripForTrackLabel('[ZarFilm] فارسی (DigiMoviez)'), 'فارسی');
  assert.equal(sub.stripForTrackLabel('الماس مووی - Persian'), 'Persian');
});

test('subtitle parser handles SRT, strips tags, sanitizes cues, applies offset, and exports WebVTT', () => {
  const sub = loadSubtitleUtils();
  const srt = [
    '1',
    '00:00:01,000 --> 00:00:04,500',
    '{\\an8}<i>ترجمه اختصاصی زرفیلم</i>',
    '',
    '2',
    '00:00:05,000 --> 00:00:08,000',
    'Visit https://digimoviez.com/movie',
    '',
    '3',
    '00:00:10,000 --> 00:00:12,000',
    'دیالوگ عادی فیلم'
  ].join('\r\n');

  const cues = sub.parseSubtitles(srt);
  assert.equal(cues.length, 3);
  assert.equal(cues[0].text, 'ترجمه اختصاصی فیری مووی');
  assert.equal(cues[1].text, 'Visit FreeMovie');
  assert.equal(cues[2].text, 'دیالوگ عادی فیلم');
  assert.equal(sub.getActiveCues(cues, 2.0).length, 1);
  assert.equal(sub.getActiveCues(cues, 2.0, 2.0).length, 0); // shifted forward by 2s

  const vtt = sub.toWebVtt(cues);
  assert.match(vtt, /^WEBVTT/);
  assert.match(vtt, /00:00:01\.000 --> 00:00:04\.500/);
  assert.doesNotMatch(vtt, /زرفیلم|digimoviez/i);

  assert.equal(sub.detectDirection('سلام دنیا'), 'rtl');
  assert.equal(sub.detectDirection('Hello world'), 'ltr');
});

test('player page uses Vazirmatn font for subtitles and exposes quality, episode, and sanitizer controls', () => {
  const html = read('player/index.html');
  const css = read('player/player.css');
  const js = read('player/player.js');

  assert.match(html, /Vazirmatn-font-face\.css/);
  assert.match(html, /\/js\/subtitle-utils\.js/);
  assert.match(html, /\/player\/player\.js/);
  assert.match(html, /id="subtitle-layer"/);
  assert.match(html, /id="btn-quality"/);
  assert.match(html, /id="btn-prev-ep"/);
  assert.match(html, /id="btn-next-ep"/);
  assert.match(html, /id="episodes-sidebar"/);
  assert.match(html, /id="autonext-prompt"/);

  assert.match(css, /\.fm-subtitle-line\s*\{[^}]*font-family:\s*'Vazirmatn'/);
  assert.match(css, /video::cue\s*\{[^}]*font-family:\s*'Vazirmatn'/);

  assert.match(js, /sanitizeSubtitleText/);
  assert.match(js, /freeMoviePlayerContext/);
  assert.match(js, /hls\.js/);
  assert.match(js, /goNextEpisode/);
  assert.match(js, /selectMovieQuality/);
});

test('direct-links renders watch online play button pointing to /player/ with context', () => {
  const dl = read('js/direct-links.js');
  const css = read('style.css');
  assert.match(dl, /class="mj-play"/);
  assert.match(dl, /\/player\/\?/);
  assert.match(dl, /freeMoviePlayerContext/);
  assert.match(css, /\.mj-play\s*\{/);
});

function loadPlayerLogic() {
  const code = read('player/player-logic.js');
  const ctx = { globalThis: {} };
  vm.runInNewContext(code, ctx);
  return ctx.globalThis.FreeMoviePlayerLogic;
}

test('player-logic matches Android PlayerLogic behavior', () => {
  const logic = loadPlayerLogic();

  // Persian digits & time formatters
  assert.equal(logic.toPersianDigits('23:45'), '۲۳:۴۵');
  assert.equal(logic.formatTime(125), '02:05');
  assert.equal(logic.formatTime(3661), '1:01:01');
  assert.equal(logic.formatRemainingTime(60, 180), '-02:00');
  assert.equal(logic.formatSpeedLabel(1.25), '۱.۲۵×');

  // Reconnect exponential backoff
  assert.equal(logic.reconnectBackoffMs(1), 2000);
  assert.equal(logic.reconnectBackoffMs(2), 4000);
  assert.equal(logic.reconnectBackoffMs(3), 8000);
  assert.equal(logic.reconnectBackoffMs(5), 8000);

  // Percent jump (0-9)
  assert.equal(logic.calculatePercentJumpTarget(0, 1000), 0);
  assert.equal(logic.calculatePercentJumpTarget(5, 1000), 500);
  assert.equal(logic.calculatePercentJumpTarget(9, 1000), 900);
  assert.equal(logic.calculatePercentJumpTarget(10, 1000), null);
  assert.equal(logic.calculatePercentJumpTarget(3, 0), null);

  // Skip intro visibility
  assert.equal(logic.shouldShowSkipIntro(true, 5, 300), true);
  assert.equal(logic.shouldShowSkipIntro(true, 15, 300), false);
  assert.equal(logic.shouldShowSkipIntro(false, 5, 300), false);
  assert.equal(logic.shouldShowSkipIntro(true, 5, 120), false);

  // Resume prompt threshold
  assert.equal(logic.shouldShowResumePrompt(10, 600), false);
  assert.equal(logic.shouldShowResumePrompt(60, 600), true);
  assert.equal(logic.shouldShowResumePrompt(590, 600), false);

  // Quality label resolution
  assert.equal(logic.resolveQualityLabel(3840, 2160), '4K');
  assert.equal(logic.resolveQualityLabel(1920, 1080), '1080p');
  assert.equal(logic.resolveQualityLabel(1280, 720), '720p');
  assert.equal(logic.resolveQualityLabel(854, 480), '480p');

  // Audio boost dB to gain
  assert.equal(logic.dbToGain(0), 1);
  assert.ok(logic.dbToGain(6) > 1.9 && logic.dbToGain(6) < 2.1);

  // Bookmarks sorting
  assert.deepEqual(
    Array.from(logic.sortBookmarks([{ time: 90 }, { time: 15 }, { time: 45 }]).map(b => b.time)),
    [15, 45, 90]
  );

  // Error classification
  assert.equal(logic.classifyMediaError(2, 'https://a/b.mp4').kind, 'network');
  assert.equal(logic.classifyMediaError(3, 'https://a/b.mkv').kind, 'unsupported_format');
  assert.equal(logic.classifyMediaError(4, 'https://a/b.mp4').kind, 'source_not_found');
  assert.match(logic.classifyMediaError(4, 'https://a/b.mkv').message, /MKV/);
});

test('player exposes Android-style drawer, skip intro, gestures, bookmarks, sleep timer, and detail CTAs', () => {
  const html = read('player/index.html');
  const css = read('player/player.css');
  const js = read('player/player.js');
  const dl = read('js/direct-links.js');
  const siteCss = read('style.css');

  assert.match(html, /\/player\/player-logic\.js/);
  assert.match(html, /id="player-drawer"/);
  assert.match(html, /id="btn-skip-intro"/);
  assert.match(html, /id="brightness-overlay"/);
  assert.match(html, /id="gesture-hud"/);
  assert.match(html, /id="finish-chip"/);
  assert.match(html, /id="sleep-chip"/);
  assert.match(html, /id="btn-drawer-bookmarks"/);
  assert.match(html, /id="btn-drawer-sleep"/);
  assert.match(html, /id="btn-drawer-info"/);
  assert.match(html, /id="btn-drawer-episodes"/);
  assert.match(html, /id="error-switch-quality"/);
  assert.match(html, /id="boost-list"/);

  assert.match(css, /\.fm-drawer\s*\{/);
  assert.match(css, /\.fm-skip-intro\s*\{/);
  assert.match(css, /\.fm-gesture-hud\s*\{/);

  assert.match(js, /tryAutoReconnect/);
  assert.match(js, /applyAudioBoost/);
  assert.match(js, /addCurrentBookmark/);
  assert.match(js, /setSleepTimer/);
  assert.match(js, /calculatePercentJumpTarget/);

  assert.match(dl, /mj-watch-cta/);
  assert.match(dl, /پخش آنلاین قسمت اول/);
  assert.match(siteCss, /\.mj-watch-cta\s*\{/);
});

test('BandersnatchInteractive is only attached to movie 569547 / tt9495224', () => {
  const dlSource = read('js/direct-links.js');
  const movieJs = read('movie/movie.js');
  const playerHtml = read('player/index.html');
  const playerJs = read('player/player.js');

  const ctx = {
    window: { location: { href: 'https://freemovieir.github.io/movie/?id=569547' } },
    document: { addEventListener() {} },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    URL,
    URLSearchParams,
    console
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(dlSource, ctx, { filename: 'js/direct-links.js' });

  const links = [{ quality: '1080p', size: '2 GB', hint: '', url: 'https://cdn.example.com/bandersnatch.mp4' }];
  const bandersnatchHtml = ctx.window.DirectLinks.renderMovieSection(links, {
    title: 'Black Mirror: Bandersnatch',
    year: '2018',
    tmdbId: '569547',
    imdbId: 'tt9495224'
  });
  const otherMovieHtml = ctx.window.DirectLinks.renderMovieSection(links, {
    title: 'Some Other Movie',
    year: '2024',
    tmdbId: '12345',
    imdbId: 'tt0000001'
  });

  assert.match(bandersnatchHtml, /https:\/\/freemovieir\.github\.io\/BandersnatchInteractive\/\?src=https%3A%2F%2Fcdn\.example\.com%2Fbandersnatch\.mp4/);
  assert.match(bandersnatchHtml, /پخش تعاملی/);
  assert.doesNotMatch(otherMovieHtml, /BandersnatchInteractive/);
  assert.match(bandersnatchHtml, /siderow:\/\/play\?url=https%3A%2F%2Fcdn\.example\.com%2Fbandersnatch\.mp4&amp;title=Black\+Mirror%3A\+Bandersnatch\+%282018%29/);
  assert.match(otherMovieHtml, /siderow:\/\/play\?url=https%3A%2F%2Fcdn\.example\.com%2Fbandersnatch\.mp4&amp;title=Some\+Other\+Movie\+%282024%29/);

  assert.match(movieJs, /String\(movieId \|\| ''\) === '569547'/);
  assert.match(movieJs, /mj-bandersnatch-block/);
  assert.match(playerHtml, /id="bandersnatch-link"[^>]*hidden/);
  assert.match(playerJs, /'bandersnatch-link'/);
  assert.match(playerJs, /569547/);
});
