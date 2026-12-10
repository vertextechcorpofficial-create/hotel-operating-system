"use client";

import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Shared building blocks for HOS mobile pages. Keep them dumb: no fetching here. */

export function MobileSection({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={cn("space-y-2", className)}>
            {(title || action) && (
                <div className="flex items-center justify-between gap-2 px-1">
                    {title ? (
                        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                            <span aria-hidden className="h-3 w-1 rounded-full bg-[hsl(var(--hos-brass))]" />
                            {title}
                        </h2>
                    ) : (
                        <span />
                    )}
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

export function MobileCard({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
    const base = "w-full rounded-3xl border border-border/70 bg-card p-4 text-left shadow-[0_1px_2px_hsl(var(--foreground)/0.04),0_6px_18px_-10px_hsl(var(--foreground)/0.18)] dark:shadow-none";
    if (onClick) {
        return (
            <button type="button" onClick={onClick} className={cn(base, "transition-all hover:border-primary/30 active:scale-[0.99] active:bg-accent/60", className)}>
                {children}
            </button>
        );
    }
    return <div className={cn(base, className)}>{children}</div>;
}

export function MobileStat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
    return (
        <div className="relative min-w-0 overflow-hidden rounded-3xl border border-border/70 bg-card p-3.5 shadow-[0_1px_2px_hsl(var(--foreground)/0.04),0_6px_18px_-10px_hsl(var(--foreground)/0.18)] dark:shadow-none">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-primary/60 to-[hsl(var(--hos-brass))]" />
            <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
            <p className="hos-display mt-1 text-3xl font-bold tabular-nums text-primary">{value}</p>
            {hint ? <p className="truncate text-[11px] text-muted-foreground">{hint}</p> : null}
        </div>
    );
}

export function MobileSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
    return (
        <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
                type="search"
                inputMode="search"
                aria-label={placeholder}
                placeholder={placeholder}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="h-12 rounded-full border-border/80 bg-card pl-10 pr-10 text-base shadow-sm"
            />
            {value ? (
                <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => onChange("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground hover:bg-muted"
                >
                    <X className="h-4 w-4" />
                </button>
            ) : null}
        </div>
    );
}

/** Horizontally scrollable pill filter. Scroll stays inside the row, never the page. */
export function MobileChips<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
    return (
        <div role="radiogroup" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {options.map((o) => {
                const active = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            "h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
                            active
                                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                : "border-border/80 bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                        )}
                    >
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}

export function MobileError({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-3xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive">
            <span className="min-w-0">{message}</span>
            <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0">
                Retry
            </Button>
        </div>
    );
}

export function MobileEmpty({ title, description, icon }: { title: string; description?: string; icon?: ReactNode }) {
    return (
        <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-border bg-card/60 px-6 py-10 text-center">
            {icon ? <div className="text-muted-foreground">{icon}</div> : null}
            <p className="text-sm font-medium">{title}</p>
            {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
    );
}

export function MobileListSkeleton({ rows = 4 }: { rows?: number }) {
    return (
        <div className="space-y-2" aria-busy="true" aria-label="Loading">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-3xl border border-border/60 bg-card" />
            ))}
        </div>
    );
}

export function MobilePageHeading({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
    return (
        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
                <h2 className="hos-display text-[1.7rem] font-bold leading-tight text-foreground">{title}</h2>
                <span aria-hidden className="mt-1.5 block h-1 w-10 rounded-full bg-[hsl(var(--hos-brass))]" />
                {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
        </div>
    );
}

export const php = (n: number) =>
    `₱${(Number.isFinite(n) ? n : 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
