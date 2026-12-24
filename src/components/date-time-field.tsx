"use client";
import { useEffect, useId, useRef, useState } from "react";

// A date and time picker for one car: days with no free time (already
// booked, blocked, or too soon) are greyed out and cannot be chosen, and the
// time list only offers free times. Values use the same "YYYY-MM-DDTHH:mm"
// text as a datetime-local field, in the visitor's local time (Ghana time).
const SLOT_MINUTES = 30;
const pad = (n: number) => String(n).padStart(2, "0");
export const toLocalValue = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parse = (value: string) => {
  const d = new Date(value);
  return value && Number.isFinite(d.getTime()) ? d : null;
};
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();
function slotsOf(day: Date) {
  const out: Date[] = [];
  for (let m = 0; m < 24 * 60; m += SLOT_MINUTES)
    out.push(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, m));
  return out;
}
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function DateTimeField({
  label,
  value,
  onChange,
  allowed,
  disabledText,
  tour,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  // Whether this exact time can be chosen.
  allowed: (time: Date) => boolean;
  // Shown instead of the calendar when nothing can be chosen yet.
  disabledText?: string;
  tour?: string;
}) {
  const id = useId();
  const chosen = parse(value);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Clicking or tapping outside, or pressing Escape, closes the calendar.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const [month, setMonth] = useState(() => {
    const d = chosen ?? new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const freeSlots = (day: Date) => slotsOf(day).filter(allowed);
  // Monday-first grid of the visible month.
  const first = (month.getDay() + 6) % 7;
  const days: (Date | null)[] = [
    ...Array<null>(first).fill(null),
    ...Array.from(
      {
        length: new Date(
          month.getFullYear(),
          month.getMonth() + 1,
          0,
        ).getDate(),
      },
      (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1),
    ),
  ];
  const times = chosen ? freeSlots(chosen) : [];
  if (
    chosen &&
    !times.some((t) => t.getTime() === chosen.getTime()) &&
    allowed(chosen)
  )
    times.push(chosen);
  times.sort((a, b) => a.getTime() - b.getTime());
  const shown = chosen
    ? chosen.toLocaleString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Choose date & time";
  return (
    <div className="dt-field" data-tour={tour} ref={box}>
      <span className="dt-label" id={`${id}-label`}>
        {label}
      </span>
      <button
        type="button"
        className={`dt-button${chosen ? "" : " dt-empty"}`}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span id={`${id}-value`}>{shown}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open &&
        (disabledText ? (
          <p className="field-hint">{disabledText}</p>
        ) : (
          <div className="dt-panel" role="group" aria-label={label}>
            <div className="dt-month">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() - 1, 1),
                  )
                }
              >
                ‹
              </button>
              <strong>
                {month.toLocaleDateString("en-GB", {
                  month: "long",
                  year: "numeric",
                })}
              </strong>
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() + 1, 1),
                  )
                }
              >
                ›
              </button>
            </div>
            <div className="dt-grid">
              {WEEKDAYS.map((w) => (
                <span key={w} className="dt-weekday">
                  {w}
                </span>
              ))}
              {days.map((day, i) => {
                if (!day) return <span key={`b${i}`} />;
                const free = freeSlots(day);
                const off = !free.length;
                const selected = chosen && sameDay(day, chosen);
                return (
                  <button
                    key={day.getDate()}
                    type="button"
                    className={`dt-day${selected ? " dt-selected" : ""}`}
                    disabled={off}
                    aria-pressed={!!selected}
                    aria-label={
                      day.toLocaleDateString("en-GB", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      }) + (off ? ", not available" : "")
                    }
                    onClick={() => {
                      // Keep the chosen time if it is free that day.
                      const keep =
                        chosen &&
                        free.find(
                          (t) =>
                            t.getHours() === chosen.getHours() &&
                            t.getMinutes() === chosen.getMinutes(),
                        );
                      const pick =
                        keep ?? free.find((t) => t.getHours() >= 9) ?? free[0];
                      onChange(toLocalValue(pick));
                    }}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
            {chosen && (
              <label className="dt-time">
                Time
                <select
                  value={toLocalValue(chosen)}
                  onChange={(e) => onChange(e.target.value)}
                >
                  {times.map((t) => (
                    <option key={t.getTime()} value={toLocalValue(t)}>
                      {pad(t.getHours())}:{pad(t.getMinutes())}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="dt-foot">
              <small>Greyed-out days are booked or unavailable.</small>
              <button
                type="button"
                className="button small"
                disabled={!chosen}
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        ))}
    </div>
  );
}
