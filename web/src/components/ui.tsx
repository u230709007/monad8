"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ExternalLink, Loader2 } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-2xl border border-line bg-white", className)}>{children}</div>;
}

type Variant = "primary" | "secondary" | "ghost" | "brand" | "danger" | "success";
const variants: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-ink/85 disabled:bg-ink/40",
  brand: "bg-brand text-white hover:bg-brand-strong disabled:bg-brand/40",
  secondary: "bg-white text-ink border border-line hover:bg-canvas disabled:text-muted",
  ghost: "text-muted hover:text-ink hover:bg-canvas",
  danger: "bg-white text-red-600 border border-red-200 hover:bg-red-50",
  success: "bg-money text-white hover:bg-[#3f8464] disabled:bg-money/40",
};

export function Button({
  variant = "primary",
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cx(
        "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed",
        variants[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

const tones = {
  gray: "bg-canvas text-muted border-line",
  brand: "bg-brand-soft text-brand border-[#d6e0ec]",
  green: "bg-money-soft text-money border-[#cfe5d9]",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  red: "bg-red-50 text-red-600 border-red-200",
};

export function Badge({ tone = "gray", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function TxLink({ hash, explorer }: { hash: string | null; explorer: string | null }) {
  if (!hash) return <span className="text-muted">—</span>;
  const label = `${hash.slice(0, 8)}…${hash.slice(-4)}`;
  if (!explorer) return <span className="font-mono text-xs text-muted" title={hash}>{label}</span>;
  return (
    <a
      href={`${explorer.replace(/\/$/, "")}/tx/${hash}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs text-brand hover:underline"
    >
      {label}
      <ExternalLink className="size-3" />
    </a>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [keyof typeof tones, string]> = {
    confirmed: ["green", "Confirmed"],
    processing: ["amber", "Processing"],
    failed: ["red", "Failed"],
    approved: ["green", "Approved"],
    rejected: ["red", "Rejected"],
    pending_review: ["amber", "In review"],
  };
  const [tone, label] = map[status] ?? ["gray", status];
  return <Badge tone={tone}>{label}</Badge>;
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16 text-muted">
      <Loader2 className="size-5 animate-spin" />
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{children}</p>;
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="grid size-8 place-items-center rounded-lg bg-ink text-white">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M4 18V6l8 8 8-8v12" />
        </svg>
      </div>
      {!compact && <span className="text-[17px] font-semibold tracking-tight">monalyst</span>}
    </div>
  );
}

export function timeAgo(sqlDate: string): string {
  const d = new Date(sqlDate.replace(" ", "T") + "Z");
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
