import { useEffect } from 'react';
import { Calendar, Check, Clock, Download, MapPin, Users, X } from 'lucide-react';
import { formatLongDate } from '../lib/dateUtils';
import { downloadEventIcs } from '../lib/jamboreeService';
import type { CampusEvent } from '../types/jamboree';
import { EventMedia } from './EventMedia';

interface EventDetailModalProps {
  event: CampusEvent | null;
  isRegistered: boolean;
  isBusy: boolean;
  onClose: () => void;
  onRegisterClick: (event: CampusEvent) => void;
}

export function EventDetailModal({
  event,
  isRegistered,
  isBusy,
  onClose,
  onRegisterClick,
}: EventDetailModalProps) {
  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  const pct = Math.min(100, Math.round((event.rsvpCount / Math.max(1, event.capacity)) * 100));
  const spotsLeft = Math.max(0, event.capacity - event.rsvpCount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#18181B]/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#EAE7DF] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl"
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[16px] bg-[#F4F1E8]">
          <EventMedia
            imageKey={event.imageKey}
            category={event.category}
            title={event.title}
          />
          <button
            type="button"
            aria-label="Close event details"
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 rounded-xl bg-white/95 text-[#18181B] border border-[#EAE7DF] flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 px-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#52525B]">
            <span className="font-semibold text-[#B45309]">{event.category}</span>
            <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
            <span>{event.gradeScope}</span>
            <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
            <span>Hosted by {event.organizer}</span>
          </div>

          <h2
            id="event-modal-title"
            className="font-display text-2xl sm:text-3xl font-bold text-[#18181B] mt-2 leading-tight"
          >
            {event.title}
          </h2>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-[#FCFBF7] border border-[#EAE7DF]">
            <div className="flex items-start gap-2.5 text-sm text-[#18181B]">
              <Calendar className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">{formatLongDate(event.dateISO)}</div>
                <div className="text-xs text-[#52525B] flex items-center gap-1 mt-0.5 font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{event.timeLabel}</span>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-sm text-[#18181B]">
              <MapPin className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">{event.location}</div>
                <div className="text-xs text-[#52525B] mt-0.5">
                  Douglass STEM & Arts High School
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 text-[15px] text-[#3F3F46] leading-relaxed">
            {event.fullDetails}
          </p>

          <div className="mt-6 p-4 rounded-2xl bg-[#FCFBF7] border border-[#EAE7DF]">
            <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
              <span className="inline-flex items-center gap-1.5 text-[#18181B] font-semibold">
                <Users className="w-4 h-4 text-[#D97706]" />
                Student Attendance
              </span>
              <span className="font-mono tabular-nums">
                {event.rsvpCount} / {event.capacity} spots filled ({spotsLeft}{' '}
                {spotsLeft === 1 ? 'spot' : 'spots'} left)
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full rounded-full bg-[#EAE7DF] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  spotsLeft === 0 ? 'bg-[#DC2626]' : 'bg-[#F59E0B]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F2EFE8]">
            <button
              type="button"
              onClick={() => downloadEventIcs(event)}
              className="px-4 py-2.5 rounded-xl border border-[#EAE7DF] bg-white text-sm font-semibold text-[#18181B] hover:bg-[#FCFBF7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Add to Calendar (.ics)</span>
            </button>

            <button
              type="button"
              disabled={isBusy || (!isRegistered && spotsLeft === 0)}
              onClick={() => onRegisterClick(event)}
              className={`px-6 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                isRegistered
                  ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/50 hover:bg-[#FDE68A] disabled:opacity-50'
                  : spotsLeft === 0
                    ? 'bg-[#F2EFE8] text-[#71717A] border border-[#EAE7DF]'
                    : 'bg-[#18181B] text-white hover:bg-[#27272A] disabled:opacity-50'
              }`}
            >
              {isRegistered ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Registered</span>
                </>
              ) : spotsLeft === 0 ? (
                <span>Event Full</span>
              ) : (
                <span>Register</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
