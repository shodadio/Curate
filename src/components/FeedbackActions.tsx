import React from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';

interface FeedbackActionsProps {
  isMore: boolean;
  isLess: boolean;
  onMore: () => void;
  onLess: () => void;
  // The reader draws its own reading surface, so its buttons follow the theme rather than
  // the app's dark chrome.
  tone?: 'default' | 'reader';
}

export function FeedbackActions({ isMore, isLess, onMore, onLess, tone = 'default' }: FeedbackActionsProps) {
  const onReader = tone === 'reader';
  // Ink marks, not boxed controls: the 44px area is for the finger, the 16px thumb is what
  // the eye reads, so the vote sits beside Save instead of forming a second row of buttons.
  const stateClasses = (selected: boolean) => onReader
    ? selected ? 'reader-feedback-on' : 'reader-dim-button'
    : selected ? 'bg-ink/[0.08] text-ink' : 'text-ink-muted hover:bg-ink/[0.06] hover:text-ink';
  const iconClass = (selected: boolean) => `h-4 w-4 ${selected ? 'fill-current' : ''}`;

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={event => { event.stopPropagation(); onMore(); }}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${stateClasses(isMore)}`}
        data-sentiment={onReader ? 'more' : undefined}
        title={isMore ? 'More like this, selected' : 'More like this'}
        aria-label={isMore ? 'More like this, selected' : 'More like this'}
        aria-pressed={isMore}
      >
        <ThumbsUp className={iconClass(isMore)} />
      </button>
      <button
        type="button"
        onClick={event => { event.stopPropagation(); onLess(); }}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
          onReader ? stateClasses(isLess) : `${stateClasses(isLess)} hover:text-amber`
        }`}
        data-sentiment={onReader ? 'less' : undefined}
        title={isLess ? 'Less like this, selected' : 'Less like this'}
        aria-label={isLess ? 'Less like this, selected' : 'Less like this'}
        aria-pressed={isLess}
      >
        <ThumbsDown className={iconClass(isLess)} />
      </button>
    </div>
  );
}
