// Settings asks one question the bundle cannot answer about itself: is this build what GitHub
// main carries now? The server asks GitHub and caches the reply; this module holds that reply's
// shape and the comparison, so the UI never reads a raw payload.
export type UpstreamReport =
  | { ok: true; commit: string; committedAt: string; checkedAt: string }
  | { ok: false; checkedAt: string };

const FULL_COMMIT = /^[0-9a-f]{40}$/;

export function parseUpstream(value: unknown): UpstreamReport | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const checkedAt = typeof record.checkedAt === 'string' ? record.checkedAt.trim() : '';

  // Whether GitHub was slow, rate-limited or missing the repository, the UI has the same plain
  // fallback: the check did not happen, and here is when it was tried.
  if (record.ok === false) return { ok: false, checkedAt };
  if (record.ok !== true) return null;

  const commit = typeof record.commit === 'string' ? record.commit.trim().toLowerCase() : '';
  const committedAt = typeof record.committedAt === 'string' ? record.committedAt.trim() : '';
  if (!FULL_COMMIT.test(commit)) return null;
  if (!Number.isFinite(Date.parse(committedAt))) return null;
  return { ok: true, commit, committedAt, checkedAt };
}

export type BuildCurrency =
  | { kind: 'matching' }
  | { kind: 'different-commit' }
  | { kind: 'main-newer'; mainCommittedAt: string }
  | { kind: 'no-newer-on-main'; mainCommittedAt: string }
  | { kind: 'unclear' };

// A build that knows its commit is answered exactly. A source snapshot has no commit to match,
// so its built time is compared with main's newest commit and the line says which way it falls —
// never that the two are equal, which the snapshot id cannot show.
export function compareBuildWithMain(
  build: { commit: string; builtAt: string },
  upstream: { commit: string; committedAt: string },
): BuildCurrency {
  const buildCommit = build.commit.trim().toLowerCase();
  if (buildCommit) {
    return buildCommit === upstream.commit.trim().toLowerCase()
      ? { kind: 'matching' }
      : { kind: 'different-commit' };
  }
  const builtAt = Date.parse(build.builtAt || '');
  const mainAt = Date.parse(upstream.committedAt || '');
  if (!Number.isFinite(builtAt) || !Number.isFinite(mainAt)) return { kind: 'unclear' };
  return mainAt > builtAt
    ? { kind: 'main-newer', mainCommittedAt: upstream.committedAt }
    : { kind: 'no-newer-on-main', mainCommittedAt: upstream.committedAt };
}
