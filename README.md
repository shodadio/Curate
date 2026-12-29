# Curator

Curator turns RSS and Atom sources into a finite daily reading edition. It ranks recent articles using your feedback, helps you discover publications, and gives you a quiet place to read.

## Screenshots

<p><img src="docs/screenshots/daily-edition.jpg" alt="Curator’s daily edition" width="320"></p>
<p><img src="docs/screenshots/article-reader.jpg" alt="Curator’s article reader" width="320"></p>

## Features

- Choose a daily edition size and adjust it with **More like this**, **Fewer like this**, and **Serendipity**.
- Add feeds by address, discover publications, or import and export OPML.
- Read cleaned article text, listen with device, downloaded Piper, or Google Gemini voices, and save articles for later.
- Search saved articles, revisit recent editions, and back up or restore your library.
- Use the built-in ranking engine without an API key; optional AI providers can be configured in Settings.
- Install Curator as a progressive web app.

## Run locally

Requirements: Bun 1.4.4 and Node.js 22.

```sh
git clone https://github.com/shodadio/Curate.git
cd Curate
bun install --frozen-lockfile
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). Set `PORT` to use a different port.

## Configuration

Most readers can use Curator without server configuration. Google TTS, provider-assisted curation, and embeddings use the optional server-side Gemini key; all readers share its quota. Other AI providers can be configured in **Settings**.

Optional server environment variables:

- `GEMINI_API_KEY` — shared server-side Gemini TTS, curation, search, and embedding features.
- `APIFY_TOKEN` — web search fallback for source discovery; usage may incur charges.
- `ALLOW_SERVER_KEY=1` — allows public source discovery to use the server's Gemini key. Enable only on a deployment you control or protect.
- `TRUST_PROXY=1` — use only when running behind a trusted reverse proxy.

See [`.env.example`](.env.example) for details.

## Checks

```sh
bun run lint     # TypeScript check
bun run test     # Unit tests
bun run eval     # Ranking regression checks
bun run build    # Production client bundle
```

## Docker

```sh
docker build -t curator .
docker run --rm -p 8080:8080 curator
```

The container listens on port 8080. Configure optional environment variables with your container host.

## Privacy

There are no accounts or analytics. Your sources, saved articles, votes, and preferences are stored in your browser. Curator fetches feeds and article text from publishers; images load from their publication CDNs. If you configure an external AI provider, requests needed for its features go to that provider.

## License

MIT. See [LICENSE](LICENSE).
