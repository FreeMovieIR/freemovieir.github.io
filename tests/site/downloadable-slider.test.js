import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function loadHelpers() {
  const code = read('js/downloadable-slider.js');
  const sandbox = {
    URL,
    Date,
    console,
    globalThis: {},
    window: { FreeMovieUI: null, localStorage: null },
    document: undefined
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(code, sandbox, { filename: 'js/downloadable-slider.js' });
  return sandbox.window.DownloadableSliderHelpers;
}

test('homepage wires downloadable movies & series slider alongside hero slider', () => {
  const home = read('index.html');
  assert.match(home, /id="featured-slider-container"/);
  assert.match(home, /id="downloadable-slider-container"/);
  assert.match(home, /data-dl-filter="all"/);
  assert.match(home, /data-dl-filter="movie"/);
  assert.match(home, /data-dl-filter="tv"/);
  assert.match(home, /src="js\/downloadable-slider\.js"\s+defer/);
});

test('downloadable slider does not expose upstream source branding', () => {
  const js = read('js/downloadable-slider.js');
  assert.doesNotMatch(js, /moviejavan|مووی\s*جوان/i);
});

test('mergeAndRankCandidates mixes movies and series and sorts newest first', () => {
  const { mergeAndRankCandidates } = loadHelpers();
  const movies = [
    { videos_id: '100', title: 'Old Movie' },
    { videos_id: '200', title: 'New Movie' },
    { videos_id: '200', title: 'Duplicate Movie' }
  ];
  const series = [
    { videos_id: '150', title: 'Mid Series' },
    { videos_id: '210', title: 'Newest Series' }
  ];
  const result = mergeAndRankCandidates(movies, series, 10);
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.map(x => `${x.__type}:${x.videos_id}`))),
    ['tv:210', 'movie:200', 'tv:150', 'movie:100']
  );
});

test('extractAvailability verifies real movie links and ignores teasers', () => {
  const { extractAvailability } = loadHelpers();
  const onlyTeaser = {
    download_links: [
      { label: 'تیزر', download_url: 'https://cdn.example.com/teaser/1.mp4' },
      { label: 'Trailer', download_url: 'https://cdn.example.com/trailer.mp4' }
    ]
  };
  assert.equal(extractAvailability(onlyTeaser, 'movie').available, false);

  const valid = {
    download_links: [
      { label: '1080p', download_url: 'https://cdn.example.com/m1080.mp4' },
      { label: '1080p dup', download_url: 'https://cdn.example.com/m1080.mp4' },
      { label: '720p', download_url: 'https://cdn.example.com/m720.mp4' },
      { label: 'تیزر', download_url: 'https://cdn.example.com/teaser/1.mp4' },
      { label: 'bad', download_url: 'javascript:alert(1)' }
    ]
  };
  assert.deepEqual(JSON.parse(JSON.stringify(extractAvailability(valid, 'movie'))), {
    available: true,
    badgeText: '2 لینک',
    linksCount: 2
  });
});

test('extractAvailability verifies TV series seasons and episodes', () => {
  const { extractAvailability } = loadHelpers();
  const empty = { season: [{ seasons_name: 'S1', episodes: [{ file_url: '' }] }] };
  assert.equal(extractAvailability(empty, 'tv').available, false);

  const multi = {
    season: [
      { episodes: [{ file_url: 'https://cdn.example.com/s1e1.mp4' }, { file_url: 'https://cdn.example.com/s1e2.mp4' }] },
      { episodes: [{ download_url: 'https://cdn.example.com/s2e1.mp4' }] }
    ]
  };
  assert.deepEqual(JSON.parse(JSON.stringify(extractAvailability(multi, 'tv'))), {
    available: true,
    badgeText: '2 فصل',
    linksCount: 3
  });
});

test('filterItemsByType filters all, movie, and tv accurately', () => {
  const { filterItemsByType } = loadHelpers();
  const sample = [
    { id: 1, type: 'movie' },
    { id: 2, type: 'tv' },
    { id: 3, type: 'movie' }
  ];
  assert.equal(filterItemsByType(sample, 'all').length, 3);
  assert.equal(filterItemsByType(sample, 'movie').length, 2);
  assert.equal(filterItemsByType(sample, 'tv').length, 1);
});

test('escapeHtml neutralizes HTML special characters', () => {
  const { escapeHtml } = loadHelpers();
  assert.equal(
    escapeHtml(`<script>alert("x")</script>'&`),
    `&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39;&amp;`
  );
});

test('getSlidePositionClass positions active, prev, next, and far slides circularly', () => {
  const { getSlidePositionClass } = loadHelpers();
  assert.equal(getSlidePositionClass(0, 0, 5), 'is-active');
  assert.equal(getSlidePositionClass(1, 0, 5), 'is-next');
  assert.equal(getSlidePositionClass(4, 0, 5), 'is-prev');
  assert.equal(getSlidePositionClass(2, 0, 5), 'is-far-next');
  assert.equal(getSlidePositionClass(3, 0, 5), 'is-far-prev');
  assert.equal(getSlidePositionClass(3, 0, 8), 'is-hidden');
  assert.equal(getSlidePositionClass(0, 0, 1), 'is-active');
});

test('homepage uses vertical coverflow skeleton and high-res poster sizing', () => {
  const home = read('index.html');
  assert.match(home, /dl-coverflow-stage/);
  assert.match(home, /dl-coverflow-skeleton is-prev/);
  assert.match(home, /dl-coverflow-skeleton is-active/);
  assert.match(home, /dl-coverflow-skeleton is-next/);
  const js = read('js/downloadable-slider.js');
  assert.match(js, /'w500'/);
  assert.match(js, /dl-coverflow-slide/);
});
