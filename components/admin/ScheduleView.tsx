"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { addDays, formatRange, fromISODate, slotsFor, toISODate } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { BlockReason, ISODate, SlotState } from "@/lib/types";
import { BookingSheet } from "./BookingSheet";
import { Toolbar } from "./Chips";
import { useToast } from "./Toast";
import { REASONS, conflictsFor, fmtDay, reasonLabel, useNow } from "./lib";

interface Sel {
  date: ISODate;
  start: number;
  end: number; // inclusive
}

const short = (h: number) => `${((h + 11) % 12) + 1}${h < 12 || h === 24 ? "a" : "p"}`;
const shortDay = (iso: ISODate) => fromISODate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function ScheduleView() {
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const blocks = useStore((s) => s.blocks);
  const addBlock = useStore((s) => s.addBlock);
  const removeBlock = useStore((s) => s.removeBlock);
  const toast = useToast();
  const now = useNow();
  const today = toISODate(now);

  const [weekStart, setWeekStart] = useState<ISODate>(today);
  const [sel, setSel] = useState<Sel | null>(null);
  const [drag, setDrag] = useState<{ date: ISODate; anchor: number; current: number } | null>(null);
  const [blockId, setBlockId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState<BlockReason>("maintenance");
  const [note, setNote] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const justDragged = useRef(false);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const grid = useMemo(
    () => days.map((d) => slotsFor(settings, d, bookings, blocks, now)),
    [days, settings, bookings, blocks, now],
  );
  const hours = useMemo(
    () => Array.from({ length: settings.closeHour - settings.openHour }, (_, i) => settings.openHour + i),
    [settings.openHour, settings.closeHour],
  );

  const stateAt = (date: ISODate, hour: number): SlotState | undefined =>
    grid[days.indexOf(date)]?.find((s) => s.hour === hour)?.state;
  const selectable = (date: ISODate, hour: number) => {
    const s = stateAt(date, hour);
    return s === "open" || s === "booked";
  };
  const rangeOk = (date: ISODate, a: number, b: number) => {
    for (let h = a; h <= b; h++) if (!selectable(date, h)) return false;
    return true;
  };

  // Mouse drag across one day's cells. Touch uses tap-to-start, tap-to-extend.
  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-cell]");
      if (!cell || cell.dataset.date !== drag.date) return;
      const h = Number(cell.dataset.hour);
      if (h !== drag.current) setDrag({ ...drag, current: h });
    };
    const onUp = () => {
      const a = Math.min(drag.anchor, drag.current);
      const b = Math.max(drag.anchor, drag.current);
      if (a !== b) {
        justDragged.current = true;
        setBlockId(null);
        setSel(rangeOk(drag.date, a, b) ? { date: drag.date, start: a, end: b } : { date: drag.date, start: drag.anchor, end: drag.anchor });
      }
      setDrag(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  });

  function tap(date: ISODate, h: number) {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    const st = stateAt(date, h);
    if (st === "past" || !st) return;
    setConfirmRemove(false);
    if (st === "blocked") {
      setSel(null);
      setBlockId(blocks.find((b) => b.date === date && h >= b.startHour && h < b.startHour + b.hours)?.id ?? null);
      return;
    }
    if (st === "booked" && (!sel || sel.date !== date)) {
      setBlockId(null);
      setOpenId(bookings.find((b) => b.date === date && b.status !== "cancelled" && h >= b.startHour && h < b.startHour + b.hours)?.id ?? null);
      return;
    }
    setBlockId(null);
    if (!sel || sel.date !== date) return setSel({ date, start: h, end: h });
    if (h >= sel.start && h <= sel.end) return setSel(sel.start === sel.end ? null : { date, start: h, end: h });
    const a = Math.min(sel.start, h);
    const b = Math.max(sel.end, h);
    setSel(rangeOk(date, a, b) ? { date, start: a, end: b } : { date, start: h, end: h });
  }

  const preview: Sel | null = drag
    ? { date: drag.date, start: Math.min(drag.anchor, drag.current), end: Math.max(drag.anchor, drag.current) }
    : sel;
  const conflicts = sel ? conflictsFor(bookings, sel.date, sel.start, sel.end - sel.start + 1) : [];
  const block = blockId ? blocks.find((b) => b.id === blockId) : undefined;
  const panelOpen = !!sel || !!block;
  const weekBlocks = blocks.filter((b) => b.date >= days[0] && b.date <= days[6]).length;

  const navBtn =
    "grid size-11 cursor-pointer place-items-center rounded-full bg-paper-2 text-ink transition-[background-color,transform] duration-150 hover:bg-line active:scale-95";

  function clear() {
    setSel(null);
    setBlockId(null);
    setConfirmRemove(false);
  }
  function move(delta: number) {
    clear();
    setWeekStart(addDays(weekStart, delta));
  }

  function commit() {
    if (!sel || conflicts.length) return;
    addBlock({
      date: sel.date,
      startHour: sel.start,
      hours: sel.end - sel.start + 1,
      reason,
      note: note.trim() || undefined,
    });
    toast("Time blocked");
    setNote("");
    clear();
  }

  return (
    <div className={panelOpen ? "pb-72 md:pb-56" : ""}>
      <Toolbar meta={`${shortDay(days[0])} – ${shortDay(days[6])} · ${weekBlocks} ${weekBlocks === 1 ? "block" : "blocks"}`}>
        <button className={navBtn} onClick={() => move(-7)} aria-label="Previous week">
          <ChevronLeft size={20} />
        </button>
        <button
          className={`min-h-11 rounded-full px-4 text-[15px] font-semibold transition-[background-color,color,transform] duration-200 ${weekStart === today ? "cursor-default bg-optic text-ink" : "cursor-pointer bg-ink text-paper active:scale-95"}`}
          onClick={() => {
            if (weekStart === today) return;
            clear();
            setWeekStart(today);
          }}
          aria-current={weekStart === today ? "date" : undefined}
        >
          Today
        </button>
        <button className={navBtn} onClick={() => move(7)} aria-label="Next week">
          <ChevronRight size={20} />
        </button>
      </Toolbar>

      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        <Legend cls="bg-white ring-1 ring-line" label="Open" />
        <Legend cls="bg-court" label="Booked" />
        <Legend cls="adm-hatch bg-paper-2 ring-1 ring-ink/20" label="Blocked" />
        <Legend cls="bg-optic" label="Selected" />
      </div>

      <div className="grid grid-cols-[32px_repeat(7,minmax(0,1fr))] gap-0.5 select-none" role="grid" aria-label="Week schedule">
        <div />
        {days.map((d) => {
          const dt = fromISODate(d);
          return (
            <div
              key={d}
              className={`rounded-lg py-1 text-center leading-tight ${d === today ? "bg-ink text-paper" : "text-muted"}`}
            >
              <span className="block text-[11px] font-semibold uppercase">{dt.toLocaleDateString("en-US", { weekday: "short" })}</span>
              <span className="block font-display text-xl font-semibold">{dt.getDate()}</span>
            </div>
          );
        })}

        {hours.map((h) => (
          <Row key={h}>
            <div className="flex h-11 items-start justify-end pr-1 pt-0.5 text-[11px] font-medium text-muted">{short(h)}</div>
            {days.map((d) => {
              const st = stateAt(d, h) ?? "past";
              const inSel = !!preview && preview.date === d && h >= preview.start && h <= preview.end;
              const bk = st === "booked" ? bookings.find((b) => b.date === d && b.status !== "cancelled" && h >= b.startHour && h < b.startHour + b.hours) : undefined;
              const bl = st === "blocked" ? blocks.find((b) => b.date === d && h >= b.startHour && h < b.startHour + b.hours) : undefined;
              const chosen = bl && bl.id === blockId;
              const cls = inSel
                ? "bg-optic ring-2 ring-inset ring-optic-deep"
                : st === "open"
                  ? "bg-white ring-1 ring-inset ring-line hover:bg-optic/30"
                  : st === "booked"
                    ? "bg-court text-paper"
                    : st === "blocked"
                      ? `adm-hatch bg-paper-2 ring-1 ring-inset ${chosen ? "ring-2 ring-ink" : "ring-ink/20"}`
                      : "bg-line/45 ring-1 ring-inset ring-line";
              return (
                <button
                  key={d}
                  data-cell
                  data-date={d}
                  data-hour={h}
                  disabled={st === "past"}
                  aria-label={`${fmtDay(d)} ${formatRange(h, 1)} ${st}`}
                  onPointerDown={(e) => {
                    if (e.pointerType === "mouse" && e.button === 0 && selectable(d, h)) setDrag({ date: d, anchor: h, current: h });
                  }}
                  onClick={() => tap(d, h)}
                  className={`h-11 min-w-0 cursor-pointer overflow-hidden rounded-md px-0.5 text-[10px] font-semibold leading-none transition-colors duration-100 disabled:cursor-default ${cls}`}
                >
                  {bk && !inSel && h === bk.startHour && <span className="block truncate">{bk.name.split(" ")[0]}</span>}
                  {bl && !inSel && h === bl.startHour && <span className="block truncate text-ink">{reasonLabel(bl.reason)}</span>}
                </button>
              );
            })}
          </Row>
        ))}
      </div>

      {panelOpen && (
        <div className="adm-toast fixed inset-x-3 bottom-[76px] z-20 mx-auto max-w-xl rounded-[var(--radius-card)] bg-white p-4 shadow-2xl ring-1 ring-line md:bottom-4 md:left-[calc(76px+1rem)] md:right-4 md:max-w-xl">
          {sel && (
            <>
              <p className="font-semibold">
                {fmtDay(sel.date)} · {formatRange(sel.start, sel.end - sel.start + 1)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {REASONS.map((r) => (
                  <button
                    key={r.value}
                    aria-pressed={reason === r.value}
                    onClick={() => setReason(r.value)}
                    className={`min-h-11 cursor-pointer rounded-full px-4 text-[15px] font-semibold transition-colors duration-150 ${
                      reason === r.value ? "bg-ink text-paper" : "bg-paper-2 text-ink hover:bg-line"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note (optional)"
                aria-label="Note"
                maxLength={80}
                className="mt-3 min-h-11 w-full rounded-xl bg-paper px-4 text-base ring-1 ring-line outline-none focus:ring-2 focus:ring-optic-deep"
              />
              {conflicts.length > 0 && (
                <div className="mt-3 rounded-xl bg-danger/8 p-3 ring-1 ring-danger/25" role="alert">
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-danger">
                    <TriangleAlert size={17} aria-hidden />
                    Can&apos;t block over {conflicts.length === 1 ? "a booking" : "bookings"}
                  </p>
                  <ul className="mt-1.5">
                    {conflicts.map((c) => (
                      <li key={c.id}>
                        <button
                          onClick={() => setOpenId(c.id)}
                          className="min-h-11 w-full cursor-pointer text-left text-[15px] underline-offset-2 hover:underline"
                        >
                          {c.name} · {formatRange(c.startHour, c.hours)} · {c.ref}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[13px] text-muted">Cancel or move them first, or shrink the range.</p>
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Button variant="ghost" onClick={clear}>
                  Clear
                </Button>
                <Button onClick={commit} disabled={conflicts.length > 0}>
                  Block time
                </Button>
              </div>
            </>
          )}
          {block && !sel && (
            <>
              <p className="font-semibold">
                {reasonLabel(block.reason)} · {fmtDay(block.date)} · {formatRange(block.startHour, block.hours)}
              </p>
              {block.note && <p className="text-[15px] text-muted">{block.note}</p>}
              {confirmRemove ? (
                <div className="adm-rise mt-3 grid grid-cols-2 gap-2.5">
                  <Button variant="ghost" onClick={() => setConfirmRemove(false)}>
                    Keep block
                  </Button>
                  <Button
                    variant="dark"
                    className="!bg-danger"
                    onClick={() => {
                      removeBlock(block.id);
                      toast("Block removed");
                      clear();
                    }}
                  >
                    Yes, remove
                  </Button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <Button variant="ghost" onClick={clear}>
                    Close
                  </Button>
                  <Button variant="danger" onClick={() => setConfirmRemove(true)}>
                    Remove block
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <BookingSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** Fragment-like wrapper so a grid row's children stay direct grid items. */
function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-3.5 rounded-sm ${cls}`} aria-hidden />
      {label}
    </span>
  );
}
