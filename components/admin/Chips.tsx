import type { BookingStatus, PaymentStatus } from "@/lib/types";

const base = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5";

export function PayChip({ status, onDark = false }: { status: PaymentStatus; onDark?: boolean }) {
  const paid = status === "paid";
  const cls = onDark
    ? paid
      ? "bg-optic text-ink"
      : "bg-paper/20 text-paper"
    : paid
      ? "bg-ok text-paper"
      : "bg-paper-2 text-ink ring-1 ring-inset ring-line";
  return <span className={`${base} ${cls}`}>{status === "refunded" ? "Refunded" : paid ? "Paid" : "Unpaid"}</span>;
}

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  confirmed: { label: "Confirmed", cls: "bg-court/10 text-court-deep" },
  completed: { label: "Completed", cls: "bg-ok/15 text-turf-deep" },
  no_show: { label: "No-show", cls: "bg-danger/12 text-danger" },
  cancelled: { label: "Cancelled", cls: "bg-ink/8 text-muted" },
};

export function StatusChip({ status }: { status: BookingStatus }) {
  const s = STATUS[status];
  return <span className={`${base} ${s.cls}`}>{s.label}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-paper-2 ${className}`} />;
}

export function Toolbar({ meta, children }: { meta: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-4 flex min-h-14 items-center justify-between gap-3 bg-paper px-4 py-2 md:-mx-8 md:px-8">
      <p aria-live="polite" className="min-w-0 text-[15px] font-medium leading-tight tabular-nums text-muted">{meta}</p>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}
