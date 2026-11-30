import type { VideoEmbed } from '../lib/videoEmbed';

// One story as the screens read it. It is shared by the shell and by the per-screen components,
// so it lives beside them rather than inside the shell.
export interface DigestItem {
  id: string;
  title: string;
  source: string;
  // The writer the feed credited; absent when the feed named nobody, and the reader then
  // credits the publication alone.
  author?: string;
  folder: string;
  categories?: string[];
  readTime: string;
  why: string;
  summary: string;
  url: string;
  fullText: string;
  isOutOfBubble: boolean;
  bannerImage?: string;
  // A video the feed or the piece's own page carried, played inside the reader instead of
  // sending the reader out to the publisher to watch it.
  video?: VideoEmbed;
  avatar?: string;
  publishedAt?: string;
  // The same moment in milliseconds, so today is decided on the reader's clock, not on the label.
  publishedAtMs?: number;
  quote?: string;
  // The publication's own blurb, carried on the articles a feed returns
  sourceDescription?: string;
  // The version of the cleaner that wrote the stored body. A body from an older cleaner is missing
  // something the reader now draws — a link's address, a picture, a heading — so opening the piece
  // fetches the page once and rewrites the copy; `bodyCleanerAskedVersion` keeps a page that gave
  // nothing fuller for from being fetched on every open.
  bodyCleanerVersion?: number;
  bodyCleanerAskedVersion?: number;
  // The feed itself ended by offering the rest of the piece ("Read more", "Read full article").
  // The cleaner drops that line, so the excerpt alone can look whole; the flag keeps the fact
  // that the publisher said there is more, and the reader fetches the rest once when it opens.
  teaser?: boolean;
  // The page was read and gave up no article: none on it at all, a paywalled preview, or nothing
  // fuller than the feed's excerpt. The card stops offering a reader view then, and the way to the
  // piece is the publisher's own link.
  articleUnavailable?: boolean;
  // A saved piece from before the reader credited writers asks the server for its byline once;
  // the stamp keeps a page that names nobody from being asked again on every launch.
  authorCheckedAt?: number;
}
