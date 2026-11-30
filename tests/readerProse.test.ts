import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArticleParagraphs,
  linkifyParagraph,
  openingParagraph,
  parseImageBlock,
  parseTableBlock,
  webUrlHref,
} from '../lib/readerProse';

test('a stored body becomes its paragraphs and drops the promo line', () => {
  const body = 'The first real paragraph of the piece, long enough to read.\n\nRead more\n\nThe second paragraph continues the argument.';
  assert.deepEqual(buildArticleParagraphs(body), [
    'The first real paragraph of the piece, long enough to read.',
    'The second paragraph continues the argument.',
  ]);
});

test("a stored body gets the cleaner's own furniture rules, not only the reader's", () => {
  const body = [
    'The piece opens with a real paragraph, long enough to be read as prose.',
    '* Subscribers only',
    'Story text',
    'Size',
    'Small Standard Large',
    'And the piece carries on afterwards with more argument.',
  ].join('\n\n');
  assert.deepEqual(buildArticleParagraphs(body), [
    'The piece opens with a real paragraph, long enough to be read as prose.',
    'And the piece carries on afterwards with more argument.',
  ]);
});

test('a body saved before the dotted abbreviations were fixed is rejoined', () => {
  assert.deepEqual(buildArticleParagraphs('The U. S. economy grew, the E. U. said.'), [
    'The U.S. economy grew, the E.U. said.',
  ]);
});

test('a body saved with split digits is repaired before it is shown', () => {
  assert.deepEqual(buildArticleParagraphs('The figure reached 74, 000 readers in 2024.'), [
    'The figure reached 74,000 readers in 2024.',
  ]);
});

test('a table keeps its rows as a table rather than one run of words', () => {
  const body = '| Year | Share |\n| --- | --- |\n| 2024 | 41% |\n| 2025 | 44% |';
  const paragraphs = buildArticleParagraphs(body);
  assert.equal(paragraphs.length, 1);
  assert.equal(paragraphs[0].split('\n').length, 4);
});

test('a picture inside a sentence is dropped and its words kept', () => {
  const body = 'The chart below says it all. ![a chart](https://example.com/chart.png) And the rest follows.';
  assert.deepEqual(buildArticleParagraphs(body), ['The chart below says it all. And the rest follows.']);
});

test('a picture standing on its own is kept as the block it is', () => {
  const body = '![A wide photograph of a city at dusk](https://example.com/city.jpg)';
  assert.deepEqual(buildArticleParagraphs(body), [body]);
});

test('the lead is the first real paragraph, never a picture or a table', () => {
  const body = [
    '![A picture](https://example.com/a.jpg)',
    '| A | B |',
    '| --- | --- |',
    '| 1 | 2 |',
    'This is the opening paragraph of the piece, long enough to be the lead rather than a label.',
  ].join('\n\n');
  assert.equal(
    openingParagraph(body),
    'This is the opening paragraph of the piece, long enough to be the lead rather than a label.',
  );
});

test('a long lead is cut at a sentence rather than mid-word', () => {
  const sentence = 'The argument runs on for a while and then makes its point. ';
  const body = sentence.repeat(12);
  const lead = openingParagraph(body);
  assert.ok(lead.length <= 521, `lead was ${lead.length} characters`);
  assert.ok(lead.endsWith('.'), `lead ended with ${JSON.stringify(lead.slice(-12))}`);
});

test('a body with no prose has no lead', () => {
  assert.equal(openingParagraph('![A picture](https://example.com/a.jpg)'), '');
});

test('a bare address in prose becomes a link without swallowing the full stop', () => {
  const tokens = linkifyParagraph('Read it at https://example.com/piece. Then come back.');
  assert.deepEqual(tokens, [
    { text: 'Read it at ' },
    { text: 'https://example.com/piece', href: 'https://example.com/piece' },
    { text: '. Then come back.' },
  ]);
});

test('a markdown link keeps its label as the words and its address as the destination', () => {
  const tokens = linkifyParagraph('As [the piece](https://example.com/piece) argues.');
  assert.deepEqual(tokens, [
    { text: 'As ' },
    { text: 'the piece', href: 'https://example.com/piece' },
    { text: ' argues.' },
  ]);
});

test('an address with no real host, or not a web address, stays as words', () => {
  // A feed that truncates an address leaves a host with no domain: following it goes nowhere.
  assert.deepEqual(linkifyParagraph('See https://example for the file.'), [
    { text: 'See https://example for the file.' },
  ]);
  // A script address is never a destination; the words stay exactly as written.
  const unsafe = linkifyParagraph('[click](javascript:alert(1))');
  assert.equal(unsafe.map(token => token.text).join(''), '[click](javascript:alert(1))');
  assert.ok(unsafe.every(token => !token.href));
});

test('a table with a header row and an escaped pipe is read back cell by cell', () => {
  assert.deepEqual(parseTableBlock('| Name | Note |\n| --- | --- |\n| a | b \\| c |'), {
    header: ['Name', 'Note'],
    rows: [['a', 'b | c']],
  });
  assert.deepEqual(parseTableBlock('| one | two |\n| three | four |'), {
    header: null,
    rows: [['one', 'two'], ['three', 'four']],
  });
});

test('a single line with a pipe is prose, not a table', () => {
  assert.equal(parseTableBlock('one | two'), null);
});

test('a picture marker is read only when its address is a web address', () => {
  assert.deepEqual(parseImageBlock('![A city at dusk](https://example.com/city.jpg)'), {
    alt: 'A city at dusk',
    url: 'https://example.com/city.jpg',
  });
  assert.equal(parseImageBlock('![A city](javascript:alert(1))'), null);
  assert.equal(parseImageBlock('ordinary prose'), null);
});

test('only http and https addresses are followable', () => {
  assert.equal(webUrlHref('https://example.com/a'), 'https://example.com/a');
  assert.equal(webUrlHref('javascript:alert(1)'), undefined);
  assert.equal(webUrlHref(''), undefined);
});
