import { Calendar, Download, MapPin, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatCardDate } from '../lib/dateUtils';
import { downloadEventIcs } from '../lib/jamboreeService';
import { GRADE_LEVELS } from '../lib/validation';
import type { CampusEvent, EventRsvp, GradeLevel } from '../types/jamboree';

interface ScheduleViewProps {
  events: CampusEvent[];
  rsvpList: EventRsvp[];
  busyEventId: string | null;
  onSelectEvent: (event: CampusEvent) => void;
  onRemoveRsvp: (eventId: string) => void;
  onBrowseEvents: () => void;
}

export function ScheduleView({
  events,
  rsvpList,
  busyEventId,
  onSelectEvent,
  onRemoveRsvp,
  onBrowseEvents,
}: ScheduleViewProps) {
  const { user, profile, updateGradeLevel, signInWithGoogle } = useAuth();

  if (!user) {
    return (
      <section className="bg-white border border-[#EAE7DF] rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18181B]">
          Sign in to view your high school schedule
        </h2>
        <p className="mt-3 text-sm sm:text-base text-[#52525B] leading-relaxed">
          Connect your Google account to save event registrations across robotics, performing arts, athletics, and student clubs on any device.
        </p>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="mt-6 px-6 py-3 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] transition-colors cursor-pointer"
        >
          Sign in with Google
        </button>
      </section>
    );
  }

  const sortedRsvps = [...rsvpList].sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  return (
    <section className="space-y-6">
      <div className="bg-white border border-[#EAE7DF] rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#18181B]">
            {profile?.displayName || user.displayName || 'Student'}&apos;s Campus Schedule
          </h2>
          <p className="text-sm text-[#52525B] mt-1">
            {sortedRsvps.length === 0
              ? 'You have not registered for any upcoming high school activities yet.'
              : `${sortedRsvps.length} registered high school ${sortedRsvps.length === 1 ? 'activity' : 'activities'} synced to your account.`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="grade-select" className="text-xs font-semibold text-[#52525B]">
            Grade / Role
          </label>
          <select
            id="grade-select"
            value={profile?.gradeLevel || '11th Grade'}
            onChange={(e) => updateGradeLevel(e.target.value as GradeLevel)}
            className="px-3.5 py-2 rounded-xl border border-[#E5DEC9] bg-[#FCFBF7] text-xs font-semibold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
          >
            {GRADE_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>
      </div>

      {sortedRsvps.length === 0 ? (
        <div className="bg-white border border-[#EAE7DF] rounded-3xl p-10 text-center">
          <p className="font-display text-xl font-bold text-[#18181B]">No registered events yet</p>
          <p className="mt-2 text-sm text-[#52525B]">
            Browse the 8 high school events and click Register to build your personal activity calendar.
          </p>
          <button
            type="button"
            onClick={onBrowseEvents}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#F59E0B] text-[#18181B] text-sm font-semibold hover:bg-[#D97706] hover:text-white transition-colors cursor-pointer"
          >
            Explore Campus Events
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedRsvps.map((rsvp) => {
            const matchedEvent = events.find((e) => e.id === rsvp.eventId);
            return (
              <div
                key={rsvp.eventId}
                className="bg-white border border-[#EAE7DF] rounded-3xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#52525B]">
                    <span className="font-semibold text-[#B45309]">{rsvp.category}</span>
                    <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                    <span className="font-mono tabular-nums inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#71717A]" />
                      {formatCardDate(rsvp.dateISO)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => matchedEvent && onSelectEvent(matchedEvent)}
                    disabled={!matchedEvent}
                    className="mt-2 text-left block w-full cursor-pointer disabled:cursor-default"
                  >
                    <h3 className="font-display text-lg font-bold text-[#18181B] hover:text-[#B45309] transition-colors">
                      {rsvp.eventTitle}
                    </h3>
                  </button>

                  <p className="mt-1.5 text-xs text-[#52525B] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    <span>{rsvp.location}</span>
                    <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                    <span className="font-mono tabular-nums">{rsvp.timeLabel}</span>
                  </p>

                  {rsvp.registrantName && (
                    <p className="mt-2 text-xs text-[#71717A]">
                      Registered: {rsvp.registrantName} · {rsvp.registrantGrade} · {rsvp.registrantEmail}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#F2EFE8] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      downloadEventIcs({
                        id: rsvp.eventId,
                        title: rsvp.eventTitle,
                        dateISO: rsvp.dateISO,
                        timeLabel: rsvp.timeLabel,
                        location: rsvp.location,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl border border-[#EAE7DF] text-xs font-semibold text-[#18181B] hover:bg-[#FCFBF7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save .ics</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyEventId === rsvp.eventId}
                    onClick={() => onRemoveRsvp(rsvp.eventId)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Cancel Registration</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
