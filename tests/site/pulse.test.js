import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const PULSE_REPO_URL = 'https://github.com/TheGreatAzizi/Pulse-Download-Manager/';
const PULSE_RELEASES_LATEST = 'https://github.com/TheGreatAzizi/Pulse-Download-Manager/releases/latest';
const PULSE_CHROME_STORE = 'https://chromewebstore.google.com/detail/fffjienehakeaedhbemeliipndndhmcf';

test('pulse page exists with canonical URL, icon, repo and Chrome Web Store links', () => {
  const html = read('pulse/index.html');
  assert.match(html, /rel="canonical" href="https:\/\/freemovieir\.github\.io\/pulse\/"/);
  assert.ok(fs.existsSync(path.join(root, 'images/pulse-icon.png')));
  assert.ok(html.includes(PULSE_REPO_URL));
  assert.ok(html.includes(PULSE_RELEASES_LATEST));
  assert.ok(html.includes(PULSE_CHROME_STORE));
  assert.match(html, /id="extension"/);
  assert.match(html, /id="downloads"/);
  assert.match(html, /src="\/pulse\/pulse\.js"/);
  assert.match(html, /src="\/js\/layout\.js"/);
});

test('pulse.js hydrates from GitHub latest release API with platform matchers', () => {
  const js = read('pulse/pulse.js');
  assert.match(js, /api\.github\.com\/repos\/\$\{PULSE_REPO\}\/releases\/latest/);
  assert.match(js, /TheGreatAzizi\/Pulse-Download-Manager/);
  for (const id of [
    'pulse-win-setup-x64',
    'pulse-win-setup-arm64',
    'pulse-win-portable-x64',
    'pulse-mac-arm64-dmg',
    'pulse-mac-x64-dmg',
    'pulse-linux-appimage',
    'pulse-linux-deb',
    'pulse-android-arm64',
    'pulse-android-universal',
    'pulse-ext-chrome-zip',
    'pulse-ext-firefox-zip',
  ]) {
    assert.ok(js.includes(id), `missing matcher for ${id}`);
  }
});

test('download page, layout footer, homepage footer and sitemap expose Pulse and extension links', () => {
  const dl = read('dl/index.html');
  assert.ok(dl.includes(PULSE_RELEASES_LATEST));
  assert.ok(dl.includes(PULSE_CHROME_STORE));
  assert.match(dl, /href="\/pulse\/"/);
  assert.match(dl, /href="\/pulse\/#extension"/);
  assert.match(dl, /hydrateLatestRelease\('TheGreatAzizi\/Pulse-Download-Manager',\s*'pulse-app-link',\s*'pulse-app-version-meta',\s*\[\]\)/);

  assert.match(read('js/layout.js'), /href="\/pulse\/"/);
  assert.match(read('index.html'), /href="\/pulse\/"/);
  assert.match(read('sitemap.xml'), /https:\/\/freemovieir\.github\.io\/pulse\//);
});
