import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

test('main pages canonicalize to themselves, not the homepage', () => {
  for (const [file, url] of [
    ['search/index.html', 'https://freemovieir.github.io/search/'],
    ['genres/index.html', 'https://freemovieir.github.io/genres/'],
    ['watchlist/index.html', 'https://freemovieir.github.io/watchlist/'],
    ['movie/index.html', 'https://freemovieir.github.io/movie/'],
    ['series/index.html', 'https://freemovieir.github.io/series/'],
  ]) {
    assert.match(read(file), new RegExp(`rel="canonical"[^>]*href="${url}"|href="${url}"[^>]*rel="canonical"|rel="canonical"\\s+href="${url}"`), file);
  }
});

test('no empty structured-data rating is shipped', () => {
  assert.doesNotMatch(read('movie/index.html'), /"ratingValue":\s*""/);
  assert.doesNotMatch(read('movie/index.html'), /"name":\s*""/);
});

test('manifest is installable and points at real icons', () => {
  const manifest = JSON.parse(read('fav/site.webmanifest'));
  assert.equal(manifest.name, 'فیری مووی');
  assert.equal(manifest.dir, 'rtl');
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(root, icon.src)), icon.src);
  }
});

test('sitemap has no dead or duplicate entries', () => {
  const sitemap = read('sitemap.xml');
  assert.doesNotMatch(sitemap, /about-index/);
  assert.doesNotMatch(sitemap, /freemovieir\.github\.io\/index\.html/);
  assert.match(sitemap, /freemovieir\.github\.io\/genres\//);
});

test('homepage search goes to search page with query support', () => {
  assert.match(read('index.html'), /class="hero-search" action="\/search\/"/);
  assert.match(read('search/search.js'), /params\.get\('q'\)/);
  assert.match(read('search/search.js'), /fa-IR/);
  assert.match(read('search/search.js'), /en-US/);
});

test('issue links point at the real repository', () => {
  const home = read('index.html');
  assert.doesNotMatch(home, /https:\/\/freemovieir\.github\.io\/issues/);
  assert.doesNotMatch(home, /FreeMovieIR\/web/);
});

test('no blocking alerts on main flows', () => {
  for (const file of ['script.js', 'search/search.js', 'movie/movie.js', 'series/series.js']) {
    assert.doesNotMatch(read(file), /\balert\(/, file);
  }
});

test('api client never caches credentials in keys', () => {
  assert.match(read('js/apiClient.js'), /cacheKeyFor/);
  assert.match(read('js/apiClient.js'), /searchParams\.delete/);
});

test('detail pages have cinematic layout, cast and legal providers', () => {
  for (const file of ['movie/index.html', 'series/index.html']) {
    const html = read(file);
    assert.match(html, /detail-main/, file);
    assert.match(html, /id="cast-row"/, file);
    assert.match(html, /id="watch-providers"/, file);
    assert.match(html, /detailExtras\.js/, file);
    assert.match(html, /js\/ui\.js/, file);
  }
  assert.match(read('js/detailExtras.js'), /watch\/providers/);
});
