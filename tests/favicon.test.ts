import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ICON_SHARP_EDGE,
  faviconHostCandidates,
  iconEdge,
  isFaviconDomain,
  parseIconLinks,
  parseManifestIconLinks,
  pickIcon,
  type SourceIcon,
} from '../lib/favicon.ts';

const png = (width: number, height = width): Buffer => {
  const body = Buffer.alloc(33);
  body.writeUInt8(0x89, 0);
  body.write('PNG', 1, 'ascii');
  body.writeUInt32BE(width, 16);
  body.writeUInt32BE(height, 20);
  return body;
};

const gif = (width: number, height: number): Buffer => {
  const body = Buffer.alloc(13);
  body.write('GIF89a', 0, 'ascii');
  body.writeUInt16LE(width, 6);
  body.writeUInt16LE(height, 8);
  return body;
};

const ico = (sizes: number[]): Buffer => {
  const body = Buffer.alloc(6 + sizes.length * 16);
  body.writeUInt16LE(0, 0);
  body.writeUInt16LE(1, 2);
  body.writeUInt16LE(sizes.length, 4);
  sizes.forEach((size, index) => {
    const byte = size === 256 ? 0 : size;
    body.writeUInt8(byte, 6 + index * 16);
    body.writeUInt8(byte, 6 + index * 16 + 1);
  });
  return body;
};

const jpeg = (width: number, height: number): Buffer => {
  const body = Buffer.alloc(24);
  body.writeUInt8(0xff, 0);
  body.writeUInt8(0xd8, 1);
  body.writeUInt8(0xff, 2);
  body.writeUInt8(0xe0, 3);
  body.writeUInt16BE(10, 4);
  body.writeUInt8(0xff, 14);
  body.writeUInt8(0xc0, 15);
  body.writeUInt16BE(17, 16);
  body.writeUInt8(8, 18);
  body.writeUInt16BE(height, 19);
  body.writeUInt16BE(width, 21);
  return body;
};

const icon = (body: Buffer, type = 'image/png'): SourceIcon => ({ body, type });

test('a real hostname is accepted, anything path-like or bare is not', () => {
  assert.equal(isFaviconDomain('example.com'), true);
  assert.equal(isFaviconDomain('feeds.arstechnica.com'), true);
  assert.equal(isFaviconDomain('localhost'), false);
  assert.equal(isFaviconDomain('..'), false);
  assert.equal(isFaviconDomain('example.com/path'), false);
  assert.equal(isFaviconDomain('http://example.com'), false);
  assert.equal(isFaviconDomain('-bad.com'), false);
});

test('a feed host is also tried as its publication domain', () => {
  assert.deepEqual(faviconHostCandidates('feeds.arstechnica.com'), ['feeds.arstechnica.com', 'arstechnica.com']);
  assert.deepEqual(faviconHostCandidates('arstechnica.com'), ['arstechnica.com']);
});

test('the size is read from the bytes, for PNG, GIF, ICO and JPEG', () => {
  assert.equal(iconEdge(png(192), 'image/png'), 192);
  assert.equal(iconEdge(gif(500, 300), 'image/gif'), 300);
  assert.equal(iconEdge(ico([16, 48]), 'image/x-icon'), 48);
  assert.equal(iconEdge(jpeg(1200, 800), 'image/jpeg'), 800);
});

test('an icon whose size cannot be measured is kept rather than guessed at', () => {
  assert.equal(iconEdge(Buffer.from('RIFF....WEBP'), 'image/webp'), Number.POSITIVE_INFINITY);
  assert.equal(iconEdge(Buffer.alloc(0), 'image/png'), Number.POSITIVE_INFINITY);
  assert.equal(iconEdge(Buffer.from('<svg/>'), 'image/svg+xml'), Number.POSITIVE_INFINITY);
});

test('declared icons are ordered by the size they claim, sharp ones first', () => {
  const html = `
    <link rel="icon" href="/small.png" sizes="16x16">
    <link rel="apple-touch-icon" href="/touch.png">
    <link rel="icon" href="/scale.svg">
    <link rel="icon" href="javascript:alert(1)">
  `;
  assert.deepEqual(parseIconLinks(html, 'https://example.com/'), [
    'https://example.com/touch.png',
    'https://example.com/scale.svg',
    'https://example.com/small.png',
  ]);
});

test('a manifest offers its largest icons and nothing else', () => {
  const hrefs = parseManifestIconLinks({
    icons: [
      { src: '/a.png', sizes: '192x192' },
      { src: '/b.svg', type: 'image/svg+xml' },
      { src: '/c.png', sizes: '512x512' },
      { src: '/d.png' },
      { src: 'javascript:alert(1)' },
    ],
  }, 'https://example.com/');

  assert.equal(hrefs.length, 3);
  assert.ok(hrefs.includes('https://example.com/c.png'));
  assert.ok(hrefs.includes('https://example.com/b.svg'));
  assert.ok(!hrefs.includes('https://example.com/d.png'));
  assert.equal(parseManifestIconLinks({}, 'https://example.com/').length, 0);
});

test('the search stops at the first icon sharp enough for a card', async () => {
  const asked: string[] = [];
  const chosen = await pickIcon([
    async () => { asked.push('small'); return icon(png(16)); },
    async () => { asked.push('large'); return icon(png(ICON_SHARP_EDGE)); },
    async () => { asked.push('never'); return icon(png(512)); },
  ]);
  assert.deepEqual(asked, ['small', 'large']);
  assert.equal(iconEdge(chosen!.body, chosen!.type), ICON_SHARP_EDGE);
});

test('when nothing is sharp, the largest small icon still beats bare initials', async () => {
  const chosen = await pickIcon([
    async () => icon(png(16)),
    async () => null,
    async () => icon(png(32)),
  ]);
  assert.equal(iconEdge(chosen!.body, chosen!.type), 32);
});

test('no icon at all is answered with nothing', async () => {
  assert.equal(await pickIcon([async () => null, async () => null]), null);
});
