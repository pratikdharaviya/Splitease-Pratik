export function BrandMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="2" width="16" height="16" rx="3.5" className="fill-accent" />
      <path
        d="M5.5 7.25H14.5"
        className="stroke-accent-fg"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M5.5 12.75H10.5"
        className="stroke-accent-fg"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="13.5" cy="12.75" r="1.25" className="fill-muted" />
    </svg>
  );
}
