// Addresses the reader used to offer and no longer stands behind. They are matched inside the
// saved library too, so someone who added one early does not keep a row that can never show a
// story — dropping them only from the shipped list fixes new libraries and leaves old ones broken.

// A few demo feeds shipped in early builds and were later retired.
const RETIRED_DEMO_FEEDS = ['pmresearcher', 'bhaskar.econ', 'worldhistory.com'];

// Substack sources that answer with no stories or an error.
const RETIRED_SUBSTACK_FEEDS = [
  'michaelfeller.substack.com',
  'steven.substack.com',
  'hannahfry.substack.com',
  'musiclistsmatter.substack.com',
];

const RETIRED_FEED_FRAGMENTS = [...RETIRED_DEMO_FEEDS, ...RETIRED_SUBSTACK_FEEDS];

/** True for a feed address the reader has retired; safe on a row with no address at all. */
export function isRetiredFeed(feedUrl?: string | null): boolean {
  const url = (feedUrl || '').toLowerCase();
  return RETIRED_FEED_FRAGMENTS.some(fragment => url.includes(fragment));
}
