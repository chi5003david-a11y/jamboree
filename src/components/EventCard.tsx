import { Check, MapPin, Calendar as CalendarIcon, ArrowUpRight } from 'lucide-react';
import { formatCardDate } from '../lib/dateUtils';
import type { CampusEvent } from '../types/jamboree';
import { EventMedia } from './EventMedia';

interface EventCardProps {
  event: CampusEvent;
  isRegistered: boolean;
  isBusy: boolean;
  onSelect: (event: CampusEvent) => void;
  onRegisterClick: (event: CampusEvent) => void;
}

const CATEGORY_TEXT_COLOR: Record<CampusEvent['category'], string> = {
  Competitions: 'text-[#B45309]',
  Arts: 'text-[#9D174D]',
  Sports: 'text-[#047857]',
  Clubs: 'text-[#1D4ED8]',
  Academic: 'text-[#4338CA]',
};

export function EventCard({
  event,
  isRegistered,
  isBusy,
  onSelect,
  onRegisterClick,
}: EventCardProps) {
  const spotsLeft = Math.max(0, event.capacity - event.rsvpCount);

  return (
    <article className="group bg-white border border-[#EAE7DF] rounded-3xl p-3 flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D6D0C2] hover:shadow-[0_16px_36px_-14px_rgba(24,24,27,0.12)]">
      <button
        type="button"
        onClick={() => onSelect(event)}
        className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded-[14px] cursor-pointer"
      >
        <div className="aspect-[4/3] w-full overflow-hidden rounded-[14px] bg-[#F4F1E8]">
          <EventMedia
            imageKey={event.imageKey}
            category={event.category}
            title={event.title}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
      </button>

      <div className="px-2 pt-4 pb-2 flex-1 flex flex-col justify-between">
        <div>
          {/* Clean unboxed metadata row — zero pills */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#52525B]">
            <span className={`font-semibold ${CATEGORY_TEXT_COLOR[event.category]}`}>
              {event.category}
            </span>
            <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
            <span className="font-mono tabular-nums text-[#3F3F46] inline-flex items-center gap-1">
              <CalendarIcon className="w-3.5 h-3.5 text-[#71717A]" aria-hidden="true" />
              {formatCardDate(event.dateISO)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(event)}
            className="mt-2 text-left block w-full focus-visible:outline-none focus-visible:underline cursor-pointer"
          >
            <h3 className="font-display text-lg font-bold text-[#18181B] leading-snug group-hover:text-[#B45309] transition-colors line-clamp-2">
              {event.title}
            </h3>
          </button>

          <p className="mt-1.5 text-xs font-medium text-[#52525B] inline-flex items-center gap-1.5 max-w-full">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
            <span className="truncate">{event.location}</span>
          </p>

          <p className="mt-2.5 text-sm text-[#52525B] leading-relaxed line-clamp-2">
            {event.shortDescription}
          </p>
        </div>

        <div className="mt-4 pt-3 border-t border-[#F2EFE8] flex items-center justify-between gap-3">
          <div className="text-xs text-[#71717A] font-mono tabular-nums whitespace-nowrap">
            {event.rsvpCount} registered · {spotsLeft} {spotsLeft === 1 ? 'spot' : 'spots'} left
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || (!isRegistered && spotsLeft === 0)}
              onClick={() => onRegisterClick(event)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                isRegistered
                  ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 hover:bg-[#FDE68A] disabled:opacity-50'
                  : spotsLeft === 0
                    ? 'bg-[#F2EFE8] text-[#71717A] border border-[#EAE7DF]'
                    : 'bg-[#18181B] text-white hover:bg-[#27272A] disabled:opacity-50'
              }`}
            >
              {isRegistered ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Registered</span>
                </>
              ) : spotsLeft === 0 ? (
                <span>Event Full</span>
              ) : (
                <span>Register</span>
              )}
            </button>

            <button
              type="button"
              aria-label={`Inspect details for ${event.title}`}
              onClick={() => onSelect(event)}
              className="w-8 h-8 rounded-xl border border-[#EAE7DF] bg-[#FCFBF7] text-[#3F3F46] hover:bg-[#F4F1E8] hover:text-[#18181B] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
