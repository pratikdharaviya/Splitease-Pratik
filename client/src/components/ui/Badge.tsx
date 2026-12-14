import type { ReactNode } from 'react';

type BadgeTone = 'neutral' | 'positive' | 'negative';

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: 'border-border bg-canvas text-muted',
  positive: 'border-green-200 bg-green-50/60 text-positive',
  negative: 'border-red-200 bg-red-50/60 text-negative',
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${TONE_CLASS[tone]}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted">{description}</p>
      {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
    </div>
  );
}
