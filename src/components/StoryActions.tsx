import React from 'react';
import { ArrowRight, Bookmark, ExternalLink } from 'lucide-react';
import { FeedbackActions } from './FeedbackActions';

interface StoryActionsProps {
  title: string;
  source: string;
  href: string;
  isSaved: boolean;
  isMore: boolean;
  isLess: boolean;
  onRead: () => void;
  onOriginal: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  onSave: () => void;
  onMore: () => void;
  onLess: () => void;
  // The cards differ in the rule above the row and in the air around it, not in the row itself.
  className?: string;
}

/**
 * One row of things to do with a story, on every card that offers them.
 *
 * The words for Original and Save are the widest part of the row and the least needed on a phone,
 * where the icon already says it; they come back from sm upward. Between the icons the row keeps
 * an 8px gap and a full 44px for each finger, and the two votes sit apart at the far end instead
 * of pressing against a divider. Reading is the one action set in ink, so the eye lands there
 * first and everything else steps back.
 */
export function StoryActions({
  title, source, href, isSaved, isMore, isLess,
  onRead, onOriginal, onSave, onMore, onLess, className = ''
}: StoryActionsProps) {
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-3 ${className}`}>
      <button
        type="button"
        onClick={(event) => { event.stopPropagation(); onRead(); }}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-xs font-semibold text-ink transition-colors hover:underline hover:underline-offset-4 sm:text-sm"
      >
        Read in Curator <ArrowRight className="h-4 w-4 shrink-0" />
      </button>

      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onOriginal}
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-ink/[0.06] text-xs font-medium text-ink-soft transition-colors hover:bg-ink/10 hover:text-ink sm:min-w-0 sm:justify-start sm:bg-transparent sm:px-1 sm:text-ink-muted sm:hover:bg-ink/5"
        title={`Read the original on ${source}`}
        aria-label={`Read original on ${source}`}
      >
        <ExternalLink className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Original</span>
      </a>

      <button
        type="button"
        onClick={(event) => { event.stopPropagation(); onSave(); }}
        aria-pressed={isSaved}
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-colors hover:bg-ink/10 hover:text-ink sm:min-w-0 sm:justify-start sm:px-1 ${
          isSaved ? 'bg-ink/15 text-ink sm:bg-transparent' : 'bg-ink/[0.06] text-ink-soft sm:bg-transparent sm:text-ink-muted sm:hover:bg-ink/5'
        }`}
        title={isSaved ? 'Remove from saved' : 'Save for later'}
        aria-label={isSaved ? `Remove "${title}" from saved` : `Save "${title}" for later`}
      >
        <Bookmark className={`h-4 w-4 shrink-0 ${isSaved ? 'fill-current' : ''}`} />
        <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Save'}</span>
      </button>

      <div className="ml-auto flex shrink-0 items-center">
        <FeedbackActions
          isMore={isMore}
          isLess={isLess}
          onMore={onMore}
          onLess={onLess}
        />
      </div>
    </div>
  );
}
