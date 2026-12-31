"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CalendarOff, ChevronLeft, ChevronRight, Lock, Star, TriangleAlert, Wrench } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { addDays, formatRange, fromISODate, slotsFor, toISODate } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { Block, BlockReason, ISODate, SlotState } from "@/lib/types";
import { BookingSheet } from "./BookingSheet";
import { Toolbar } from "./Chips";
import { useToast } from "./Toast";
import { REASONS, blockCovers, conflictsFor, fmtDay, reasonLabel, useNow } from "./lib";

interface Sel {
  date: ISODate;
  start: number;
  end: number; // inclusive
}

const CELL = 46; // px per hour
const COLS = "grid grid-cols-[32px_repeat(7,minmax(0,1fr))] gap-x-0.5";
const ICONS = { maintenance: Wrench, event: Star, private: Lock, closed: CalendarOff };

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
  const [cursor, setCursor] = useState<{ col: number; hour: number } | null>(null);
  const justDragged = useRef(false);
  const keyAnchor = useRef<number | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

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
  const bookingAt = (date: ISODate, h: number) =>
    bookings.find((b) => b.date === date && b.status !== "cancelled" && h >= b.startHour && h < b.startHour + b.hours);
  const blockAt = (date: ISODate, h: number) => blocks.find((b) => blockCovers(b, date, h));

  // Mouse drag down one day. Touch uses tap-to-start, tap-to-extend, so swipes still scroll the page.
  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-cell]");
      if (!cell) return;
      const target = Number(cell.dataset.hour);
      const step = target > drag.anchor ? 1 : -1;
      let h = drag.anchor; // stop at the first hour that can't be taken
      while (h !== target && selectable(drag.date, h + step)) h += step;
      if (h !== drag.current) {
        setSel(null);
        setBlockId(null);
        setDrag({ ...drag, current: h });
      }
    };
    const onUp = () => {
      if (drag.anchor !== drag.current) {
        justDragged.current = true;
        setBlockId(null);
        setSel({ date: drag.date, start: Math.min(drag.anchor, drag.current), end: Math.max(drag.anchor, drag.current) });
      }
      setDrag(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  });

  function tap(date: ISODate, h: number, el: HTMLElement) {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    const st = stateAt(date, h);
    if (st === "past" || !st) return;
    // once the panel is up, keep the tapped hour clear of it
    requestAnimationFrame(() => el.isConnected && el.scrollIntoView({ block: "nearest" }));
    if (st === "blocked") {
      setSel(null);
      setBlockId(blockAt(date, h)?.id ?? null);
      return;
    }
    if (st === "booked" && (!sel || sel.date !== date)) {
      setBlockId(null);
      el.focus({ preventScroll: true });
      setOpenId(bookingAt(date, h)?.id ?? null);
      return;
    }
    setBlockId(null);
    if (!sel || sel.date !== date) return setSel({ date, start: h, end: h });
    if (h >= sel.start && h <= sel.end) return setSel(sel.start === sel.end ? null : { date, start: h, end: h });
    const a = Math.min(sel.start, h);
    const b = Math.max(sel.end, h);
    setSel(rangeOk(date, a, b) ? { date, start: a, end: b } : { date, start: h, end: h });
  }

  const first = grid[0]?.find((s) => s.state !== "past")?.hour ?? settings.openHour;
  const cur = cursor && hours.includes(cursor.hour) ? cursor : { col: 0, hour: first };
  const cellEl = (col: number, hour: number) =>
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${days[col]}"][data-hour="${hour}"]`);

  // One tab stop for the whole grid: arrows move, Shift+Up/Down stretches a range, Enter taps.
  function onKey(e: KeyboardEvent, col: number, hour: number) {
    justDragged.current = false;
    let c = col;
    let h = hour;
    if (e.key === "ArrowLeft") c--;
    else if (e.key === "ArrowRight") c++;
    else if (e.key === "ArrowUp") h--;
    else if (e.key === "ArrowDown") h++;
    else if (e.key === "Home") c = 0;
    else if (e.key === "End") c = 6;
    else return;
    e.preventDefault();
    if (c < 0 || c > 6 || h < hours[0] || h > hours[hours.length - 1]) return;
    if (e.shiftKey && c === col) {
      const date = days[col];
      const anchor = keyAnchor.current ?? hour;
      if (!rangeOk(date, Math.min(anchor, h), Math.max(anchor, h))) return;
      keyAnchor.current = anchor;
      setBlockId(null);
      setSel({ date, start: Math.min(anchor, h), end: Math.max(anchor, h) });
    } else keyAnchor.current = null;
    setCursor({ col: c, hour: h });
    cellEl(c, h)?.focus();
  }

  const preview: Sel | null = drag
    ? { date: drag.date, start: Math.min(drag.anchor, drag.current), end: Math.max(drag.anchor, drag.current) }
    : sel;
  const conflicts = sel ? conflictsFor(bookings, sel.date, sel.start, sel.end - sel.start + 1) : [];
  const block = blockId ? blocks.find((b) => b.id === blockId) : undefined;
  const panelOpen = !drag && (!!sel || !!block);
  const weekBlocks = blocks.filter((b) => b.date >= days[0] && b.date <= days[6]).length;

  /** What a cell belongs to. Neighbours with the same key are drawn as one shape. */
  const keyAt = (date: ISODate, h: number): string => {
    if (preview && preview.date === date && h >= preview.start && h <= preview.end) return "sel";
    const st = stateAt(date, h);
    if (st === "booked") return `bk:${bookingAt(date, h)?.id}`;
    if (st === "blocked") return `bl:${blockAt(date, h)?.id}`;
    return "";
  };

  const navBtn =
    "grid size-11 cursor-pointer place-items-center rounded-full bg-paper-2 text-ink transition-[background-color,transform] duration-150 hover:bg-line active:scale-95";

  function clear() {
    setSel(null);
    setBlockId(null);
    keyAnchor.current = null;
  }
  /** The panel is going away: put focus back on the grid. */
  function close() {
    clear();
    cellEl(cur.col, cur.hour)?.focus({ preventScroll: true });
  }
  function goTo(date: ISODate) {
    clear();
    setCursor(null);
    setWeekStart(date);
  }

  useEffect(() => {
    if (openId || !(sel || blockId)) return;
    const onEsc = (e: globalThis.KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  });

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
    close();
  }

  function remove(b: Block) {
    removeBlock(b.id);
    close();
    toast("Block removed", {
      action: {
        label: "Undo",
        onClick: () => {
          // move focus off the toast before it leaves, or the pile stays "being read" and never times out
          (cellEl(cur.col, cur.hour) ?? document.getElementById("main"))?.focus({ preventScroll: true });
          const s = useStore.getState();
          const taken =
            conflictsFor(s.bookings, b.date, b.startHour, b.hours).length > 0 ||
            s.blocks.some((o) => o.date === b.date && o.startHour < b.startHour + b.hours && b.startHour < o.startHour + o.hours);
          if (taken) return toast("Time taken since. Block not restored.", "error");
          addBlock({ date: b.date, startHour: b.startHour, hours: b.hours, reason: b.reason, note: b.note });
        },
      },
    });
  }

  return (
    <div className={panelOpen ? "pb-96 md:pb-64" : ""}>
      <h1 className="sr-only">Schedule</h1>
      <Toolbar
        meta={
          preview ? (
            <span data-range className="block text-ink">
              <span className="block">{fmtDay(preview.date)}</span>
              <span className="block whitespace-nowrap font-semibold">
                {/* whole hours: drop the zeros so it stays on one line at 320px */}
                {formatRange(preview.start, preview.end - preview.start + 1).replaceAll(":00", "")}
              </span>
            </span>
          ) : (
            `${shortDay(days[0])} – ${shortDay(days[6])} · ${weekBlocks} ${weekBlocks === 1 ? "block" : "blocks"}`
          )
        }
      >
        <button type="button" className={navBtn} onClick={() => goTo(addDays(weekStart, -7))} aria-label="Previous week">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <button
          type="button"
          className={`min-h-11 rounded-full px-4 text-[15px] font-semibold transition-[background-color,color,transform] duration-200 ${weekStart === today ? "cursor-default bg-optic text-ink" : "cursor-pointer bg-ink text-paper active:scale-95"}`}
          onClick={() => weekStart !== today && goTo(today)}
          aria-current={weekStart === today ? "date" : undefined}
        >
          Today
        </button>
        <button type="button" className={navBtn} onClick={() => goTo(addDays(weekStart, 7))} aria-label="Next week">
          <ChevronRight size={20} aria-hidden />
        </button>
      </Toolbar>

      <div className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        <Legend cls="bg-white ring-1 ring-line" label="Open" />
        <Legend cls="bg-court" label="Booked" />
        <Legend cls="adm-hatch bg-paper-2 ring-1 ring-ink/20" label="Blocked" />
        <Legend cls="bg-optic" label="Selected" />
      </div>

      <div ref={gridRef} role="grid" aria-label="Week schedule" aria-multiselectable="true" className="select-none">
        {/* sits just under the toolbar, which is 60px tall */}
        <div role="row" className={`${COLS} sticky top-[60px] z-10 bg-paper py-1`}>
          <div role="columnheader">
            <span className="sr-only">Time</span>
          </div>
          {days.map((d) => {
            const dt = fromISODate(d);
            return (
              <div
                key={d}
                role="columnheader"
                aria-label={fmtDay(d)}
                className={`rounded-lg py-1 text-center leading-tight ${d === today ? "bg-ink text-paper" : "text-muted"}`}
              >
                <span className="block text-[11px] font-semibold uppercase">{dt.toLocaleDateString("en-US", { weekday: "short" })}</span>
                <span className="block font-display text-xl font-semibold">{dt.getDate()}</span>
              </div>
            );
          })}
        </div>

        {hours.map((h) => (
          <div role="row" key={h} className={COLS}>
            <div role="rowheader" className="flex items-start justify-end pr-1 pt-0.5 text-[11px] font-medium tabular-nums text-muted" style={{ height: CELL }}>
              {short(h)}
            </div>
            {days.map((d, col) => {
              const st = stateAt(d, h) ?? "past";
              const key = keyAt(d, h);
              // the first cell of a run draws the whole shape over the cells below it
              const starts = !!key && (h === hours[0] || keyAt(d, h - 1) !== key);
              let span = 0;
              if (starts) while (h + span <= hours[hours.length - 1] && keyAt(d, h + span) === key) span++;
              const bk = st === "booked" ? bookingAt(d, h) : undefined;
              const bl = st === "blocked" ? blockAt(d, h) : undefined;
              const what = bk ? `booked, ${bk.name}` : bl ? `blocked, ${reasonLabel(bl.reason)}` : st;
              return (
                <div role="gridcell" key={d} aria-selected={key === "sel"} className="relative min-w-0" style={{ height: CELL }}>
                  {!key && (
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute inset-x-0 inset-y-px rounded-md ring-1 ring-inset ring-line ${st === "open" ? "bg-white" : "bg-line/45"}`}
                    />
                  )}
                  {starts && (
                    <Shape
                      span={span}
                      sel={key === "sel" ? preview : null}
                      conflicts={key === "sel" && preview ? conflictsFor(bookings, d, preview.start, span) : []}
                      name={bk?.name}
                      reason={bl?.reason}
                      marked={(!!bk && bk.id === openId) || (!!bl && bl.id === blockId)}
                    />
                  )}
                  <button
                    type="button"
                    data-cell
                    data-date={d}
                    data-hour={h}
                    tabIndex={cur.col === col && cur.hour === h ? 0 : -1}
                    aria-disabled={st === "past" || undefined}
                    aria-label={`${fmtDay(d)} ${formatRange(h, 1)} ${what}`}
                    onFocus={() => setCursor({ col, hour: h })}
                    onKeyDown={(e) => onKey(e, col, h)}
                    onPointerDown={(e) => {
                      justDragged.current = false;
                      keyAnchor.current = null;
                      if (e.pointerType !== "touch" && e.button === 0 && selectable(d, h)) setDrag({ date: d, anchor: h, current: h });
                    }}
                    onClick={(e) => tap(d, h, e.currentTarget)}
                    className={`relative block size-full scroll-mb-96 scroll-mt-32 touch-manipulation rounded-md transition-colors duration-100 md:scroll-mb-64 ${
                      st === "past" ? "cursor-default" : `cursor-pointer ${key ? "" : "hover:bg-optic/35"}`
                    }`}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {panelOpen && (
        <section
          data-bottom-bar
          aria-label={sel ? "Block time" : "Block details"}
          className="adm-toast fixed inset-x-3 bottom-[76px] z-20 mx-auto max-w-xl rounded-[var(--radius-card)] bg-white p-4 shadow-2xl ring-1 ring-line md:bottom-4 md:left-[calc(76px+1rem)] md:right-4"
        >
          {sel && (
            <>
              <h2 className="font-semibold tabular-nums">
                {fmtDay(sel.date)} · {formatRange(sel.start, sel.end - sel.start + 1)}
              </h2>
              <div role="group" aria-label="Reason" className="mt-3 flex flex-wrap gap-2">
                {REASONS.map((r) => (
                  <button
                    type="button"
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
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  commit();
                }}
                placeholder="Note (optional)"
                aria-label="Note"
                maxLength={80}
                className="mt-3 min-h-11 w-full rounded-xl bg-paper px-4 text-base ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-court"
              />
              {conflicts.length > 0 && (
                <div className="mt-3 max-h-36 overflow-y-auto rounded-xl bg-danger/8 px-3 pt-2 ring-1 ring-danger/25" role="alert">
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                    <TriangleAlert size={17} className="text-danger" aria-hidden />
                    Can&apos;t block over {conflicts.length === 1 ? "a booking" : "bookings"}
                  </p>
                  <ul>
                    {conflicts.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.focus();
                            setOpenId(c.id);
                          }}
                          className="min-h-11 w-full cursor-pointer text-left text-[15px] underline underline-offset-2"
                        >
                          {c.name} · {formatRange(c.startHour, c.hours)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Button variant="ghost" onClick={close}>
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
              <h2 className="font-semibold tabular-nums">
                {reasonLabel(block.reason)} · {fmtDay(block.date)} · {formatRange(block.startHour, block.hours)}
              </h2>
              {block.note && <p className="text-[15px] text-muted">{block.note}</p>}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Button variant="ghost" onClick={close}>
                  Close
                </Button>
                <Button variant="danger" onClick={() => remove(block)}>
                  Remove block
                </Button>
              </div>
            </>
          )}
        </section>
      )}

      <BookingSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

/**
 * A booking, block or selection as one piece. It never takes pointer events: the hour buttons above it do.
 * Narrow phone columns turn long labels on their side; a one-hour block shows its reason as a mark.
 */
function Shape({
  span,
  sel,
  conflicts,
  name,
  reason,
  marked,
}: {
  span: number;
  sel: Sel | null;
  conflicts: { id: string; name: string; startHour: number; hours: number }[];
  name?: string;
  reason?: BlockReason;
  marked: boolean;
}) {
  const tall = span > 1;
  const Icon = reason ? ICONS[reason] : null;
  const cls = sel
    ? "bg-optic text-ink ring-2 ring-inset ring-optic-deep"
    : reason
      ? "adm-hatch bg-paper-2 text-ink ring-1 ring-inset ring-ink/25"
      : "bg-court text-paper";
  const side = tall ? "max-md:rotate-180 max-md:whitespace-nowrap max-md:[writing-mode:vertical-rl]" : "";
  return (
    <span
      aria-hidden
      data-shape={sel ? "sel" : reason ? "block" : "booking"}
      className={`pointer-events-none absolute inset-x-0 top-px flex items-center justify-center overflow-hidden rounded-md text-center text-[11px] font-semibold leading-tight md:items-start md:pt-1.5 ${cls} ${
        marked ? "outline-3 -outline-offset-3 outline-optic" : ""
      }`}
      style={{ height: span * CELL - 2 }}
    >
      {sel ? (
        <>
          {conflicts.map((c) => {
            const from = Math.max(c.startHour, sel.start);
            const to = Math.min(c.startHour + c.hours, sel.end + 1);
            // leave room for the start and end times at the two ends of the selection
            const above = from === sel.start ? 15 : 3;
            const below = to === sel.end + 1 ? 17 : 5;
            return (
              <span
                key={c.id}
                className="absolute inset-x-1 flex items-center justify-center overflow-hidden rounded bg-court text-[10px] text-paper"
                style={{ top: (from - sel.start) * CELL + above, height: (to - from) * CELL - above - below }}
              >
                <span className="truncate px-0.5">{c.name.split(" ")[0]}</span>
              </span>
            );
          })}
          <span className="absolute inset-x-0 top-0.5 tabular-nums">{short(sel.start)}</span>
          <span className="absolute inset-x-0 bottom-0.5 tabular-nums">{short(sel.end + 1)}</span>
        </>
      ) : reason ? (
        <>
          {!tall && Icon && <Icon size={16} className="md:hidden" />}
          <span className={`max-h-full px-0.5 md:truncate ${tall ? side : "max-md:hidden"}`}>{reasonLabel(reason)}</span>
        </>
      ) : (
        <span className={`max-h-full px-0.5 md:truncate ${tall ? side : "w-full truncate"}`}>{tall ? name : name?.split(" ")[0]}</span>
      )}
    </span>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-3.5 rounded-sm ${cls}`} aria-hidden />
      {label}
    </span>
  );
}
