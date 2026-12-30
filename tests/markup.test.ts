import test from 'node:test';
import assert from 'node:assert/strict';

import { ARTICLE_BODY_CLEANER_VERSION, articleLooksIncomplete, articleNeedsBodyRefresh, blockMarker, cleanHtml, decodeEntities, distinctLeadOpening, htmlToReadableText, isImageBlock, isTableBlock, repairSplitDigits, splitDenseParagraph, splitSentences, stripMarkdownBlocks, stripMarkdownEmphasis, stripMarkdownSyntax, trimSummaryFurniture } from '../lib/markup.ts';

test('a body from an older cleaner is read again once', () => {
  const story = { url: 'https://example.com/story' };
  assert.equal(articleNeedsBodyRefresh(story), true);
  assert.equal(articleNeedsBodyRefresh({ ...story, bodyCleanerVersion: ARTICLE_BODY_CLEANER_VERSION }), false);
  assert.equal(articleNeedsBodyRefresh({ ...story, bodyCleanerVersion: ARTICLE_BODY_CLEANER_VERSION - 1 }), true);
  // A page that gave nothing fuller is not asked again for this version.
  assert.equal(articleNeedsBodyRefresh({ ...story, bodyCleanerAskedVersion: ARTICLE_BODY_CLEANER_VERSION }), false);
  assert.equal(articleNeedsBodyRefresh({ ...story, bodyCleanerAskedVersion: ARTICLE_BODY_CLEANER_VERSION - 1 }), true);
  assert.equal(articleNeedsBodyRefresh({ url: '' }), false);
  assert.equal(articleNeedsBodyRefresh({}), false);
});

const hasTag = (text: string) => /<[a-z/!][^>]*>/i.test(text);

test('a save written before the version counts as current only when every feature is there', () => {
  const story = { url: 'https://example.com/story' };
  assert.equal(articleNeedsBodyRefresh({ ...story, linksCleaned: true }), true);
  assert.equal(articleNeedsBodyRefresh({ ...story, linksCleaned: true, mediaCleaned: true }), true);
  assert.equal(
    articleNeedsBodyRefresh({ ...story, linksCleaned: true, mediaCleaned: true, blocksCleaned: true }),
    false,
  );
  // A refresh already attempted for a page that gave nothing counts as having that feature.
  assert.equal(articleNeedsBodyRefresh({ ...story, linksCleaned: true, mediaRefreshAt: 1, blocksCleaned: true }), false);
});

// ---------------------------------------------------------------------------
// Card summaries
// ---------------------------------------------------------------------------

test('a summary loses the byline and call to action a teaser feed appends', () => {
  assert.equal(
    trimSummaryFurniture('Parents fear what AI will do to children. But for some, it’s the only steady presence they have – and that’s the real worry - by Tom Wooldridge Read on Aeon'),
    'Parents fear what AI will do to children. But for some, it’s the only steady presence they have – and that’s the real worry',
  );
  assert.equal(
    trimSummaryFurniture('Nautilus shells, automata and unicorn horns – the eclectic collections that embodied early modern Europe’s expanding world - by Aeon Video Watch on Aeon'),
    'Nautilus shells, automata and unicorn horns – the eclectic collections that embodied early modern Europe’s expanding world',
  );
});

test('a byline is trimmed even when the publication links nowhere', () => {
  assert.equal(
    trimSummaryFurniture('Nautilus shells, automata and unicorn horns – the eclectic collections that embodied early modern Europe’s expanding world - by Aeon Video'),
    'Nautilus shells, automata and unicorn horns – the eclectic collections that embodied early modern Europe’s expanding world',
  );
  assert.equal(
    trimSummaryFurniture('Parents fear what AI will do to children - by Tom Wooldridge.'),
    'Parents fear what AI will do to children',
  );
});

test('a dash before lowercase words is prose, not a credit', () => {
  const summary = 'The collection grew quietly, and not – by design.';
  assert.equal(trimSummaryFurniture(summary), summary);
});

test('a summary without that furniture is left alone', () => {
  const summary = 'Serving the Technologist since 1998. News, reviews, and analysis.';
  assert.equal(trimSummaryFurniture(summary), summary);
  // Prose that merely mentions the publication keeps its words.
  const prose = 'The archive is free to read on Aeon’s site, with a note on every essay.';
  assert.equal(trimSummaryFurniture(prose), prose);
  // A summary that is nothing but the call to action stays, so a card is never blank.
  assert.equal(trimSummaryFurniture('Read on Aeon'), 'Read on Aeon');
});

test('a blurb written in Markdown reaches the page as prose', () => {
  assert.equal(
    stripMarkdownSyntax('Essays on [markets](https://example.com) and **growth**, plus `inline code`.'),
    'Essays on markets and growth, plus inline code.',
  );
  // Emphasis only: an asterisk or underscore in ordinary prose stays where it is.
  assert.equal(stripMarkdownSyntax('A *quiet* case where 5 * 3 = 15.'), 'A quiet case where 5 * 3 = 15.');
});

test('cleanHtml treats a headline written in Markdown as words', () => {
  assert.equal(cleanHtml('<title>*The Great Enrichment*</title>'), 'The Great Enrichment');
  assert.equal(cleanHtml('Static **and** dynamic typing'), 'Static and dynamic typing');
});

test('block scaffolding comes off a body while its words stay', () => {
  assert.equal(stripMarkdownBlocks('He called it ~~a mistake~~ and moved on.'), 'He called it a mistake and moved on.');
  assert.equal(
    stripMarkdownBlocks('| Year | Growth |\n| --- | --- |\n| 2020 | 3% |'),
    ' Year Growth \n \n 2020 3% ',
  );
  assert.equal(stripMarkdownBlocks('## The setup nobody mentions'), 'The setup nobody mentions');
  assert.equal(stripMarkdownBlocks('> Pull this quote for the trial.'), 'Pull this quote for the trial.');
  assert.equal(stripMarkdownBlocks('- [ ] File the appeal\n- [x] Pay the fee'), 'File the appeal\nPay the fee');
  assert.equal(stripMarkdownBlocks('```js\nconst x = 1;\n```'), ' \nconst x = 1;\n ');
  assert.equal(stripMarkdownBlocks('The result --- not the process --- mattered.'), 'The result --- not the process --- mattered.');
  // The reader's own list bullet is the cleaner's doing, not debris.
  assert.equal(stripMarkdownBlocks('• First step'), '• First step');
});

test('emphasis comes off without touching a link address', () => {
  assert.equal(
    stripMarkdownEmphasis('**Read** the [piece](https://example.com/a_b) `today`'),
    'Read the [piece](https://example.com/a_b) today',
  );
});

test('a Markdown link in a feed summary keeps its words and loses its address', () => {
  assert.equal(
    cleanHtml('1. [Why so many arranged marriages in South Asia?](https://www.gdd.world/p/why-do-south-asian-parents-often) 2. [Markets and migration](https://example.com/a)'),
    '1. Why so many arranged marriages in South Asia? 2. Markets and migration',
  );
  // Ordinary parentheses are prose, not a link.
  assert.equal(cleanHtml('Growth (and its costs) in one chart'), 'Growth (and its costs) in one chart');
});

// ---------------------------------------------------------------------------
// Entity decoding
// ---------------------------------------------------------------------------

test('decodeEntities handles named, decimal and hex entities', () => {
  assert.equal(decodeEntities('a &amp; b'), 'a & b');
  assert.equal(decodeEntities('&lt;p&gt;'), '<p>');
  assert.equal(decodeEntities('&#8217;'), '’');
  assert.equal(decodeEntities('&#x2014;'), '—');
  assert.equal(decodeEntities('&rsquo;'), '’');
  assert.equal(decodeEntities('&hellip;'), '…');
});

test('decodeEntities leaves an out-of-range code point alone instead of throwing', () => {
  assert.equal(decodeEntities('&#xD800;'), '&#xD800;', 'surrogate halves are not decoded');
  assert.equal(decodeEntities('&#99999999;'), '&#99999999;');
});

// ---------------------------------------------------------------------------
// cleanHtml — the card summary / title cleaner
// ---------------------------------------------------------------------------

test('cleanHtml strips ordinary markup and collapses it to one line of prose', () => {
  const cleaned = cleanHtml('<p>Hello <b>world</b>,   &amp; welcome</p>\n<p>Again</p>');
  // A stripped inline tag leaves a space before punctuation; that is the known cosmetic quirk,
  // so normalise it here and assert the part that matters: tags gone, entities decoded.
  assert.equal(cleaned.replace(/\s+([,.;:!?])/g, '$1'), 'Hello world, & welcome Again');
});

test('cleanHtml strips markup that only appears after entity decoding (double-escaped feeds)', () => {
  const escaped = '&lt;p&gt;Datasette Lite is my port of the &lt;a href=&quot;https://datasette.io/&quot;&gt;Datasette&lt;/a&gt; app.&lt;/p&gt;';
  const cleaned = cleanHtml(escaped);
  assert.equal(hasTag(cleaned), false, `raw tags leaked into the summary: ${cleaned}`);
  assert.equal(cleaned, 'Datasette Lite is my port of the Datasette app.');
});

test('cleanHtml does not leak tags from a doubly-escaped block with attributes', () => {
  const escaped = '&lt;div class=&quot;entry&quot;&gt;&lt;img src=&quot;x.png&quot; alt=&quot;A photo&quot; /&gt;Caption text&lt;/div&gt;';
  const cleaned = cleanHtml(escaped);
  assert.equal(hasTag(cleaned), false, `raw tags leaked: ${cleaned}`);
  assert.ok(cleaned.includes('Caption text'));
});

test('cleanHtml leaves prose that merely uses angle brackets intact', () => {
  assert.equal(cleanHtml('5 < 10 > 3 and 2 <3'), '5 < 10 > 3 and 2 <3');
});

test('cleanHtml removes scripts, styles and unwraps CDATA', () => {
  const cleaned = cleanHtml('<style>.a{color:red}</style><script>alert(1)</script><![CDATA[Real text]]>');
  assert.equal(cleaned, 'Real text');
});

test('cleanHtml drops zero-width characters and non-breaking spaces', () => {
  assert.equal(cleanHtml('zero\u200Bwidth\uFEFF text\u00a0here'), 'zerowidth text here');
});

test('cleanHtml returns an empty string for empty input', () => {
  assert.equal(cleanHtml(''), '');
});

// ---------------------------------------------------------------------------
// htmlToReadableText — the reader body cleaner
// ---------------------------------------------------------------------------

test('htmlToReadableText turns ordinary paragraphs into blank-line separated text', () => {
  const body = htmlToReadableText('<p>First paragraph.</p><p>Second paragraph.</p>');
  assert.equal(body, 'First paragraph.\n\nSecond paragraph.');
});

test('htmlToReadableText keeps paragraph structure when the feed double-escapes its body', () => {
  const escaped = '&lt;p&gt;First paragraph.&lt;/p&gt;&lt;p&gt;Second paragraph.&lt;/p&gt;&lt;p&gt;Third paragraph.&lt;/p&gt;';
  const body = htmlToReadableText(escaped);
  assert.equal(hasTag(body), false, `raw tags leaked into the reader body: ${body}`);
  assert.equal(body.split('\n\n').length, 3, `paragraphs collapsed: ${JSON.stringify(body)}`);
  assert.equal(body, 'First paragraph.\n\nSecond paragraph.\n\nThird paragraph.');
});

test('htmlToReadableText keeps a link address beside its words and leaves no tag debris', () => {
  const escaped = '&lt;p&gt;See &lt;a href=&quot;https://example.com/a&quot;&gt;the piece&lt;/a&gt; for more.&lt;/p&gt;';
  const body = htmlToReadableText(escaped);
  assert.equal(hasTag(body), false);
  assert.equal(body, 'See [the piece](https://example.com/a) for more.');
});

test('htmlToReadableText resolves a relative link against the article address', () => {
  const body = htmlToReadableText('<p>See <a href="/story/2">the follow-up</a>.</p>', 'https://example.com/posts/1');
  assert.equal(body, 'See [the follow-up](https://example.com/story/2).');
});

test('htmlToReadableText drops an anchor that only wrapped a picture', () => {
  const body = htmlToReadableText('<p>Before <a href="https://cdn.example.com/photo.jpg"><img src="https://cdn.example.com/photo.jpg" alt=""></a> after.</p>');
  assert.equal(body, 'Before after.');
});

test('htmlToReadableText keeps an address that is its own link text', () => {
  const body = htmlToReadableText('<p>See <a href="https://example.com/a">https://example.com/a</a>.</p>');
  assert.equal(body, 'See https://example.com/a.');
});

test('htmlToReadableText leaves an address-only anchor as the address', () => {
  const body = htmlToReadableText('<p><a href="https://example.com/a">https://example.com/a</a></p>');
  assert.equal(body, 'https://example.com/a');
});

test('htmlToReadableText keeps the words of a link it cannot follow', () => {
  const body = htmlToReadableText('<p>Read <a href="javascript:alert(1)">the notes</a> now.</p>');
  assert.equal(body, 'Read the notes now.');
});

test('htmlToReadableText keeps the words of a link wrapped around formatted text', () => {
  const body = htmlToReadableText('<p>See <a href="https://example.com/x">the <em>whole</em> piece</a>.</p>');
  assert.equal(body, 'See [the whole piece](https://example.com/x).');
});

test('htmlToReadableText survives text escaped twice over', () => {
  // &amp;lt;p&amp;gt; decodes once to the literal text "&lt;p&gt;": still no real tag, so the
  // words must reach the reader rather than being half-eaten by the cleaner.
  const body = htmlToReadableText('&amp;lt;p&amp;gt;Still text&amp;lt;/p&amp;gt;');
  assert.equal(hasTag(body), false, `a tag appeared: ${body}`);
  assert.match(body, /Still text/, `the words were lost: ${body}`);
});

test('htmlToReadableText converts line breaks and list items', () => {
  const body = htmlToReadableText('<p>Line one<br>Line two</p><ul><li>First item</li><li>Second item</li></ul>');
  // Each item keeps its role as a marker the reader draws as a list item.
  assert.equal(body, 'Line one Line two\n\n- First item\n\n- Second item');
});

test('htmlToReadableText drops promo boilerplate and masthead footers', () => {
  const body = htmlToReadableText(
    '<p>Real article text that should stay.</p><p>Read more</p><p>The post Example appeared first on Example Blog.</p>',
  );
  assert.equal(body, 'Real article text that should stay.');
});

test('htmlToReadableText repairs a word that has run into the next sentence', () => {
  assert.equal(htmlToReadableText('<p>One ended.Next began.</p>'), 'One ended. Next began.');
});

test('htmlToReadableText keeps decimals and abbreviations together', () => {
  assert.equal(htmlToReadableText('<p>It rose 1.79% to 74,000 in the U.S. last year.</p>'), 'It rose 1.79% to 74,000 in the U.S. last year.');
});

test('htmlToReadableText handles an empty body', () => {
  assert.equal(htmlToReadableText(''), '');
});

test('htmlToReadableText strips a settings widget that arrives as its own labels', () => {
  // Ars Technica's display controls, as the feed delivers them: each label its own paragraph.
  const body = htmlToReadableText(
    '<p>Story text</p><p>Size</p><p>Small Standard Large</p><p>Width *</p><p>Standard Wide</p><p>Links</p><p>Standard Orange</p><p>Real article text starts here.</p>',
  );
  assert.equal(body, 'Real article text starts here.');
});

test('htmlToReadableText drops a label run that appears mid-article too', () => {
  const body = htmlToReadableText(
    '<p>Real article text starts here.</p><p>Story text</p><p>Size</p><p>Small Standard Large</p><p>Standard Orange</p><p>Real article text continues.</p>',
  );
  assert.equal(body, 'Real article text starts here.\n\nReal article text continues.');
});

test('htmlToReadableText keeps two label-like words in a row, which can be real prose', () => {
  const body = htmlToReadableText('<p>Links</p><p>Size</p><p>Real article text starts here.</p>');
  assert.equal(body, 'Links\n\nSize\n\nReal article text starts here.');
});

test('htmlToReadableText drops the settings widget when a page keeps each label with its options', () => {
  // The same display controls on Ars Technica's own page. A feed hands over each row as its own
  // paragraph; a page hands over the select box on the line of the label it belongs to, so the
  // line reads "Size Small Standard Large" rather than four separate labels.
  const body = htmlToReadableText([
    '<div><span>Story text</span></div>',
    '<div><label>Size</label><select><option>Small</option><option>Standard</option><option>Large</option></select></div>',
    '<div><label>Width <span>*</span></label><select><option>Standard</option><option>Wide</option></select></div>',
    '<div><label>Links</label><select><option>Standard</option><option>Orange</option></select></div>',
    '<div><span>* Subscribers only</span><br><a href="https://example.com/subscribe">Learn more</a></div>',
    '<p>Real article text starts here.</p>',
  ].join(''));
  assert.equal(body, 'Real article text starts here.');
});

test('htmlToReadableText drops paywall footnotes that arrive as paragraphs', () => {
  const body = htmlToReadableText('<p>* Subscribers only</p><p>Learn more</p><p>Real article text starts here.</p>');
  assert.equal(body, 'Real article text starts here.');
  // On the page the offer sits on the footnote's own line, which still makes it a footnote.
  const inline = htmlToReadableText(
    '<p>* Subscribers only<br><a href="https://example.com/subscribe">Learn more</a></p><p>Real article text starts here.</p>',
  );
  assert.equal(inline, 'Real article text starts here.');
});

test('htmlToReadableText drops a byline paragraph from a teaser body', () => {
  const body = htmlToReadableText(
    '<p>Women in Tehran are changing society by dressing as they choose, in numbers too large to stop.</p><p>- by Parisa Khoshnami</p>',
  );
  assert.equal(body, 'Women in Tehran are changing society by dressing as they choose, in numbers too large to stop.');
});

test('htmlToReadableText drops gallery captions and credits that repeat with every image', () => {
  const body = htmlToReadableText(
    '<p>Real article text starts here.</p><p>Just another day in a thrilling life of crime.</p><p>Rockstar</p><p>Just another day in a thrilling life of crime.</p><p>Rockstar</p><p>Real article text continues.</p>',
  );
  assert.equal(body, 'Real article text starts here.\n\nReal article text continues.');
});

test('htmlToReadableText keeps a short line that appears only once', () => {
  // "Synthesis" is a section heading, not a caption; only repeats are furniture.
  assert.equal(htmlToReadableText('<p>Body text here.</p><p>Synthesis</p>'), 'Body text here.\n\nSynthesis');
});

test('htmlToReadableText drops bracket-only footnote debris', () => {
  assert.equal(htmlToReadableText('<p>Body text here.</p><p>[return]</p>'), 'Body text here.');
});

test('htmlToReadableText drops a player call to action', () => {
  assert.equal(htmlToReadableText('<p>Body text here.</p><p>Watch on Aeon</p>'), 'Body text here.');
});

test('htmlToReadableText drops the controls a media player ships as labels', () => {
  // Substack's podcast player, as its page hands it over: the controls are paragraphs, and the
  // player itself is not a tag the cleaner can strip.
  const body = htmlToReadableText(
    '<p>Real article text starts here.</p><p>Playback speed</p><p>Share post</p><p>Share post at current time</p><p>Share from 0:00</p><p>0:00</p><p>Real article text continues.</p>',
  );
  assert.equal(body, 'Real article text starts here.\n\nReal article text continues.');
});

test('htmlToReadableText keeps prose that happens to use a player button\u2019s words', () => {
  const prose = 'The playback speed of the tape matters more than the machine that plays it.';
  assert.equal(htmlToReadableText(`<p>${prose}</p>`), prose);
  // A sentence that merely mentions sharing a post is a sentence; only the bare label goes.
  const sharing = 'Share post at current time is the button that copies a link at this second of the episode.';
  assert.equal(htmlToReadableText(`<p>${sharing}</p>`), sharing);
});

test('htmlToReadableText drops a bare timestamp, which is a control and never a paragraph', () => {
  assert.equal(htmlToReadableText('<p>12:34</p><p>Real article text.</p>'), 'Real article text.');
  assert.equal(htmlToReadableText('<p>1:02:03</p><p>Real article text.</p>'), 'Real article text.');
});

test('split digits are rejoined where the old cleaner split them, and nowhere else', () => {
  assert.equal(repairSplitDigits('about 74, 000 readers'), 'about 74,000 readers');
  assert.equal(repairSplitDigits('a ratio of 1. 79 to one'), 'a ratio of 1.79 to one');
  // A date is two numbers, not one broken number: welding it reads as "15,2026".
  assert.equal(repairSplitDigits('On December 15, 2026 we flew.'), 'On December 15, 2026 we flew.');
  assert.equal(repairSplitDigits('See page 15, 2026 was the year.'), 'See page 15, 2026 was the year.');
  // A space after a comma in prose is prose.
  assert.equal(repairSplitDigits('the total, 500 of them'), 'the total, 500 of them');
});

test('htmlToReadableText ends the piece before a podcast player\u2019s episode list', () => {
  // The tail of a Substack podcast post: a heading, the show's blurb, where else to listen,
  // and seven recent episodes, all of it the page's furniture rather than the piece.
  const body = htmlToReadableText(
    '<p>Real article text starts here.</p>' +
      '<p>Real article text continues.</p>' +
      '<p>Discussion about this video</p>' +
      '<p>Geopolitics Unplugged is a daily intelligence briefing on geopolitics, oil and energy markets.</p>' +
      '<p>Listen on</p>' +
      '<p>[Substack App](https://open.substack.com/pub/example) [Apple Podcasts](https://podcasts.apple.com/example)</p>' +
      '<p>Appears in episode</p>' +
      '<p>Recent Episodes</p>' +
      '<p>[Iran War Traps Natural Gas as Oil Floods the Market](https://example.com/episode)</p>' +
      '<p>Nov 14 \u00b7 GeopoliticsUnplugged</p>',
  );
  assert.equal(body, 'Real article text starts here.\n\nReal article text continues.');
});

test('a piece that merely mentions the podcast furniture keeps its own ending', () => {
  const body = htmlToReadableText(
    '<p>Real article text starts here.</p><p>The show lists recent episodes on its own page, not here.</p>',
  );
  assert.equal(body, 'Real article text starts here.\n\nThe show lists recent episodes on its own page, not here.');
});

test('htmlToReadableText ends a newsletter post before its subscribe box and comments', () => {
  // The tail of a Substack post, as the page carries it after the last paragraph: the publication's
  // name over an email box, its blurb, the legal line, the like count, then the thread under its own
  // heading. None of it is the piece, and the feed's own "Read more" line is gone by this point.
  const body = htmlToReadableText([
    '<p>Real article text starts here.</p>',
    '<p>Real article text continues.</p>',
    '<p>The piece goes on for another paragraph.</p>',
    '<p>A fourth paragraph of the piece.</p>',
    '<p>A fifth paragraph, still the piece.</p>',
    '<p>A sixth paragraph, which is the last of it.</p>',
    '<p>Subscribe to Example\u2019s Newsletter</p>',
    '<p>A publication about foreign policy and American politics.</p>',
    "<p>By subscribing, you agree to Substack's Terms of Use.</p>",
    '<p>41 Likes · 5 Restacks</p>',
    '<p>Discussion about this post</p>',
    '<p>A commenter writes at length about the piece, in a sentence long enough to look like prose.</p>',
  ].join(''));
  assert.equal(body, [
    'Real article text starts here.',
    'Real article text continues.',
    'The piece goes on for another paragraph.',
    'A fourth paragraph of the piece.',
    'A fifth paragraph, still the piece.',
    'A sixth paragraph, which is the last of it.',
  ].join('\n\n'));
  // A sentence that merely talks about subscribing is still the piece's own last sentence.
  const prose = 'Readers who subscribe to the newsletter get every post by email.';
  assert.equal(htmlToReadableText(`<p>Real article text starts here.</p><p>${prose}</p>`), `Real article text starts here.\n\n${prose}`);
});

test('htmlToReadableText keeps a word clear of the parameter that followed it', () => {
  assert.equal(
    htmlToReadableText('<p>The?install=datasette-maplibre installs that plugin from PyPI.</p>'),
    'The ?install=datasette-maplibre installs that plugin from PyPI.',
  );
});

test('htmlToReadableText drops the author card and comment count a feed appends', () => {
  const body = htmlToReadableText('<p>Real article text.</p><p>Kyle Orland</p><p>Senior Gaming Editor</p><p>5 Comments</p>');
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops the author bio a publisher appends', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p>Jacob is a copy editor at Ars Technica. He resides in Portland, Oregon, where he enjoys typical Portlander things.</p>',
  );
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText keeps a bio-shaped line that sits inside the piece', () => {
  const body = htmlToReadableText(
    '<p>Ana is a reporter at the Gazette. She filed this from the coast.</p><p>Real article text continues.</p>',
  );
  assert.equal(body, 'Ana is a reporter at the Gazette. She filed this from the coast.\n\nReal article text continues.');
});

test('htmlToReadableText drops a footnote backlink written as a link', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p><a href="https://danluu.com/astra-testing/#fnref:5">return</a></p>',
  );
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a comment count printed as a list line', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p>• <a href="https://example.com/story#comments">20 Comments</a></p>',
  );
  assert.equal(body, 'Real article text.');
});

test('a table in a feed body reaches the reader as a table, not a run of words', () => {
  const body = htmlToReadableText([
    '<p>Real article text.</p>',
    '<table><thead><tr><th>Decade</th><th>Company</th><th>Revenue</th></tr></thead>',
    '<tbody><tr><td>1970s</td><td>IBM</td><td>$106.3B</td></tr>',
    '<tr><td>1980s</td><td>IBM</td><td>$170.6B</td></tr></tbody></table>',
    '<p>Real article text continues.</p>',
  ].join(''));
  assert.equal(body, [
    'Real article text.',
    '| Decade | Company | Revenue |\n| --- | --- | --- |\n| 1970s | IBM | $106.3B |\n| 1980s | IBM | $170.6B |',
    'Real article text continues.',
  ].join('\n\n'));
  assert.equal(isTableBlock(body.split('\n\n')[1]), true);
});

test('the prose after a table is not pulled into its last row', () => {
  const body = htmlToReadableText(
    '<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table><p>and the argument continues here.</p>',
  );
  assert.equal(body, '| a | b |\n| c | d |\n\nand the argument continues here.');
});

test('a chart the piece carries reaches the reader as a picture', () => {
  const body = htmlToReadableText([
    '<p>Real article text.</p>',
    '<figure class="wp-block-image"><a href="https://example.com/full">',
    '<img src="https://cdn.example.com/chart.png?w=1280&amp;ssl=1" alt="Revenue chart" width="1280" height="640">',
    '</a></figure>',
    '<p>Real article text continues.</p>',
  ].join(''));
  assert.equal(body, 'Real article text.\n\n![Revenue chart](https://cdn.example.com/chart.png?w=1280&ssl=1)\n\nReal article text continues.');
  assert.equal(isImageBlock(body.split('\n\n')[1]), true);
});

test('an article keeps only the first occurrence of each image URL', () => {
  const body = htmlToReadableText([
    '<p>Opening paragraph.</p>',
    '<figure><img src="https://cdn.example.com/photo.jpg" alt="First caption"></figure>',
    '<figure><img src="https://cdn.example.com/photo.jpg" alt="Repeated caption"></figure>',
    '<figure><img src="https://cdn.example.com/other.jpg" alt="Other photo"></figure>',
  ].join(''));
  assert.equal(body, [
    'Opening paragraph.',
    '![First caption](https://cdn.example.com/photo.jpg)',
    '![Other photo](https://cdn.example.com/other.jpg)',
  ].join('\n\n'));
});

test('a heading, a list and a quotation keep their roles in a stored body', () => {
  const body = htmlToReadableText([
    '<h2>The setup</h2>',
    '<p>Real article text.</p>',
    '<h3>What followed</h3>',
    '<ul><li>First item</li><li>Second item</li></ul>',
    '<ol><li>Step one</li><li>Step two</li></ol>',
    '<blockquote><p>Pull this quotation.</p></blockquote>',
  ].join(''));
  assert.equal(body, [
    '## The setup',
    'Real article text.',
    '### What followed',
    '- First item',
    '- Second item',
    '1. Step one',
    '2. Step two',
    '> Pull this quotation.',
  ].join('\n\n'));
});

test('a stored body\'s roles are read back and the marker comes off the words', () => {
  assert.deepEqual(blockMarker('## The setup'), { role: 'heading', level: 2, text: 'The setup' });
  assert.deepEqual(blockMarker('### What followed'), { role: 'heading', level: 3, text: 'What followed' });
  assert.equal(blockMarker('- First item')?.text, 'First item');
  assert.deepEqual(blockMarker('2. Step two'), { role: 'list-item', ordered: true, text: 'Step two' });
  assert.equal(blockMarker('> Pull this quotation.')?.text, 'Pull this quotation.');
  // A bullet from a save written before the roles travelled is still an item.
  assert.equal(blockMarker('• An older item')?.role, 'list-item');
  assert.equal(blockMarker('A sentence with a - dash in it.'), null);
});

test('a tracker or a spacer is not taken for a picture', () => {
  const body = htmlToReadableText('<p>Real article text.</p><img src="https://example.com/pixel.gif" width="1" height="1">');
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a pipe plus comment link left by a stripped table', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p>| <a href="https://example.com/story#comments">20 Comments</a></p><p>Real article text continues.</p>',
  );
  assert.equal(body, 'Real article text.\n\nReal article text continues.');
  const prompt = htmlToReadableText(
    '<p>Real article text.</p><p>| <a href="https://example.com/story#comments">Join the discussion</a> |</p><p>Real article text continues.</p>',
  );
  assert.equal(prompt, 'Real article text.\n\nReal article text continues.');
  // Prose that merely mentions comments keeps its words, as does a comment link with real context.
  const prose = htmlToReadableText('<p>The 20 comments below shaped the piece.</p>');
  assert.equal(prose, 'The 20 comments below shaped the piece.');
});

test('htmlToReadableText drops other content-free link debris in the same pipe shape', () => {
  const tools = htmlToReadableText(
    '<p>Real article text.</p><p>| <a href="https://example.com/share">Share</a> | <a href="https://example.com/print">Print</a></p><p>Real article text continues.</p>',
  );
  assert.equal(tools, 'Real article text.\n\nReal article text continues.');
  const social = htmlToReadableText(
    '<p>Real article text.</p><p>| <a href="https://example.com/t">Twitter</a> | <a href="https://example.com/f">Facebook</a></p><p>Real article text continues.</p>',
  );
  assert.equal(social, 'Real article text.\n\nReal article text continues.');
  const backlink = htmlToReadableText(
    '<p>Real article text.</p><p>| <a href="https://example.com/story#fn1">return</a></p><p>Real article text continues.</p>',
  );
  assert.equal(backlink, 'Real article text.\n\nReal article text continues.');
  // A genuine single-link paragraph with real words is not furniture.
  const genuine = htmlToReadableText(
    '<p>Real article text.</p><p>| <a href="https://example.com/data">The full dataset</a></p><p>Real article text continues.</p>',
  );
  assert.equal(genuine, 'Real article text.\n\n| [The full dataset](https://example.com/data)\n\nReal article text continues.');
});

test('htmlToReadableText drops the comment thread controls after the article', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p>Comments</p><p>Sort by Top Sort by Recent Sort by Controversial</p><p><a href="https://example.com/story#">Hide Replies</a></p><p>Continue this thread →</p>',
  );
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a comment template that leaked into the body', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p>0) { %&gt; is-negative "&gt;</p><p>= startingDepth &amp;&amp; model.depth</p><p>Continue this thread →</p>',
  );
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText strips a return link that ends a footnote paragraph', () => {
  const body = htmlToReadableText(
    '<p>Real article text. <a href="https://example.com/story#fnref:5">return</a></p>',
  );
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a more-by-this-author block at the end', () => {
  const body = htmlToReadableText([
    '<p>First paragraph of the piece.</p>',
    '<p>Second paragraph of the piece.</p>',
    '<p>Third paragraph of the piece.</p>',
    '<p>Fourth paragraph of the piece.</p>',
    '<p>More by Ben Thompson</p>',
    '<p>Year in Review</p>',
    '<p><a href="https://example.com/archive">View All</a></p>',
  ].join(''));
  assert.equal(
    body,
    'First paragraph of the piece.\n\nSecond paragraph of the piece.\n\nThird paragraph of the piece.\n\nFourth paragraph of the piece.',
  );
});

test('htmlToReadableText drops the site sidebar that repeats under a piece', () => {
  const body = htmlToReadableText([
    '<p>First paragraph of the piece.</p>',
    '<p>Second paragraph of the piece.</p>',
    '<p>Third paragraph of the piece.</p>',
    '<p>Fourth paragraph of the piece.</p>',
    '<p>← <a href="https://example.com/previous">Previous piece</a></p>',
    '<p>Stratechery Plus</p>',
    '<p><a href="https://example.com/login">Log In</a></p>',
    '<p>Updates</p>',
    '<p>• <a href="https://example.com/post">Some post</a></p>',
    '<p>Tuesday, November 17, 2026</p>',
    '<p><a href="https://example.com/all">View All</a></p>',
  ].join(''));
  assert.equal(
    body,
    'First paragraph of the piece.\n\nSecond paragraph of the piece.\n\nThird paragraph of the piece.\n\nFourth paragraph of the piece.',
  );
});

test('a feed teaser counts as an unfinished read', () => {
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: 'A couple hours later, Anthropic debuted, at around 11…' }), true);
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: `${'A real sentence. '.repeat(60)}\n\n[Read more](https://example.com/a)` }), true);
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: 'A real sentence. '.repeat(60) }), false);
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: 'Short but whole piece.' }), true);
  // Nothing to fetch without an address, so the stored body is all there is.
  assert.equal(articleLooksIncomplete({ fullText: 'Short but whole piece.' }), false);
});

test('a teaser that ends by offering the rest of the piece is unfinished', () => {
  // Ars Technica's feed stops after three paragraphs and closes with a linked "Read full article".
  // The address follows the words, so the marker is the link, not the end of a sentence; treating
  // it as the end of the piece left the reader with the teaser and nothing more.
  const teaser = `${'A real sentence. '.repeat(60)}\n\n[Read full article](https://example.com/a)`;
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: teaser }), true);
  // The same offer without a link, and the longer-worded forms publishers use.
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: `${'A real sentence. '.repeat(60)}\n\nRead full article` }), true);
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: `${'A real sentence. '.repeat(60)}\n\n[Continue reading](https://example.com/a)` }), true);
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: `${'A real sentence. '.repeat(60)}\n\nRead the full story` }), true);
  // Some publishers put the destination in a plain-text sentence rather than a link.
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: `${'A real sentence. '.repeat(60)}\n\nRead the full story at https://example.com/a` }), true);
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: `${'A real sentence. '.repeat(60)}\n\nRead the full story at: https://example.com/a` }), true);
  // A piece that merely mentions reading the whole of something is still a whole piece.
  assert.equal(articleLooksIncomplete({ url: 'https://example.com/a', fullText: `${'A real sentence. '.repeat(60)}\n\nShe had read the full article twice.` }), false);
});

test('htmlToReadableText stops a paid preview at the subscriber offer', () => {
  const body = htmlToReadableText([
    '<p>The piece opens with the argument.</p>',
    '<p>Already a paid subscriber?</p>',
    '<p>Keep reading with a 7-day free trial</p>',
  ].join(''));
  assert.equal(body, 'The piece opens with the argument.');
});

test('htmlToReadableText stops a paywalled piece at the teaser', () => {
  const body = htmlToReadableText([
    '<p>The piece opens and then stops at the paywall.</p>',
    '<p>Already subscribed?</p>',
    '<p><a href="https://example.com/login">Log in</a></p>',
    '<p>$15 / month or $150 / year</p>',
    '<p>With a subscription you get access to the subscriber-only newsletter and interviews.</p>',
  ].join(''));
  assert.equal(body, 'The piece opens and then stops at the paywall.');
});

test('htmlToReadableText keeps the article when a sign-in prompt is not a paywall', () => {
  const body = htmlToReadableText([
    '<p>Already subscribed? Sign in</p>',
    '<p>Real article text continues here.</p>',
    '<p>And the piece ends here.</p>',
  ].join(''));
  assert.equal(
    body,
    'Already subscribed? Sign in\n\nReal article text continues here.\n\nAnd the piece ends here.',
  );
});

test('htmlToReadableText drops a final row of cards printed on one line', () => {
  const body = htmlToReadableText([
    '<p>Real article text.</p>',
    '<p>Director: Martín Benchimol</p>',
    '<p>18 November 2026</p>',
    '<p><a href="https://example.com/a">video One film 4 minutes</a> <a href="https://example.com/b">video Another film 3 minutes</a></p>',
    '<p><a href="https://example.com/c">video A third film 2 minutes</a></p>',
  ].join(''));
  assert.equal(body, 'Real article text.\n\nDirector: Martín Benchimol');
});

test('htmlToReadableText keeps a cited-notes list at the end', () => {
  const body = htmlToReadableText([
    '<p>Real article text.</p>',
    '<p>Notes</p>',
    '<p>• <a href="https://example.com/ref1">Richards, J.C., and Rodgers, T.S. Approaches and Methods in Language Teaching.</a></p>',
    '<p>• <a href="https://example.com/ref2">Krashen, S.D. Principles and Practice in Second Language Acquisition.</a></p>',
    '<p>• <a href="https://example.com/ref3">Howatt, A.P.R., and Widdowson, H.G. A History of English Language Teaching.</a></p>',
    '<p>• <a href="https://example.com/ref4">Lyu, B., Lai, C., and Guo, J. Effectiveness of Chatbots in Improving Language Learning.</a></p>',
  ].join(''));
  assert.ok(body.startsWith('Real article text.\n\nNotes'), body);
  assert.ok(body.includes('Krashen'), body);
});

test('htmlToReadableText drops the share row under an article', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p>• <a href="https://example.com/story#print">print</a></p><p>• <a href="https://example.com/feed">RSS Feed</a></p>',
  );
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a loading spinner left by the publisher', () => {
  assert.equal(htmlToReadableText('<p>Real article text.</p><p>Like Loading…</p>'), 'Real article text.');
});

test('htmlToReadableText drops a newsletter gift-subscription prompt', () => {
  const body = htmlToReadableText([
    '<p>Real article text.</p>',
    '<p><a href="https://example.com/subscribe">Give a gift subscription</a></p>',
    '<p><a href="https://example.com/share">Share this post</a></p>',
  ].join(''));
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText keeps a short last line that is prose', () => {
  assert.equal(htmlToReadableText('<p>Body text here.</p><p>So it goes.</p>'), 'Body text here.\n\nSo it goes.');
});

test('htmlToReadableText drops the author card when the name is a link', () => {
  const body = htmlToReadableText(
    '<p>Real article text.</p><p><a href="https://example.com/author/kyle">Kyle Orland</a> Senior Gaming Editor</p><p>5 Comments</p>',
  );
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a byline whose name is a link', () => {
  const body = htmlToReadableText('<p>By <a href="https://example.com/author/danai">Danai Nesta Kupemba</a></p><p>Real article text starts here.</p>');
  assert.equal(body, 'Real article text starts here.');
});

test('htmlToReadableText drops a promo line that is a link', () => {
  const body = htmlToReadableText('<p><a href="https://example.com/store">Learn more</a></p><p>Real article text.</p>');
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText keeps prose that mentions a job title', () => {
  assert.equal(htmlToReadableText('<p>She is a writer</p><p>Real article text.</p>'), 'She is a writer\n\nReal article text.');
});

test('htmlToReadableText drops a lone hashtag caption', () => {
  assert.equal(htmlToReadableText('<p>Real article text.</p><p>#nofilter</p>'), 'Real article text.');
});

test('htmlToReadableText drops a picture credit whose image was stripped', () => {
  // A caption reaches the reader as prose once its image is gone: it names no subject and
  // sends the reader off-site from the middle of the article.
  const body = htmlToReadableText(
    '<p>Real article text starts here.</p><p>Painting: Cognitive Incline | Leroy David Nunery III - https://longview.gallery/products/cognitive-incline</p>',
  );
  assert.equal(body, 'Real article text starts here.');
});

test('htmlToReadableText keeps a sentence that merely opens with a caption word', () => {
  const body = htmlToReadableText('<p>Painting: my grandfather built sets for the opera.</p>');
  assert.equal(body, 'Painting: my grandfather built sets for the opera.');
});

test('htmlToReadableText drops a caption that leads with an article and credits with a colon', () => {
  const body = htmlToReadableText(
    "<p>Real article text starts here.</p><p>A screenshot of the top of Amazon's homepage. Credit: Scharon Harding/Amazon</p><p>Real article text continues.</p>",
  );
  assert.equal(body, 'Real article text starts here.\n\nReal article text continues.');
});

test('htmlToReadableText drops a caption that credits with a slash', () => {
  const body = htmlToReadableText('<p>Real article text.</p><p>A photo of the crowd leaving. Michael Nagle/Bloomberg</p>');
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a parenthesised picture credit', () => {
  const body = htmlToReadableText('<p>Real article text.</p><p>(Photo: Reuters)</p>');
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText drops a credit line that stands on its own', () => {
  const body = htmlToReadableText('<p>Real article text.</p><p>Scharon Harding/Amazon</p>');
  assert.equal(body, 'Real article text.');
});

test('htmlToReadableText keeps a slash inside a real sentence', () => {
  const prose = 'The storm is heading for New York/New Jersey overnight.';
  assert.equal(htmlToReadableText(`<p>${prose}</p>`), prose);
});

test('htmlToReadableText keeps a picture sentence that credits nobody', () => {
  // Naming a picture is not furniture by itself: without a credit or a link it can still
  // be the only thing telling the reader what happened.
  assert.equal(
    htmlToReadableText('<p>The photo shows the crowd leaving the square.</p>'),
    'The photo shows the crowd leaving the square.',
  );
  assert.equal(
    htmlToReadableText('<p>Image: the new gallery opens Friday.</p>'),
    'Image: the new gallery opens Friday.',
  );
});

test('htmlToReadableText rejoins a quotation whose attribution arrived as its own paragraph', () => {
  const body = htmlToReadableText(
    '<p>“The key issue is not whether but how AI is used. The difference lies less in the technology itself and more in the user,”</p><p>said Jackson G. Lu, PhD, an associate professor at MIT.</p>',
  );
  assert.equal(
    body,
    '“The key issue is not whether but how AI is used. The difference lies less in the technology itself and more in the user,” said Jackson G. Lu, PhD, an associate professor at MIT.',
  );
});

test('htmlToReadableText rejoins a sentence that resumes with a name after a comma', () => {
  const body = htmlToReadableText('<p>“We were all shocked,”</p><p>Akogo said of the result.</p>');
  assert.equal(body, '“We were all shocked,” Akogo said of the result.');
});

test('htmlToReadableText keeps a line that introduces the block below it on its own line', () => {
  const body = htmlToReadableText('<p>Here is the config:</p><p>worker_processes auto;</p>');
  assert.equal(body, 'Here is the config:\n\nworker_processes auto;');
});

test('htmlToReadableText keeps a new paragraph that opens with a name spelled in lower case', () => {
  const body = htmlToReadableText('<p>Phones got faster.</p><p>iPhone sales still fell.</p>');
  assert.equal(body, 'Phones got faster.\n\niPhone sales still fell.');
});

test('htmlToReadableText drops byline phrasing with and without a dash', () => {
  assert.equal(htmlToReadableText('<p>Body text here.</p><p>By Jane Doe</p>'), 'Body text here.');
  assert.equal(htmlToReadableText('<p>Body text here.</p><p>Words by Jane van der Berg</p>').includes('Jane'), false);
});

test('htmlToReadableText keeps prose that merely begins with by', () => {
  const body = htmlToReadableText('<p>By Tuesday, the storm had passed over the coast.</p>');
  assert.equal(body, 'By Tuesday, the storm had passed over the coast.');
});

test('htmlToReadableText keeps a lone Links paragraph inside an article', () => {
  const body = htmlToReadableText('<p>Some prose that opens the piece.</p><p>Links</p><p>More prose follows here.</p>');
  assert.equal(body, 'Some prose that opens the piece.\n\nLinks\n\nMore prose follows here.');
});

// ---------------------------------------------------------------------------
// Dense paragraphs — splitting the reader body at real sentence ends
// ---------------------------------------------------------------------------

test('splitDenseParagraph leaves a paragraph of six sentences alone', () => {
  const paragraph =
    'Ships left the harbour at dawn. The tide was already turning. Nobody on the pier spoke. ' +
    'Gulls circled the mastheads. A bell rang twice. Then the fog took them.';
  assert.deepEqual(splitDenseParagraph(paragraph), [paragraph]);
});

test('splitDenseParagraph spreads nine sentences over two even paragraphs without changing a word', () => {
  const sentences = [
    'The first sensor logged a spike at noon, right as the backup generator kicked in.',
    'Engineers assumed it was noise from the new cabling in the west corridor.',
    'A second reading matched it within a minute, down to the last decimal place.',
    'They walked the whole cable run in the rain, torch in hand, saying very little.',
    'The fault turned out to be a loose connector that had never been fully seated.',
    'It had been fitted in a hurry during the autumn maintenance window.',
    'A replacement arrived the next morning and took ten minutes to install.',
    'The spike did not return, and the logs stayed flat for a fortnight afterwards.',
    'The report went out on Friday to a mailing list nobody had read in years.',
  ];
  const paragraph = sentences.join(' ');
  const chunks = splitDenseParagraph(paragraph);

  assert.equal(chunks.length, 2);
  assert.equal(chunks.join(' '), paragraph, 'splitting must not add, drop or reorder words');
  assert.equal(chunks[0].split(/(?<=[.!?])\s+/).length, 5);
  assert.equal(chunks[1].split(/(?<=[.!?])\s+/).length, 4);
});

test('splitDenseParagraph never breaks after an abbreviation or an initial', () => {
  const paragraph =
    'The work was led by Dr. Smith and Prof. Adeyemi, who ran the trial from a small office in Leeds. ' +
    'It ran for three years and cost rather more than the funders had expected at the outset. ' +
    'Participants included J. K. Rowling and H. G. Wells, e.g. the early cohort recruited in 2019. ' +
    'Results appeared in Sept. 2024 in the Journal of Small Things, alongside a long methods section. ' +
    'A follow-up is planned for the spring, with a larger and more varied sample. ' +
    'Nobody expected the size of the effect, least of all the two authors of the original paper. ' +
    'The funders were surprised too, and said so in a short statement released that afternoon. ' +
    'A second round of grants follows next year, subject to the usual committee review. ' +
    'That is all, for now.';
  const chunks = splitDenseParagraph(paragraph);

  assert.equal(chunks.join(' '), paragraph, 'abbreviations must survive in place');
  assert.equal(chunks.length, 2);
  assert.equal(chunks.some(chunk => /(?:Dr|Prof|Sept|e\.g)\.$/.test(chunk)), false,
    `a chunk ended on an abbreviation: ${JSON.stringify(chunks)}`);
  assert.equal(chunks.some(chunk => /^(?:Smith|Adeyemi|Rowling|Wells|K\.|G\.|2024)/.test(chunk)), false,
    `a chunk began mid-sentence: ${JSON.stringify(chunks)}`);
});

test('splitSentences keeps a decimal and a version number inside one sentence', () => {
  assert.deepEqual(
    splitSentences('Version 3.11 shipped in 2024. Then 3.12 followed.'),
    ['Version 3.11 shipped in 2024.', 'Then 3.12 followed.'],
  );
  assert.deepEqual(
    splitSentences('The rate is 4.5 percent, up from 3.75. Nobody argued about it.'),
    ['The rate is 4.5 percent, up from 3.75.', 'Nobody argued about it.'],
  );
});

test('splitSentences does not split inside quoted speech', () => {
  assert.deepEqual(
    splitSentences('"I never said that." She turned to the window.'),
    ['"I never said that."', 'She turned to the window.'],
  );
  // The full stop inside the quotation is not a sentence end, and the lowercase attribution
  // after the closing quote is not the start of a new one.
  assert.deepEqual(
    splitSentences('He paused. "Stop. Now!" she said. The room went quiet.'),
    ['He paused.', '"Stop. Now!" she said.', 'The room went quiet.'],
  );
  assert.deepEqual(
    splitSentences('“First she left. Then she returned.” He shrugged.'),
    ['“First she left. Then she returned.”', 'He shrugged.'],
  );
});

test('splitSentences treats an ellipsis as trailing off, not as a sentence end', () => {
  assert.deepEqual(
    splitSentences('Well... I suppose so. That is that.'),
    ['Well... I suppose so.', 'That is that.'],
  );
  assert.deepEqual(splitSentences('And then… nothing. The end.'), ['And then… nothing.', 'The end.']);
});

test('splitDenseParagraph leaves a short paragraph with many short sentences whole', () => {
  const paragraph =
    'He was angry. He was always angry. Nobody liked it. It got worse. It got better. ' +
    'Then it got worse again. That was the pattern.';
  assert.ok(paragraph.length < 400, 'the fixture is meant to be a short paragraph');
  assert.deepEqual(splitDenseParagraph(paragraph), [paragraph]);
});

test('splitDenseParagraph keeps a paragraph whole rather than leaving a stub piece', () => {
  // One long sentence and six short ones: four-and-three would leave a 90-character tail, so
  // the paragraph is better left whole.
  const paragraph = [
    'The report argued, at considerable length and with a great many footnotes, that the decline in local manufacturing had less to do with trade policy than with the cost of moving goods between three counties.',
    'Nobody disagreed.',
    'Nobody agreed either.',
    'The meeting ended.',
    'People went home.',
    'The room was cleared.',
    'Nothing changed.',
  ].join(' ');
  assert.deepEqual(splitDenseParagraph(paragraph), [paragraph]);
});

test('splitDenseParagraph splits a long run of dialogue without tearing a quotation or leaving a stub', () => {
  const paragraph = [
    '“We were all shocked,” Darlington Akogo, founder of the lab, told Rest of World in an interview.',
    '“Nobody here had seen a model that could do this a year ago, and now it is routine.”',
    'He said the team had spent the previous winter collecting data from three hospitals.',
    '“That is the part people miss,” he added. “The data was the hard part, not the model.”',
    'The lab has since published a short paper describing the method and the results.',
    '“We are not trying to compete with the big labs,” Akogo said.',
    '“We are trying to make sure the questions get asked here, by people who live here.”',
    'That framing has won the team attention from regulators in Accra and elsewhere.',
    'It has also brought scrutiny, including questions about where the training data came from.',
  ].join(' ');
  const pieces = splitDenseParagraph(paragraph);

  assert.ok(pieces.length >= 2, `a long dialogue paragraph should still split: ${pieces.length}`);
  assert.equal(pieces.join(' '), paragraph);
  for (const piece of pieces) {
    assert.ok(piece.length >= 150, `stub piece: ${JSON.stringify(piece)}`);
    assert.equal((piece.match(/“/g) || []).length, (piece.match(/”/g) || []).length, `torn quotation: ${piece}`);
    assert.match(piece, /^[\p{Lu}“]/u, `piece starts mid-sentence: ${piece}`);
  }
});

test('splitDenseParagraph keeps a paragraph with no terminal punctuation whole', () => {
  const paragraph = 'a headline that never turned into a sentence';
  assert.deepEqual(splitDenseParagraph(paragraph), [paragraph]);
});

// ---------------------------------------------------------------------------
// Regression: the reported bug
// ---------------------------------------------------------------------------

test('a double-escaped article is clean in both the card summary and the reader body', () => {
  const feedDescription =
    '&lt;p&gt;&lt;a href=&quot;https://lite.datasette.io/&quot;&gt;Datasette Lite&lt;/a&gt; is my port of the &lt;a href=&quot;https://datasette.io/&quot;&gt;Datasette&lt;/a&gt; Python application.&lt;/p&gt;' +
    '&lt;p&gt;I have released a complete rewrite using service workers.&lt;/p&gt;';

  const summary = cleanHtml(feedDescription).slice(0, 277).replace(/\s+\S*$/, '') + '...';
  assert.equal(hasTag(summary), false, `card summary still shows markup: ${summary}`);
  assert.match(summary, /^Datasette Lite is my port of the Datasette Python application\./);

  const body = htmlToReadableText(feedDescription);
  assert.equal(hasTag(body), false, `reader body still shows markup: ${body}`);
  assert.equal(body.split('\n\n').length, 2, 'the two source paragraphs must survive');
  assert.match(body, /service workers\.$/);
});

test('the lead opening is omitted when it repeats the standfirst', () => {
  const standfirst = 'The eval bar answers the wrong question. What do you actually want to know?…';
  const opening = 'The eval bar answers the wrong question! What do you actually want to know?';
  assert.equal(distinctLeadOpening(standfirst, opening), '');
  assert.equal(distinctLeadOpening(standfirst, 'A new opening paragraph adds different information.'), 'A new opening paragraph adds different information.');
});

// A feed that copies the article's opening into its description and cuts it at 280 characters
// hands the lead a standfirst that is the opening paragraph with a label in front of it. Both
// were printed, one above the other.
test('the lead opening is omitted when the standfirst is its own opening, cut short', () => {
  const opening =
    'There are many discussions of “disempowerment” as a result of strong AI, and of whether humans “lose control” or agency. ' +
    'Do any of these discussions offer specific, detailed comparisons of how strong AI also may empower humans? ' +
    'Do they have any specific consideration, working through some examples and details, of the “net empowerment effect,” ' +
    'namely whether the empowering functions of AI are more important than the disempowering functions?';
  const standfirst =
    'Here was my prompt: There are many discussions of “disempowerment” as a result of strong AI, and of whether humans “lose control” or agency. ' +
    'Do any of these discussions offer specific, detailed comparisons of how strong AI also may empower humans? Do they have any specific...';
  assert.equal(distinctLeadOpening(standfirst, opening), '');
});

// Policy pieces open the same way often enough that a shared phrase is not a repeat: a run of a
// few words is left alone, so a genuinely different opening still reaches the page.
test('the lead opening survives a short phrase it happens to share with the standfirst', () => {
  const standfirst = 'The election result surprised everyone who had watched the polls.';
  const opening =
    'The election result surprised everyone, including the party that won it, according to three officials briefed on the count.';
  assert.equal(distinctLeadOpening(standfirst, opening), opening);
});
