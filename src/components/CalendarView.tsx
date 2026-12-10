import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getMonthLabel } from '../lib/dateUtils';
import type { CampusEvent } from '../types/jamboree';

interface CalendarViewProps {
  events: CampusEvent[];
  rsvpedIds: Set<string>;
  onSelectEvent: (event: CampusEvent) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({ events, rsvpedIds, onSelectEvent }: CalendarViewProps) {
  const [cursor, setCursor] = useState({ year: 2026, month: 11 }); // December 2026

  const { days, eventsByDate } = useMemo(() => {
    const firstDayOfMonth = new Date(cursor.year, cursor.month, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();

    const grid: (number | null)[] = [];
    for (let i = 0; i < startWeekday; i += 1) grid.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) grid.push(d);
    while (grid.length % 7 !== 0) grid.push(null);

    const grouped: Record<string, CampusEvent[]> = {};
    for (const evt of events) {
      if (!grouped[evt.dateISO]) grouped[evt.dateISO] = [];
      grouped[evt.dateISO].push(evt);
    }

    return { days: grid, eventsByDate: grouped };
  }, [cursor, events]);

  const goPrevMonth = () => {
    setCursor((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 },
    );
  };

  const goNextMonth = () => {
    setCursor((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 },
    );
  };

  const formatCellISO = (day: number) => {
    const mm = String(cursor.month + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${cursor.year}-${mm}-${dd}`;
  };

  return (
    <section
      aria-label="Monthly campus calendar"
      className="bg-white border border-[#EAE7DF] rounded-3xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#F2EFE8]">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#18181B]">
            {getMonthLabel(cursor.year, cursor.month)}
          </h2>
          <p className="text-sm text-[#52525B] mt-0.5">
            Select any campus event on the calendar to view room details or RSVP.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursor({ year: 2026, month: 11 })}
            className="px-3.5 py-2 rounded-xl border border-[#EAE7DF] text-xs font-semibold text-[#18181B] hover:bg-[#FCFBF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dec 2026
          </button>
          <button
            type="button"
            onClick={() => setCursor({ year: 2027, month: 0 })}
            className="px-3.5 py-2 rounded-xl border border-[#EAE7DF] text-xs font-semibold text-[#18181B] hover:bg-[#FCFBF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Jan 2027
          </button>
          <button
            type="button"
            aria-label="Previous month"
            onClick={goPrevMonth}
            className="w-9 h-9 rounded-xl border border-[#EAE7DF] flex items-center justify-center text-[#18181B] hover:bg-[#FCFBF7] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={goNextMonth}
            className="w-9 h-9 rounded-xl border border-[#EAE7DF] flex items-center justify-center text-[#18181B] hover:bg-[#FCFBF7] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2 mt-5 text-center">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-2 text-xs font-semibold text-[#71717A]">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-7 gap-2 mt-1">
        {days.map((day, index) => {
          if (day === null) {
            return (
              <div
                key={`empty-${index}`}
                className="hidden sm:block min-h-[112px] rounded-2xl bg-[#FCFBF7]/70 border border-[#F4F1E8]"
              />
            );
          }

          const iso = formatCellISO(day);
          const dayEvents = eventsByDate[iso] || [];

          return (
            <div
              key={iso}
              className={`min-h-[96px] sm:min-h-[112px] rounded-2xl border p-2.5 flex flex-col gap-1.5 ${
                dayEvents.length > 0
                  ? 'bg-[#FCFBF7] border-[#E5DEC9]'
                  : 'bg-white border-[#F2EFE8]'
              }`}
            >
              <span className="font-mono tabular-nums text-xs font-semibold text-[#52525B]">
                {day}
              </span>

              <div className="flex flex-col gap-1.5">
                {dayEvents.map((evt) => {
                  const going = rsvpedIds.has(evt.id);
                  const isFull = evt.rsvpCount >= evt.capacity;
                  return (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => onSelectEvent(evt)}
                      className={`text-left w-full rounded-xl px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                        going
                          ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 hover:bg-[#FDE68A]'
                          : 'bg-white text-[#18181B] border border-[#EAE7DF] hover:border-[#D6D0C2]'
                      }`}
                    >
                      <div className="font-semibold truncate">{evt.title}</div>
                      <div className="text-[11px] text-[#71717A] truncate">
                        {evt.category} · {isFull && !going ? 'Event Full' : evt.timeLabel.split('–')[0].trim()}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
