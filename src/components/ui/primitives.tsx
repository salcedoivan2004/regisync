"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as SliderPrimitive from "@radix-ui/react-slider";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/* ── Button ─────────────────────────────────────────────── */
const buttonVariants = cva(
  "focus-ring inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[13px] font-medium transition-[background,color,box-shadow,transform] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--ink)] text-[var(--bg)] shadow-[0_1px_0_rgba(255,255,255,0.15)_inset,0_6px_16px_-6px_rgba(0,0,0,0.4)] hover:bg-[color-mix(in_oklab,var(--ink)_88%,var(--accent))]",
        accent:
          "bg-accent text-accent-ink shadow-[0_1px_0_rgba(255,255,255,0.2)_inset,0_6px_18px_-6px_var(--accent)] hover:brightness-110",
        glass: "glass text-ink hover:bg-glass-strong",
        ghost: "text-ink-2 hover:bg-[color-mix(in_oklab,var(--ink)_6%,transparent)] hover:text-ink",
        outline: "border border-line-strong text-ink hover:bg-[color-mix(in_oklab,var(--ink)_5%,transparent)]",
        danger: "bg-rose-soft text-rose hover:bg-rose hover:text-white",
        success: "bg-sage text-white hover:brightness-110",
      },
      size: {
        sm: "h-8 px-3 text-[12.5px]",
        md: "h-9 px-4",
        lg: "h-11 px-5 text-sm",
        icon: "h-9 w-9",
        "icon-sm": "h-8 w-8",
      },
    },
    defaultVariants: { variant: "glass", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, ...props }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
));
Button.displayName = "Button";

/* ── Panel (glass card) ─────────────────────────────────── */
export function Panel({
  className,
  strong,
  as: Comp = "section",
  ...props
}: React.HTMLAttributes<HTMLElement> & { strong?: boolean; as?: React.ElementType }) {
  return <Comp className={cn(strong ? "glass-strong" : "glass", "rounded-2xl", className)} {...props} />;
}

export function PanelHeader({
  eyebrow,
  title,
  action,
  className,
  children,
}: {
  eyebrow?: string;
  title?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-4", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        {title && <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>}
        {children}
      </div>
      {action && <div className="flex shrink-0 items-center gap-1.5">{action}</div>}
    </div>
  );
}

/* ── Badge ──────────────────────────────────────────────── */
const toneClass = {
  neutral: "bg-[color-mix(in_oklab,var(--ink)_7%,transparent)] text-ink-2",
  accent: "bg-accent-soft text-accent",
  success: "bg-sage-soft text-sage",
  warning: "bg-amber-soft text-amber",
  danger: "bg-rose-soft text-rose",
  info: "bg-azure-soft text-azure",
  plum: "bg-[color-mix(in_oklab,var(--plum)_14%,transparent)] text-plum",
} as const;
export type Tone = keyof typeof toneClass;

export function Badge({ tone = "neutral", className, dot, children }: { tone?: Tone; className?: string; dot?: boolean; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-medium", toneClass[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/* ── Inputs ─────────────────────────────────────────────── */
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "focus-ring h-9 w-full rounded-xl border border-line bg-glass-strong px-3 text-[13px] text-ink placeholder:text-ink-4 transition-colors focus:border-line-strong",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn("focus-ring min-h-[72px] w-full rounded-xl border border-line bg-glass-strong px-3 py-2 text-[13px] text-ink placeholder:text-ink-4", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "focus-ring h-9 cursor-pointer appearance-none rounded-xl border border-line bg-glass-strong bg-[length:10px] bg-[right_10px_center] bg-no-repeat pl-3 pr-7 text-[13px] text-ink",
        className,
      )}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'><path d='M1 1l4 4 4-4' stroke='%23888' fill='none' stroke-width='1.4'/></svg>\")",
      }}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-[12px] font-medium text-ink-2", className)} {...props} />;
}

/* ── Segmented control ─────────────────────────────────── */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "md",
  layoutId,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  className?: string;
  size?: "sm" | "md";
  layoutId: string;
}) {
  return (
    <div role="tablist" className={cn("glass-inset inline-flex rounded-xl p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "focus-ring relative rounded-[10px] font-medium transition-colors",
              size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[12.5px]",
              active ? "text-ink" : "text-ink-3 hover:text-ink-2",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-[10px] bg-glass-solid shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Tabs ───────────────────────────────────────────────── */
export const Tabs = TabsPrimitive.Root;
export function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn("glass-inset inline-flex flex-wrap gap-0.5 rounded-xl p-0.5", className)} {...props} />;
}
export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "focus-ring inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-medium text-ink-3 transition-all hover:text-ink-2 data-[state=active]:bg-glass-solid data-[state=active]:text-ink data-[state=active]:shadow-[0_1px_3px_rgba(0,0,0,0.12)]",
        className,
      )}
      {...props}
    />
  );
}
export const TabsContent = TabsPrimitive.Content;

/* ── Slider ─────────────────────────────────────────────── */
export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  format = (v) => String(v),
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  label: string;
  format?: (v: number) => string;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-[12px] text-ink-2">{label}</span>
        <span className="tnum font-mono text-[12px] text-ink">{format(value)}</span>
      </div>
      <SliderPrimitive.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(v) => onChange(v[0])}
        className="relative flex h-4 w-full touch-none select-none items-center"
        aria-label={label}
      >
        <SliderPrimitive.Track className="relative h-[3px] grow overflow-hidden rounded-full bg-line-strong">
          <SliderPrimitive.Range className="absolute h-full bg-ink" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb className="focus-ring block h-4 w-4 rounded-full border border-line-strong bg-glass-solid shadow-[0_2px_6px_rgba(0,0,0,0.25)] transition-transform hover:scale-110" />
      </SliderPrimitive.Root>
    </div>
  );
}

/* ── Switch ─────────────────────────────────────────────── */
export function Switch({ checked, onCheckedChange, label, id }: { checked: boolean; onCheckedChange: (v: boolean) => void; label?: string; id?: string }) {
  return (
    <SwitchPrimitive.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={label}
      className="focus-ring relative h-5 w-9 shrink-0 cursor-pointer rounded-full bg-line-strong transition-colors data-[state=checked]:bg-sage"
    >
      <SwitchPrimitive.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" />
    </SwitchPrimitive.Root>
  );
}

/* ── Tooltip ────────────────────────────────────────────── */
export function Tip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <TooltipPrimitive.Root delayDuration={250}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className="z-[100] max-w-[260px] rounded-lg bg-[var(--ink)] px-2.5 py-1.5 text-[11.5px] leading-snug text-[var(--bg)] shadow-lg"
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
export const TooltipProvider = TooltipPrimitive.Provider;

/* ── Misc ───────────────────────────────────────────────── */
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line-strong bg-glass-solid px-1 font-mono text-[10.5px] text-ink-3", className)}>
      {children}
    </kbd>
  );
}

export function Progress({ value, tone = "ink", className }: { value: number; tone?: "ink" | "accent" | "sage" | "amber" | "rose"; className?: string }) {
  const color = { ink: "var(--ink)", accent: "var(--accent)", sage: "var(--sage)", amber: "var(--amber)", rose: "var(--rose)" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-line", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={false}
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ type: "spring", stiffness: 140, damping: 24 }}
      />
    </div>
  );
}

export function EmptyState({ icon, title, body, action, className }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      {icon && <div className="glass-inset mb-3 grid h-11 w-11 place-items-center rounded-2xl text-ink-3">{icon}</div>}
      <div className="text-[13.5px] font-medium text-ink">{title}</div>
      {body && <p className="mt-1 max-w-[320px] text-[12.5px] leading-relaxed text-ink-3">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, className }: { label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="eyebrow">{label}</div>
      <div className="tnum mt-1 text-[22px] font-semibold tracking-[-0.02em] text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] text-ink-3">{sub}</div>}
    </div>
  );
}

export function SyntheticNote({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <p className={cn("text-[11px] leading-relaxed text-ink-3", className)}>
      <span className="mr-1 rounded bg-amber-soft px-1 py-px font-semibold uppercase tracking-wider text-amber">Synthetic</span>
      {children ?? "Values are generated demonstration data, not actual university records or research findings."}
    </p>
  );
}
