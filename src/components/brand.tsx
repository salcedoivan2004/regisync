import { cn } from "@/lib/utils";

/** REGISYNC mark: two interlocking document sheets forming a sync loop. */
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--ink)" />
      <path d="M10 9.5h8.5l3.5 3.5v6" stroke="var(--bg)" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 22.5h-8.5L10 19v-6" stroke="var(--accent)" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="22" cy="19" r="1.6" fill="var(--bg)" />
      <circle cx="10" cy="13" r="1.6" fill="var(--accent)" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-0.5", className)}>
      <span className="text-[15px] font-semibold tracking-[0.18em] text-ink">REGI</span>
      <span className="display text-[19px] italic leading-none text-accent">sync</span>
    </span>
  );
}
