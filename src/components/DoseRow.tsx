import { DIGEST_DOSES } from '../../lib/digestDose';

// The three reading doses, as one row of buttons. It is used by the edition sheet and by the
// Settings page, so it lives on its own rather than being copied into both.
export function DoseRow({
  ariaLabel,
  itemCount,
  onPick,
}: {
  ariaLabel: string;
  itemCount: number;
  onPick: (count: number) => void;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="grid grid-cols-3 gap-2">
      {DIGEST_DOSES.map((dose) => {
        const selected = itemCount === dose.count;
        return (
          <button
            key={dose.count}
            type="button"
            onClick={() => onPick(dose.count)}
            aria-pressed={selected}
            aria-label={`${dose.label} — ${dose.count} stories, ${dose.hint}`}
            className={`min-h-[68px] rounded-xl px-2 py-2.5 text-center transition ${
              selected ? 'bg-ink text-paper' : 'border border-line-strong text-ink-muted hover:text-ink'
            }`}
          >
            {/* No wrap: this row is narrower in Settings, where "Standard" broke in two. */}
            <span className="block whitespace-nowrap text-[10px] font-semibold leading-none">{dose.label}</span>
            <span className="mt-1 block text-lg font-semibold leading-none">{dose.count}</span>
            <span className={`mt-1 block text-[10px] leading-none ${selected ? 'text-line-strong' : 'text-ink-muted'}`}>{dose.hint}</span>
          </button>
        );
      })}
    </div>
  );
}
