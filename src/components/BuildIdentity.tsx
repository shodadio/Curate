import { useEffect, useState, type MouseEvent } from 'react';

import { formatBuildStamp, type BuildStampInfo } from '../../lib/buildStamp';
import { compareBuildWithMain, type UpstreamReport } from '../../lib/upstream';
import { fetchMainCommit } from '../buildUpdate';

const GITHUB_REPO_URL = 'https://github.com/shodadio/Curate';

function formattedBuildTime(value: string): string {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZoneName: 'short',
      }).format(timestamp)
    : '';
}

// Short form for the comparison line: day, month and minute are enough to recognise a build
// without turning a one-line status into a second timestamp paragraph.
function formattedShortTime(value: string): string {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(timestamp)
    : '';
}

function checkedSuffix(report: UpstreamReport | null): string {
  const time = report ? formattedShortTime(report.checkedAt) : '';
  return time ? ` · checked ${time}` : '';
}

function statusText(info: BuildStampInfo, report: UpstreamReport | null, answered: boolean): string {
  if (!answered) return 'Checking GitHub main…';
  if (!report || !report.ok) return `Couldn't check GitHub just now${checkedSuffix(report)}`;

  const suffix = checkedSuffix(report);
  const currency = compareBuildWithMain(info, report);
  switch (currency.kind) {
    case 'matching':
      return `Up to date with GitHub main${suffix}`;
    case 'different-commit':
      return `GitHub main is on a different commit${suffix}`;
    case 'main-newer':
      return `GitHub main has newer commits (latest ${formattedShortTime(currency.mainCommittedAt)})${suffix}`;
    case 'no-newer-on-main':
      return `No newer commits on main since ${formattedShortTime(currency.mainCommittedAt)}${suffix}`;
    default:
      return `Couldn't compare this build with main${suffix}`;
  }
}

// The stamp identifies the bundled build; the line under it answers whether GitHub main has
// moved past it. The check asks the server once, when Settings opens.
export function BuildIdentity({
  onExternalClick,
}: {
  onExternalClick: (event: MouseEvent<HTMLAnchorElement>, url?: string) => boolean;
}) {
  const info = __BUILD_INFO__;
  const [report, setReport] = useState<UpstreamReport | null>(null);
  const [answered, setAnswered] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchMainCommit().then(result => {
      if (!active) return;
      setReport(result);
      setAnswered(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const title = info.commit
    ? `${info.repo}@${info.commit}`
    : `${info.repo} source snapshot ${info.buildId || 'unavailable'}`;
  const builtAt = formattedBuildTime(info.builtAt);
  // With a commit, GitHub can compare it directly. With a snapshot, point at the commit the
  // status line just named so the built time can be checked against it.
  const compareUrl = info.commit
    ? `${GITHUB_REPO_URL}/compare/${info.commit}...main`
    : report?.ok
      ? `${GITHUB_REPO_URL}/commit/${report.commit}`
      : `${GITHUB_REPO_URL}/commits/main`;

  return (
    <div className="flex flex-col items-center gap-1 px-1 pt-1">
      <p className="text-center text-[0.7rem] text-[#6f675c]" title={title}>
        {formatBuildStamp(info)}
      </p>
      {info.commit ? (
        <p className="max-w-full break-all text-center font-mono text-[0.65rem] text-[#6f675c] select-all">
          {info.commit}
        </p>
      ) : (
        <p className="text-center text-[0.65rem] text-[#6f675c]">
          Compare this build with main by its built time.
        </p>
      )}
      {builtAt ? (
        <p className="text-center text-[0.7rem] text-[#6f675c]">Built {builtAt}</p>
      ) : null}
      <p
        role="status"
        aria-live="polite"
        className="text-center text-[0.7rem] text-[#6f675c]"
      >
        {statusText(info, report, answered)}
      </p>
      <a
        href={compareUrl}
        target="_blank"
        rel="noreferrer"
        onClick={event => onExternalClick(event, compareUrl)}
        className="text-center text-[0.7rem] text-[#6f675c] underline underline-offset-2 hover:text-[#1c1a17]"
      >
        {info.commit ? 'Compare this commit with GitHub main' : "See main's newest commit"}
      </a>
    </div>
  );
}
