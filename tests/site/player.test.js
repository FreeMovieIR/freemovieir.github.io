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
