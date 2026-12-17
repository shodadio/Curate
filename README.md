# Curator — Reading Editor & Intelligent RSS Digest

[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Google GenAI SDK](https://img.shields.io/badge/@google/genai-3.3-4285f4?logo=google&logoColor=white)](https://ai.google.dev/)
[![PWA Ready](https://img.shields.io/badge/PWA-Ready-5A0FC8?logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](LICENSE)

> **Curator** is a calm, finite reading editor that turns unmanageable RSS streams, Substacks, and web publications into an elegant, focused daily digest. Designed around editorial intentionality rather than algorithmic engagement loops, it selects high-signal articles on each refresh, balances your intellectual diet with serendipitous perspectives, and provides instant fallback safeguards for signal tuning.

---

## Table of Contents

- [Editorial Philosophy](#editorial-philosophy)
- [Key Features](#key-features)
  - [1. Daily Curated Digest](#1-daily-curated-digest)
  - [2. Deliberate Stretch ("Out of the Bubble" picks)](#2-deliberate-stretch-out-of-the-bubble-picks)
  - [3. Signal Tuning with Undo Safeguards](#3-signal-tuning-with-undo-safeguards)
  - [4. Google Search RSS Discovery & Feed Synthesis](#4-google-search-rss-discovery--feed-synthesis)
  - [5. Outbound SSRF Hardening & Network Security](#5-outbound-ssrf-hardening--network-security)
  - [6. Provider-Configurable Curation & Semantic Ranking](#6-provider-configurable-curation--semantic-ranking)
  - [7. OPML Import & Export](#7-opml-import--export)
  - [8. Distraction-Free Reader & Read Aloud](#8-distraction-free-reader--read-aloud)
  - [9. Mobile & iOS Safari Viewport Hardening](#9-mobile--ios-safari-viewport-hardening)
  - [10. Progressive Web App (PWA) Support](#10-progressive-web-app-pwa-support)
  - [11. Your Library: Search, Archive, Backup and Storage](#11-your-library-search-archive-backup-and-storage)
- [System Architecture](#system-architecture)
- [API Reference](#api-reference)
  - [`POST /api/curate`](#post-apicurate)
  - [`POST /api/calibrate`](#post-apicalibrate)
  - [`POST /api/feed-stream`](#post-apifeed-stream)
  - [`POST /api/source-descriptions`](#post-apisource-descriptions)
  - [`POST /api/article-text`](#post-apiarticle-text)
  - [`POST /api/article-texts`](#post-apiarticle-texts)
  - [`POST /api/article-authors`](#post-apiarticle-authors)
  - [`POST /api/check-feed`](#post-apicheck-feed)
  - [`POST /api/resolve-feed`](#post-apiresolve-feed)
  - [`POST /api/discover-sources`](#post-apidiscover-sources)
  - [`POST /api/parse-opml`](#post-apiparse-opml)
  - [`POST /api/parse-opml/read`](#post-apiparse-opmlread)
  - [`POST /api/test-provider`](#post-apitest-provider)
  - [`POST /api/list-models`](#post-apilist-models)
  - [`GET /api/generated-feed`](#get-apigenerated-feed)
  - [`GET /api/favicon`](#get-apifavicon)
  - [`GET /api/version`](#get-apiversion)
  - [`GET /api/main`](#get-apimain)
  - [`GET /api/health`](#get-apihealth)
  - [`GET /api/semantic-status`](#get-apisemantic-status)
  - [`GET /api/usage`](#get-apiusage)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Variables](#environment-variables)
  - [Running Locally](#running-locally)
  - [Production Deployment](#production-deployment)
- [Available Scripts](#available-scripts)
- [Privacy & Local Persistence](#privacy--local-persistence)
- [License](#license)

---

## Editorial Philosophy

Modern digital reading is burdened by infinite feeds, engagement algorithms, and ad-incentivized outrage. Standard RSS readers often amplify this problem by accumulating unread counters that induce guilt and information fatigue.

**Curator** reintroduces the classic ritual of the **finite daily edition**:
- **Finite editions**: Choose between 3, 5, 8, 12, or 15 high-signal pieces each day. When you reach the bottom, you are done for the day.
- **Editorial signal over clickbait**: Evaluates articles based on analytical depth, evergreen value, and original reporting rather than sensationalism.
- **Deliberate stretch by design**: The digest includes "Out of the Bubble" selections from history, philosophy, design, and economics — tuned by the **Serendipity** slider in the Today controls — to prevent intellectual echo chambers.
- **Forgiving user controls**: Any negative preference signal (such as clicking "Fewer like this") provides an immediate inline undo confirmation and interactive toast fallback, ensuring accidental taps never purge content permanently.

---

## Key Features

### 1. Daily Curated Digest
- **Configurable Daily Issue**: Select your target reading load (3, 5, 8, 12, or 15 articles) with estimated reading times and categorized tags.
- **Dynamic Summaries**: Automatically generates concise, informative executive summaries and reading notes.
- **Editorial Ranking**: Scores articles on analytical density, source reputation, topic diversity, and personal reading history.

### 2. Deliberate Stretch ("Out of the Bubble" picks)
- The Today controls label the dial **Serendipity**. The picks themselves appear once, as the edition's one inset aside — **Deliberate stretch** — set at the turn of the page, after the second reads and before the index, rather than appended as a second stack at the end.
- Deliberately identifies and highlights articles outside your standard reading habits.
- Pulls from foundational domains such as long-term thinking, political philosophy, urbanism, and deep history to challenge assumptions and spark creative cross-pollination.

### 3. Signal Tuning with Undo Safeguards
- **Streamlined Icon-Only Controls**: Clean, minimalist thumbs-up and thumbs-down icon buttons on cards keep the layout uncluttered without extraneous "More" or "Less" text labels.
- **More Like This**: Boosts weights for related topics and source categories (the button fills ink on activation).
- **Fewer Like This**: Deprioritizes recurring themes without abrupt card deletion (the button fills ink on activation — state is weight and word, never colour).
- **Undo fallback**:
  - When clicking "Fewer", the card morphs into an inline placeholder with an **Undo** button and a dismiss option.
  - A toast notification appears with a direct one-click **Undo** action.
  - Inside the reader modal, clicking "Fewer" preserves your place and shows an **Undo** button without closing the article.

### 4. Google Search RSS Discovery & Feed Synthesis
- **Search Authors & Outlets**: Enter the name of any publication, thinker, or newsletter (e.g., *Stratechery*, *Marginal Revolution*, *Dan Luu*).
- **RSS Availability Check**: Powered by Google Search grounding to detect whether the site provides native RSS/Atom feeds, Substack endpoints, or WordPress feeds.
- **Three Ways Out to the Web**: a grounded Google Search for readers who add their own Gemini key, DeepSeek's Search API for readers whose OpenAI-compatible provider is DeepSeek (the key already writing their digests searches the web as well), and — for a deployment that owns one — an Apify token that searches through Apify's Google Search actor when no key answers, so the search still reaches the open web rather than a fixed list. Either way the results are publications, and each is probed for a real feed before it is offered.
- **Add by Site Address**: paste a publication's own address in **Add Source** and Curator finds its feed for you — the links the page advertises first, then the conventional feed paths, including those below a section address like `/blog`. A podcast platform publishes episodes, not feeds, so a Spotify show page (which names its show) is looked up by that name in the podcast directory, and an Apple Podcasts page gives the feed address from its own data. Either way the feed is read before the source is added, so the show can be added from the link at hand. A feed address is still used exactly as given.
- **Automatic Feed Synthesis**: For publications without native feeds, Curator extracts article links and generates a clean, parsable RSS 2.0 XML endpoint via `/api/generated-feed`.

### 5. Outbound SSRF Hardening & Network Security
- **DNS Lookup Guard (`guardedLookup`)**: Verifies all resolved IP addresses at connect time to prevent DNS rebinding attacks.
- **Private Address Blocking**: Rejects connections to loopback (`127.0.0.0/8`, `::1`), private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), CGNAT (`100.64.0.0/10`), link-local/cloud metadata (`169.254.0.0/16`, `fe80::/10`, `metadata.google.internal`), and multicast addresses.
- **Safe Redirect Resolution**: Limits redirect hops to 4 with re-validation on every hop.
- **Payload Size Cap**: Enforces a strict 2MB maximum page download limit (`MAX_PAGE_BYTES`) to prevent denial-of-service memory exhaustion. A feed is read whole, because its last item ends at the end of the document, so it gets a larger 8MB ceiling (`MAX_FEED_BYTES`); a publication may ship its entire archive in one feed, which the page ceiling would silently drop.
- **An Unchanged Feed Is Not Downloaded Again**: the feed cache keeps the `ETag` and `Last-Modified` a feed answered with, so a read after its five-minute window asks whether the feed changed instead of fetching it whole. A `304` reuses the parsed stories already held, which means an archive-sized feed that nobody touched costs one header exchange rather than megabytes — the size ceiling then only applies to a feed that actually grew. A feed that sends neither header, or a manual refresh, is still read in full. A copy is also read whole once it is half a day old, even if the feed keeps answering `304`, so a validator that never changes cannot freeze a publication's stream.

### 6. Provider-Configurable Curation & Semantic Ranking
- Digest curation can use a configurable OpenAI-compatible chat endpoint, Anthropic, optional Gemini, or the built-in deterministic engine.
- Semantic ranking uses a separately configured OpenAI-compatible embeddings endpoint or optional Gemini embeddings, with provider/model/base URL settings in the app.
- Feedback examples remain browser-local; embedding vectors are short-lived server-memory cache entries. If an API is unavailable, Curator falls back to deterministic ranking.
- Google Search grounding, DeepSeek's Search API (through the reader's own OpenAI-compatible key) and Apify's Google Search actor are all optional source-discovery adapters; when none answers, source discovery uses Curator's built-in publication directory.

### 7. OPML Import & Export
- **One-Click Migration**: Import existing subscriptions from Feedly, Inoreader, NetNewsWire, Readwise Reader, Reeder, or NewsBlur.
- **Folder Preservation**: Preserves nested categories, folders, and custom tags.
- **Export Anytime**: Download a clean, standardized `.opml` XML file containing your complete watch list.

### 8. Distraction-Free Reader & Read Aloud
- **Typographic Discipline**: Two self-hosted variable families, both served from the app — *Inter* (roman 47 KB + italic 51 KB woff2, `font-display: optional`) for the interface and metadata, and *Literata* (roman 108 KB + italic 111 KB woff2, optical-size axis, `font-display: swap`, roman preloaded) for article bodies, the edition's headlines and the wordmark. No Google Fonts requests, so no text depends on a third party's uptime.
- **Colour Discipline**: The edition is paper (ink `#1c1a17` on `#f6f1e7`), so Today reads in black and white. One amber accent (`#8a5a24`) marks only the editor's flag — pieces outside the reader's bubble — plus focus rings; every other state (saved, read, synced, failed, unread) is weight, a mark, or a word. No gradients, no image scrims, no state colours.
- **Read Aloud, with three voices**: **Settings → Read aloud** offers the device's own voice, or a neural voice downloaded once — Piper kept as a file, Kokoro run through a speech engine — each with a *Hear this voice* preview. The queue, the progress bar, the paragraph highlight and the tap-to-listen control are the same for all three, and a voice that cannot speak a passage passes the rest of the article to the device voice instead of stopping the reading.
  - **The device voice** is instant, free and always available. It speaks a sentence at a time through the browser's own `window.speechSynthesis`, so an article is never cut off by the engine's long-utterance limit (Chrome stops at roughly fifteen seconds, iOS stalls on very long strings), and every paragraph break gets a natural beat. It defaults to **Jamie (Premium)** at a calm 0.95× rate when the browser exposes that voice; otherwise it leaves voice selection to the device's Spoken Content settings. Automatic mode prefers voices explicitly named Enhanced, Premium, Neural or Natural. Its quality is whatever the operating system installed, which is the robotic part on Windows and many Android phones.
  - **The downloaded voice** is a Piper model kept on the device: about 60 MB of voice plus roughly 12 MB of speech engine the browser stores afterwards, fetched once from **Settings → Read aloud**. Once it has downloaded, reading aloud needs no connection at all. Two voices are offered — **Cori** (British English, public domain) and **Alba** (Scottish English, CC BY 4.0) — because the wider Piper catalogue includes non-commercial voices this licence cannot ship. The first download is slower on mobile data, and a low-memory phone may take a second or two per sentence or give up; either way the device voice covers the passage.
  - **The Kokoro voice** is the neural one for a machine with a graphics card: four voices — **Heart**, **Bella**, **Michael** and **Emma** — spoken by a single 310 MB model (88 MB on a machine without a card, plus about 22 MB of speech engine kept afterwards). It loads when Listen is first pressed rather than from Settings, which takes a moment the listening bar reports, and it reads ahead of what it plays so the voice does not stutter. Without a graphics card it runs several times slower than real time and pauses between sentences; the device voice covers the passage when it cannot.
  - **Checking a machine's speed**: [`tools/kokoro-rtf/index.html`](tools/kokoro-rtf/index.html) is a one-page check for exactly that — it loads Kokoro on the graphics card and on the processor and reports how many seconds of computing each second of speech costs on that machine. Open it in Chrome; nothing builds or tests it.
  - Live progress bar with paragraph and sentence position, the spoken paragraph highlighted, and tap-any-paragraph to listen from that point.
  - A headphones control in the reader's sticky header, so listening can start from wherever the reader has scrolled to: it speaks from the paragraph on screen rather than the headline, then pauses and resumes from the same place.
  - Feed debris — URLs, footnote marks, bracket asides, "Read more" furniture, abbreviations and currency — is normalised out of the text before it reaches the voice, whichever voice is speaking.
- **Scroll Depth Tracker**: Automatically tracks reading progress and marks articles as finished once the user scrolls past 85% depth.
- **Video in the reader**: a piece that carries a video plays it where the article is, above the prose. A video file (mp4, webm, or HLS) plays in the page's own player; a YouTube or Vimeo piece is a still with a play button until the reader taps it, so the video host is never contacted on their behalf. Publishers that refuse to be framed fall back to one link out, and a piece with no video is unchanged.

### 9. Mobile & iOS Safari Viewport Hardening
- **Zero Horizontal Bleed**: `overflow-x: clip`, `width: 100%`, and `background-color: #f6f1e7` enforced across `html`, `body`, `#root`, and layout wrappers. Clipping avoids creating an overflow scroll container that can interrupt the sticky header.
- **Safe Area Insets**: Uses `viewport-fit=cover` and responsive padding (`px-4 sm:px-6`) to prevent notch clipping or cut-off margins on mobile viewports.
- **Floating Bottom Dock**: Floating navigation dock centered using `left-1/2 -translate-x-1/2` and clamped to `w-[calc(100%-2rem)] max-w-lg`, preventing horizontal page jitter.

### 10. Progressive Web App (PWA) Support
- **Standalone Display**: Configured via Web App Manifest for full-screen, app-like experience when added to the home screen.
- **Icon Set**: Complete set of PWA assets (`favicon.ico`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`).
- **Offline Reliability**: Powered by `vite-plugin-pwa` with service worker asset caching.
- **Update prompt**: When the server reports a build newer than the bundle a device is running, the app offers a one-tap **Reload** that releases the old service worker and loads the new bundle — so an installed app does not keep showing an old build stamp after a deploy.

### 11. Your Library: Search, Archive, Backup and Storage
- **Saved search**: the Saved queue can be searched by title, writer, publication, folder or summary. Every word has to appear somewhere in the piece, so a two-word search narrows rather than widens.
- **Earlier editions**: the last six editions are kept in the browser, one per day, newest first, so a day you did not open is still readable instead of falling outside the 24-hour window. Opening a piece from the archive fetches its text again if the body is no longer stored.
- **Backup and restore**: Settings → *Your library* exports everything Curator stores — feeds, saved pieces, votes, reading history and preferences — as one JSON file, and restores it on another device. Restoring asks for confirmation and then replaces what the browser holds with the file's library, so it never leaves half of an old profile behind. A file written by a newer version of Curator is refused rather than partly read.
- **Storage health**: the same panel shows what the browser is holding, by category, and *Free up space* drops the stored full text of older saved pieces while keeping their headline, summary and link. The newest five saves keep their bodies for offline reading.
- **Feeds that keep failing are paused, not deleted**: a source that fails five reads in a row drops out of the digest's fetches until you resume it from the Sources list, so one dead address costs a single run instead of every run. Its folders, tags and place in the library stay intact.

---

## System Architecture

Curator is built as a unified full-stack web application with Vite middlewares running inside an Express backend.

```
┌─────────────────────────────────────────────────────────────────┐
│                       Client (React 19)                         │
│  - Inter (interface) + Literata (reading, headlines)            │
│  - Top Header Navigation with Refresh & Settings Controls       │
│  - Bottom Dock Navigation (Today, Feeds, Saved, Sources)        │
│  - Signal Tuning with Undo Fallbacks                            │
│  - Sentence-Queued Read Aloud (device, Piper, Kokoro)           │
│  - LocalStorage State Manager (Bookmarks, Stats, Signal Weights)│
└────────────────────────────────┬────────────────────────────────┘
                                 │ HTTP / JSON
┌────────────────────────────────▼────────────────────────────────┐
│                   Server (Express + Vite)                       │
│  - server.ts entry point                                        │
│  - Vite dev server middleware mounted in dev                     │
│  - Outbound SSRF Protection (DNS Lookup Guard & IP Filter)      │
├─────────────────────────────────────────────────────────────────┤
│                     Core API Endpoints                          │
│  • /api/curate                 • /api/discover-sources          │
│  • /api/feed-stream            • /api/generated-feed            │
│  • /api/parse-opml                                              │
├────────────────────────────────┬────────────────────────────────┤
│                                │                                │
│      Provider Adapters         │   Built-in Semantic Engine     │
│  - OpenAI-compatible APIs      │      (Always On, No Key)       │
│  - Optional Anthropic/Gemini   │  - TF-IDF article similarity   │
│  - Separate embedding API      │  - Multi-interest feedback     │
│                                │  - Recency + exposure decay    │
└────────────────────────────────┴────────────────────────────────┘
```

---

## API Reference

Every endpoint lives on the same Express server, so there is no separate API host or CORS setup. Routes that fetch feeds or reach an AI provider are rate-limited in memory per client per minute (30 for `/api/curate`, 6 for `/api/discover-sources` and `/api/parse-opml`, 120 for `/api/parse-opml/read`, and so on); over the limit they answer `429` with a `Retry-After` header. "Per client" means the requesting address, which is only the real visitor when `TRUST_PROXY=1` is set behind your proxy — see [Environment Variables](#environment-variables).

### `POST /api/curate`
Accepts a list of sources, item count target (3–15), and optional topic preference adjustments. Gathers recent feed entries and returns ranked, summarized digest articles with an "Out of the Bubble" pick.

Ranking happens in three layers, and all three run without any API key:

1. **Built-in semantic engine** — TF-IDF vectors over each article's title, folder, summary and excerpt are matched against individual liked and disliked examples, preserving distinct interests instead of averaging them into one profile. The strongest matching example is recency-weighted, so newer feedback wins when interests shift. Legacy votes (ids without a stored excerpt) are recovered from the live pool so the engine learns immediately.
2. **Freshness** — an edition only draws on pieces published in the last 24 hours; anything older stays readable in the Feeds stream. Each feed is read until its stories fall outside that day rather than stopping at a fixed count — at least fifteen stories, so a quiet publication still fills the stream with its history, and at most forty, so a firehose cannot fill the cache — which means a publication that posts more than fifteen times in a day has all of them considered. No build brings back a story you already saved, opened, voted on or hid, or one an earlier edition already showed; an ordinary build may keep the cards already on screen, and if that leaves nothing it returns an empty edition rather than repeating itself. A manual refresh is stricter still: it re-reads every feed and also drops the stories on screen, so it either returns genuinely new stories or says plainly that nothing new arrived rather than reshuffling the edition. Feed libraries wider than one run can fetch are rotated by a per-request seed.
3. **Optional provider embeddings** — when an OpenAI-compatible or Gemini embeddings endpoint is configured, each candidate is compared with individual feedback embeddings (also preserving multiple interests and recent-vote preference), then blended 65/35 with the built-in scores. Provider failures fall back to the built-in engine rather than silently disabling semantic ranking.

### Setup and calibration
A cold profile has nothing to rank against, so the app ships a three-step setup flow (shown on first run when no votes exist, and re-runnable from **Settings → Your reading preferences → Teach Curator with articles**):

1. **Sources** — shows the feed count and scans them.
2. **Calibration** — presents up to 12 recent articles from across the library (max 2 per source) with *More like this* / *Not for me*. Each tap is written to the browser-local profile exactly like a digest vote.
3. **Engine** — confirms the built-in engine is on and builds the first digest. Embeddings providers stay optional.

Calibration is served by `POST /api/calibrate` with `{ sources, excludeIds }` and returns up to 12 candidate articles, newest first and spread across sources. It uses the same feed cache as curation, so a scan immediately followed by a digest does not re-download every feed.

**Request Body:**
```json
{
  "sources": [
    { "id": "src_0", "title": "Nicole Williams", "feedUrl": "https://pmresearcher.substack.com/feed", "folder": "Strategy & Craft" }
  ],
  "signals": { "more": ["Technology"], "less": ["Crypto"] },
  "feedback": [
    { "id": "live_ab12", "vote": "like", "title": "The Architecture of Deep Focus", "text": "…", "timestamp": 1732000000000, "source": "Nicole Williams", "folder": "Strategy & Craft" }
  ],
  "recentlyShown": [{ "id": "live_cd34", "shownAt": 1732000000000 }],
  "previousDigestIds": ["live_cd34"],
  "actionedIds": ["live_ab12"],
  "fresh": true,
  "seed": "1732000000000-0.42",
  "itemCount": 6,
  "serendipityDial": 20
}
```

**Response:**
```json
{
  "digest": [
    {
      "id": "item_123",
      "title": "The Architecture of Deep Focus",
      "summary": "An examination of cognitive endurance in knowledge work.",
      "readingTimeMinutes": 7,
      "source": "Nicole Williams",
      "folder": "Strategy & Craft",
      "url": "https://example.com/article",
      "isOutOfBubble": false
    }
  ],
  "generatedByAI": true
}
```

---

### `POST /api/calibrate`
Builds the three-step setup flow's calibration list: up to 12 recent articles, spread across at most 14 sources with no more than two per source and newest first. It shares the curation feed cache, so a calibration scan followed by a digest does not re-download every feed.

**Request Body:**
```json
{
  "sources": [
    { "id": "src_0", "title": "Nicole Williams", "feedUrl": "https://pmresearcher.substack.com/feed", "folder": "Strategy & Craft" }
  ],
  "excludeIds": ["live_cd34"]
}
```

**Response:** `{ "candidates": [...] }` in the same article shape as a digest entry. Answers `404` when no live articles could be read.

---

### `POST /api/feed-stream`
Retrieves chronological feed entries for a specific source ID or across all subscribed sources for the traditional "Feeds" stream. The Feeds screen opens on a rolling 24-hour window and can be widened to every entry. A whole-library stream is read in bounded slices, so publications beyond the first 24 are included; `feedOffset` and `feedLimit` select a slice and `hasMore` says whether another follows. A refresh-all request keeps its single-request ceiling and reports skipped feeds.

**Request Body:**
```json
{
  "sourceTitle": "Nicole Williams"
}
```

---

### `POST /api/source-descriptions`
Fetches each source’s publication description from RSS/Atom metadata, falling back to the site’s standard metadata when the feed has no blurb. The Sources screen requests descriptions in small batches and caches them with each source in browser storage.

**Request Body:** `{ "sources": [{ "id": "src_0", "feedUrl": "https://example.com/feed.xml" }] }`

**Response:** `{ "sources": [{ "id": "src_0", "description": "A publication about…" }] }`. A source may include an `error` when its feed or site could not be reached.

---

### `POST /api/article-text`
Re-extracts one article's body on demand. A piece saved before the reader kept inline links has only the link's words in its stored text, so opening it fetches the piece once and rewrites that copy; text cleaned since then carries the cleaner's version and is never fetched again. The extractor and its 24-hour cache are the ones curation already uses, so a story fetched for the digest costs nothing here.

**Request Body:** `{ "url": "https://example.com/story" }`

**Response:** `{ "text": "…", "video": { "url": "…", "kind": "embed" } }`, with each citation carried as a `[label](url)` marker. An empty string means the article could not be read, and the reader keeps the copy it already had. `video` is the player the page carried, or `null`.

---

### `POST /api/article-texts`
Re-extracts several saved pieces in one pass, for the “Refresh full text” action in Saved. It is the same extractor and 24-hour cache as `POST /api/article-text`, four stories at a time, so a long queue is not a burst of requests to its publishers.

**Request Body:** `{ "items": [{ "id": "live_abc", "url": "https://example.com/story" }] }` (up to 16 per call)

**Response:** `{ "articles": [{ "id": "live_abc", "text": "…" }] }`. An empty `text` means that piece could not be read and its stored copy stays as it is.

---

### `POST /api/article-authors`
Fills in a writer's name for pieces whose feed carried none, which is what the byline in the reader and the digest shows. Pages are read four at a time and the whole call is capped at 55 seconds, so up to 16 stories can be credited in one pass.

**Request Body:** `{ "items": [{ "id": "art_12", "url": "https://example.com/story", "source": "The Guardian" }] }` (up to 16 per call)

**Response:** `{ "articles": [{ "id": "art_12", "author": "Marina Hyde" }] }`. A page that cannot be read comes back with an empty `author`, which keeps the publication's own credit and leaves the piece eligible for a later attempt; an item missing its `id` or `url` is skipped. The response is never cached.

---

### `POST /api/check-feed`
Proves a feed address works, using the same outbound filter and parser as curation.

**Request Body:**
```json
{ "feedUrl": "https://marginalrevolution.com/feed" }
```

**Response:** `{ "ok": true, "itemCount": 25, "title": "Marginal Revolution" }`, or `{ "ok": false, "error": "…" }` with a readable reason. A bad address is a normal answer here, so both cases return `200`.

---

### `POST /api/resolve-feed`
Takes the address a reader has in hand — the publication's page or its feed — and answers the feed behind it. This is what the Add Source form submits. It uses the same investigation source discovery runs: the address itself when that is already a feed, then the feeds the page advertises, then the conventional feed paths **relative to the address that answered**, so a site that redirects to `www.` or `https.` is probed where it landed and `https://example.com/blog` is probed at `/blog/feed` as well as at the origin. The feed found is read once before the answer, so a page that leads to an empty or unreadable feed is reported rather than added.

**Request Body:** `{ "url": "https://example.com" }` — a bare domain is completed with `https://`.

**Response:** `{ "ok": true, "feedUrl": "https://example.com/feed", "itemCount": 25 }`, or `{ "ok": false, "error": "…" }`. Both return `200`, because a page without a feed is a normal answer.

---

### `POST /api/discover-sources`
Performs a grounded search using Google Search to discover publications, assess RSS availability, and extract sample headlines.

The route tries four ways to answer, in order, and reports which one did in `discoveryVia`.

A Gemini key (the caller's own, or the server's when `ALLOW_SERVER_KEY=1`) runs a grounded Google Search. Failing that, a reader whose provider is an OpenAI-compatible service on `api.deepseek.com` searches through DeepSeek's Search API with the key already configured for digests, so no second key is needed. Failing that, a deployment that sets `APIFY_TOKEN` runs a search through Apify's Google Search actor — the open web again, paid for by the deployment rather than the reader. Because that token is metered per scraped page and this route is public, all callers share one ceiling per UTC day (`APIFY_DAILY_LIMIT`, default 100); a caller's search that finds the ceiling spent simply gets the next answer down.

When neither reaches the web the route answers from Curator's built-in publication directory, matched to the search terms: each directory entry names the subjects it covers, the query's words are scored against those subjects, its title, folder and summary, and the best six come back. A query the directory knows nothing about returns no results rather than an unrelated list. `aiAssisted` stays true for any answer that reached the web, and the app tells the reader when a list came from the directory.

Feeds the reader already follows are left out, by host, so a search never offers the same publications again.

**Request Body:**
```json
{
  "query": "Byzantine history",
  "apiKey": "optional Gemini or DeepSeek key, spent only on this search",
  "provider": "gemini | anthropic | openai-compatible",
  "baseUrl": "https://api.deepseek.com",
  "existing": ["https://marginalrevolution.com/feed", "https://stratechery.com/feed/"]
}
```

**Response:** `{ "results": [...], "aiAssisted": false, "discoveryVia": "directory", "keyError": "", "webSearchQueries": [], "groundingLinks": [] }`. `keyError` stays empty unless a configured key was refused by its provider — a rejected key, an account out of credit — in which case it carries a sentence saying so, because a bad key must not read as a missing one. `discoveryVia` is `gemini`, `deepseek`, `apify` or `directory`. Each result carries `title`, `siteUrl`, `folder`, `summary`, `feedUrl`, `feedFormat`, `rssStatus` (`native`, `generatable`, `blocked`, `unavailable` or `unreachable`), `sampleTitles` and an `investigationNote`.

---

### `POST /api/parse-opml`
Parses an uploaded `.opml` or `.xml` file and converts it into structured `SourceItem` objects categorized by folder. It answers as soon as the file is parsed: the feeds themselves are read by `POST /api/parse-opml/read` below, a batch at a time, so a large file never becomes one request long enough for a host's timeout to cut off.

**Request Body:**
```json
{
  "opmlText": "<?xml version=\"1.0\"?><opml version=\"2.0\">...</opml>",
  "knownFeedUrls": ["https://marginalrevolution.com/feed"]
}
```

**Response:** `{ "sources": [...], "duplicates": 0, "failures": [...] }`. Each source carries `title`, `feedUrl`, `folder`, `categories` and `status`; `failures` lists outlines that could not become a feed, by title and reason. `duplicates` counts outlines whose address the reader already had, and those are left out of `sources`.

---

### `POST /api/parse-opml/read`
Reads one batch of an import's feeds and reports which answered with stories, holding an import to the same standard as adding a feed by hand. The reader sends the addresses from `POST /api/parse-opml` in batches and shows progress as each batch answers; inside a batch the reads run a few at a time. A batch that does not answer at all is read again once, and if it still fails its feeds are reported unread with everything already read kept, so a host restarting mid-import costs one batch rather than the whole file.

**Request Body:**
```json
{
  "feeds": ["https://marginalrevolution.com/feed", "https://stratechery.com/feed"]
}
```

**Response:** `{ "results": [{ "feedUrl": "...", "ok": true }, { "feedUrl": "...", "ok": false, "reason": "Feed responded with 404" }] }`. More than 20 addresses in one request is refused with `400`.

---

### `POST /api/test-provider`
The **Test API** button in Settings: one minimal request using the provider, key, base URL and model currently configured, so a wrong credential surfaces there instead of silently falling back to deterministic ranking during a digest. `kind` is `chat` or `embedding`; an embeddings ping also reports the returned vector `dimensions`.

**Request Body:**
```json
{
  "kind": "chat",
  "provider": "openai-compatible",
  "apiKey": "sk-…",
  "baseUrl": "https://api.openai.com/v1",
  "model": "gpt-4o-mini"
}
```

**Response:** `{ "ok": true, "provider": "openai-compatible", "model": "gpt-4o-mini", "latencyMs": 412, "reply": "pong" }`. Failures return `{ "ok": false, "error": "…" }` with `200`, because the route reports a bad key rather than throwing.

---

### `POST /api/list-models`
Fills the model picker in **Connect an AI service** with what the service actually offers, so a model name is chosen rather than typed and guessed. It only speaks to OpenAI-compatible services. Through OpenRouter the list is narrowed to models that can do the job at hand — chat or embeddings — and ordered cheapest first.

**Request Body:**
```json
{
  "provider": "openai-compatible",
  "apiKey": "sk-…",
  "baseUrl": "https://api.openai.com/v1",
  "kind": "chat"
}
```
`kind` is `chat` or `embedding`, and defaults to chat.

**Response:** `{ "ok": true, "models": ["gpt-4o-mini"], "modelOptions": [{ "id": "gpt-4o-mini", "name": "GPT-4o mini" }], "source": "provider" }`. `source` reads `openrouter` when the list came through OpenRouter, and an option may carry its price per million tokens when the service reports one. A provider other than OpenAI-compatible, or a missing key or URL, answers `400`; a service with no suitable models answers `422`; a failed request answers `502`, all as `{ "ok": false, "error": "…" }`.

---

### `GET /api/generated-feed`
Synthesizes a live RSS 2.0 XML feed for websites that do not provide native feeds, validated through the outbound security filter.

**Query Parameters:**
- `url`: The target website URL to scrape and convert into RSS (e.g., `https://example.com/blog`).

---

### `GET /api/favicon`
Returns a source's site icon, fetched server-side and cached in memory for seven days. The browser asks this route rather than a favicon provider, so opening the digest makes no third-party requests.

**Query Parameters:**
- `domain`: The feed's hostname (e.g., `marginalrevolution.com`).

---

### `GET /api/version`
Returns the build metadata embedded in the running bundle — `{ "commit": "<full Git SHA or empty>", "buildId": "<commit prefix or source snapshot id>", "builtAt": "…", "repo": "shodadio/Curate" }` — with `Cache-Control: no-store`. This local endpoint does not contact GitHub or claim the build is current; Settings asks `/api/main` for that. A source-snapshot ID is not a commit SHA, so a snapshot build is compared by its built time instead.

---

### `GET /api/main`
Answers whether this build is what GitHub `main` carries now — the one thing the bundle cannot know about itself. Settings requests it when it opens, so opening the digest still makes no GitHub request. The server fetches main's newest commit and caches the answer for five minutes (a failure for one minute), so repeat visits do not multiply requests.

**Response:** `{ "ok": true, "commit": "<full SHA>", "committedAt": "…", "checkedAt": "…" }`, or `{ "ok": false, "checkedAt": "…" }` when GitHub cannot answer. `checkedAt` is when the request behind the cached answer was made. Setting `GITHUB_TOKEN` is optional and only raises GitHub's anonymous hourly limit.

---

### `GET /api/health`
Liveness probe used by the client at startup and by container health checks. Returns `{ "ok": true, "service": "curator" }` with `Cache-Control: no-store`.

---

### `GET /api/semantic-status`
Reports whether a server-side Gemini key is configured (`geminiConfigured`) alongside `localEngine: true`. The built-in semantic engine is always available, so this route never gates curation.

---

### `GET /api/usage`
Running token and cost accounting for the AI and outbound traffic the server has made: `today`, `week` and `month` totals plus a 30-day `days` series, with USD (and GBP at `usdPerGbp`), current peak-pricing flag, the rates in use and the retention window. Counters are held in memory and written to `usage-stats.json` in the working directory, so a restart resumes the tally rather than starting from zero. There is no per-user accounting behind it, so this is a spend tripwire for an operator, not a billing record.

> Be aware that this route is **not authenticated**: on a public deployment it reveals your AI spend, so gate it at your proxy if that matters.

---

## Getting Started

### Prerequisites
- **Bun**: v1.1 or higher — the committed `bun.lock` is the one authoritative lockfile, and installs are `bun install --frozen-lockfile`
- **Node.js**: v22 — the runtime the Docker image ships (`node:22-slim`); Bun runs the server locally via `tsx`, so no separate build step is needed for development
- *(Optional)* Provider API keys: configure an OpenAI-compatible endpoint, Anthropic, or Gemini in Curator's Settings. A server-side Gemini key is optional for Google Search-grounded discovery and Gemini-provider fallback, and an `APIFY_TOKEN` is optional for searching the web through Apify when no Gemini key answers.

### Installation

1. Clone or download the repository:
   ```bash
   git clone https://github.com/your-username/curator.git
   cd curator
   ```

2. Install dependencies from the committed lockfile:
   ```bash
   bun install --frozen-lockfile
   ```

### Environment Variables

Create a `.env` file in the project root:
```env
# Optional server-side Gemini key for Google Search grounding,
# or when Gemini is selected as the curation/embedding provider.
GEMINI_API_KEY=your_gemini_api_key_here

# Optional Apify token for source discovery, used when no Gemini key answers.
# Apify bills it per scraped search page, so every caller shares one ceiling per
# day; 0 turns Apify discovery off. An Apify token is created at
# https://console.apify.com/account/integrations
APIFY_TOKEN=your_apify_token_here
APIFY_DAILY_LIMIT=100

# Optional GitHub token for the Settings build check, which asks GitHub for
# main's newest commit. Anonymous calls are limited to 60 an hour per address;
# the server caches the answer for five minutes, so a token is only needed on a
# busy deployment. Read-only public access is enough.
GITHUB_TOKEN=your_github_token_here

# Optional: the repository the build check compares against. Defaults to
# shodadio/Curate, the repository this project is published from.
GITHUB_REPOSITORY=shodadio/Curate

# Server port (defaults to 3000)
PORT=3000

# Set to 1 when Curator runs behind a reverse proxy you control
# (Cloud Run, Render, Fly, nginx, a load balancer).
TRUST_PROXY=1

# Number of trusted proxies in front of the server (default 1). Raise it to
# 2 only when a CDN fronts the first proxy and the origin is locked to that CDN.
TRUST_PROXY_HOPS=1

# Set to 1 only to let public source discovery spend the server's own
# GEMINI_API_KEY; otherwise it uses a key supplied by the browser.
ALLOW_SERVER_KEY=1
```

> **`TRUST_PROXY` matters on any deployment.** Rate limits are keyed by the requesting address. Unset, that address is the proxy's socket, so every visitor shares a single bucket and one busy client can trigger `429`s for everyone. Set it to `1` behind a trusted proxy — and only then. With it on, the limiter reads the address the closest proxy appended to `X-Forwarded-For` (the last entry by default), not the caller-controlled start of the header, so a forged prefix cannot mint a fresh bucket per request. If a CDN fronts that proxy, set `TRUST_PROXY_HOPS` to the number of proxies in the chain — but only after locking the origin so it cannot be reached directly. Behind Cloudflare in front of Cloud Run, for example, the second hop is the visitor only while the `run.app` URL is closed off (a Tunnel, an IP allowlist, or a secret header Cloudflare adds). A caller who reaches the origin directly gets their forged entries followed by their real address, so a two-hop count would read the forged one and reopen the bypass; the server warns at startup whenever more than one hop is trusted.

> **Note**: Other provider keys and OpenAI-compatible base URLs are configured in Curator's Settings and stored in this browser. Without an AI provider, Curator uses deterministic curation.

### Running Locally

Start the full-stack development server (Express with Vite middleware mounted in-process, run through `tsx`):
```bash
bun run dev
```

Open your browser to [http://localhost:3000](http://localhost:3000), or whichever `PORT` you set. TypeScript and TSX need no build step here — `tsx` transpiles on the fly and Vite serves the client.

### Production Deployment

The paths below are alternatives: run one, not both. Every build embeds its identity and build time. Settings shows the stamp and full SHA when a real Git commit is available, and asks GitHub whether `main` still matches it; a build without Git history receives a distinct source-snapshot ID, which is compared by its built time instead. `/api/version` returns only the embedded metadata and makes no GitHub request.

**Local bundle**

1. Build the production client bundle into `dist/`, naming the full commit SHA:
   ```bash
   SOURCE_COMMIT=$(git rev-parse HEAD) bun run build
   bun run check:stamp
   ```

   A checkout with `.git` supplies its commit automatically. A copied source tree without Git history gets a deterministic source-snapshot ID instead. `check:stamp` accepts either identity and fails only when neither is present.

2. Start the server with `NODE_ENV=production` so it serves `dist/` instead of mounting the Vite dev middleware:
   ```bash
   NODE_ENV=production bun run start
   ```

   `bun run start` executes `tsx server.ts`, the same entry point as development. Without `NODE_ENV=production` you get the development middleware and the built bundle is ignored, so set it in your process environment. `GET /api/version` returns the identity and time baked into the served bundle, and Settings checks it against GitHub `main`.

3. Optionally, give the release a one-line note for the people who will see the update notice:
   ```bash
   SOURCE_COMMIT=$(git rev-parse HEAD) RELEASE_NOTE="Faster daily digest" bun run build
   ```

   The note travels with the build and appears under the notice's "A newer build is ready" line. It is optional — without it the notice is unchanged — and a note longer than one short line is trimmed rather than allowed to grow the bar.

**Container image**

Build the image with the full commit SHA as a build argument, then run it:
```bash
docker build --build-arg SOURCE_COMMIT=$(git rev-parse HEAD) -t curator .
docker run --rm -p 8080:8080 curator
```

Merges to `main` publish the image for you: the *Publish* workflow stamps the merged commit's full SHA and pushes the image to GitHub Container Registry, tagged with the short SHA and `latest` (`ghcr.io/shodadio/curator`). Point the host at the tag and redeploy. The image also carries a release note: the commit subject with its conventional prefix removed (`fix:` and the like), or the repository variable `RELEASE_NOTE` when that is set under the repository's Variables settings.

The image builds the bundle and runs the identity check before it finishes. Its identity comes from `--build-arg SOURCE_COMMIT=…`, `.git`, or a deterministic source-snapshot ID when history is unavailable. The snapshot ID is never presented as a commit. The image also sets production mode and port 8080 on its own, so there is nothing else to run before or after it. Rebuild the image for every release rather than redeploying the previous one.

Add `--build-arg RELEASE_NOTE="Faster daily digest"` to the build command to ship a release note the same way.

If you deploy behind a proxy, set `TRUST_PROXY=1` as described in [Environment Variables](#environment-variables) — otherwise the per-client rate limits collapse into one shared bucket.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` | Starts the Express server with Vite middleware in development mode (`tsx server.ts`). |
| `bun run build` | Builds the production client assets into `dist/` (`vite build`). |
| `bun run check:stamp` | Fails when the build in `dist/` has neither a commit SHA nor a source-snapshot ID; run by the release pipeline after `build`. |
| `bun run start` | Runs `tsx server.ts`; add `NODE_ENV=production` to serve the built `dist/`. |
| `bun run lint` | Runs the TypeScript compiler check (`tsc --noEmit`) to validate type safety. |
| `bun run preview` | Serves the built bundle with `vite preview` (client only, no API routes). |
| `bun run clean` | Deletes build output (`dist/` and `server.js`). |

---

## Privacy & Local Persistence

Curator is built local-first:
- **No Remote User Accounts**: Subscriptions, reading stats, saved articles, and signal preferences are stored exclusively in your browser's `localStorage`.
- **No Trackers**: No analytics SDKs, advertising pixels, or telemetry services are included. Source icons are fetched by the Curator server (`GET /api/favicon`) and cached there, so your browser never asks a favicon provider about the feeds you read.
- **What still talks to publishers**: article thumbnails load from each publication's own image CDN, and opening "Read original" obviously visits them. That reveals your IP to that publisher — the same exposure as subscribing in any RSS reader — but nothing else about your reading is shared. A video from YouTube or Vimeo is only loaded when the reader presses play, through the no-tracking hosts (`youtube-nocookie.com`, `player.vimeo.com?dnt=1`), so a piece nobody watches tells the video host nothing.
- **Your Data Remains Yours**: Export your entire reading library at any time using standard OPML.

---

## License

This project is licensed under the [MIT License](LICENSE).
