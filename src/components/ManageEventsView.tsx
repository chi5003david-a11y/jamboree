import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { IMAGE_KEY_OPTIONS } from '../data/sampleEvents';
import { formatCardDate } from '../lib/dateUtils';
import {
  BLUEPRINT_LIMITS,
  EVENT_CATEGORIES,
  validateEventDraft,
  type EventDraftInput,
} from '../lib/validation';
import type { CampusEvent, EventAttendee, EventCategory, EventStatus } from '../types/jamboree';

interface ManageEventsViewProps {
  events: CampusEvent[];
  hasCloudSeeded: boolean;
  seeding: boolean;
  savingForm: boolean;
  moderatingId: string | null;
  onSeedEvents: () => void;
  onCreateEvent: (draft: EventDraftInput) => Promise<void>;
  onUpdateEvent: (
    event: CampusEvent,
    draft: EventDraftInput,
    status: EventStatus,
  ) => Promise<void>;
  onPublishPending: (eventId: string) => Promise<void>;
  onDeleteEvent: (event: CampusEvent) => Promise<void>;
  onFetchAttendees: (event: CampusEvent) => Promise<EventAttendee[]>;
  onRemoveAttendee: (event: CampusEvent, attendee: EventAttendee) => Promise<void>;
  onBrowseHome: () => void;
}

const INITIAL_DRAFT: EventDraftInput = {
  title: '',
  category: 'Clubs',
  dateISO: '2026-12-22',
  timeLabel: '3:30 PM – 5:00 PM',
  location: '',
  shortDescription: '',
  fullDetails: '',
  organizer: '',
  gradeScope: 'Grades 9–12',
  imageKey: 'robotics_scrimmage',
  capacity: 80,
};

const STATUS_TEXT_COLOR: Record<EventStatus, string> = {
  published: 'text-[#047857]',
  pending: 'text-[#B45309]',
  archived: 'text-[#71717A]',
};

const STATUS_LABEL: Record<EventStatus, string> = {
  published: 'Published',
  pending: 'Pending Review',
  archived: 'Archived',
};

export function ManageEventsView({
  events,
  hasCloudSeeded,
  seeding,
  savingForm,
  moderatingId,
  onSeedEvents,
  onCreateEvent,
  onUpdateEvent,
  onPublishPending,
  onDeleteEvent,
  onFetchAttendees,
  onRemoveAttendee,
  onBrowseHome,
}: ManageEventsViewProps) {
  const { user, isAdmin, authBusy, signInWithGoogle } = useAuth();

  const [form, setForm] = useState<EventDraftInput>(INITIAL_DRAFT);
  const [editStatus, setEditStatus] = useState<EventStatus>('published');
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [listSearch, setListSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [attendeesByEventId, setAttendeesByEventId] = useState<Record<string, EventAttendee[]>>({});
  const [loadingAttendeesId, setLoadingAttendeesId] = useState<string | null>(null);
  const [attendeeErrorByEventId, setAttendeeErrorByEventId] = useState<Record<string, string>>({});
  const [confirmRemoveKey, setConfirmRemoveKey] = useState<string | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);

  const formRef = useRef<HTMLElement | null>(null);

  const filteredEvents = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return [...events]
      .filter((evt) => {
        if (statusFilter !== 'all' && evt.status !== statusFilter) return false;
        if (!q) return true;
        return (
          evt.title.toLowerCase().includes(q) ||
          evt.location.toLowerCase().includes(q) ||
          evt.organizer.toLowerCase().includes(q) ||
          evt.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  }, [events, listSearch, statusFilter]);

  if (!user) {
    return (
      <section className="bg-white border border-[#EAE7DF] rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" aria-hidden="true" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18181B] mt-4">
          Staff Admin Sign-In Required
        </h2>
        <p className="mt-3 text-sm sm:text-base text-[#52525B] leading-relaxed">
          The Organiser page is restricted to designated staff and administrator accounts. Sign in with your authorized Google account to create, edit, or delete campus events.
        </p>
        <button
          type="button"
          disabled={authBusy}
          onClick={signInWithGoogle}
          className="mt-6 px-5 py-2.5 rounded-xl border border-[#DADCE0] bg-white text-[#1F1F1F] text-sm font-semibold hover:bg-[#F8F9FA] inline-flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          <span>Sign in with Google</span>
        </button>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="bg-white border border-[#EAE7DF] rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-[#F4F1E8] text-[#52525B] flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" aria-hidden="true" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18181B] mt-4">
          Restricted to Designated Staff Admins
        </h2>
        <p className="mt-3 text-sm sm:text-base text-[#52525B] leading-relaxed">
          Signed in as <span className="font-semibold text-[#18181B]">{user.email}</span>. Creating, editing, and deleting events on the Organiser page requires a designated school administrator account.
        </p>
        <button
          type="button"
          onClick={onBrowseHome}
          className="mt-6 px-5 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <span>Back to Campus Events</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    );
  }

  const resetToCreateMode = () => {
    setEditingEvent(null);
    setForm(INITIAL_DRAFT);
    setEditStatus('published');
    setErrors({});
    setSubmitError(null);
  };

  const handleStartEdit = (evt: CampusEvent) => {
    setEditingEvent(evt);
    setForm({
      title: evt.title,
      category: evt.category,
      dateISO: evt.dateISO,
      timeLabel: evt.timeLabel,
      location: evt.location,
      shortDescription: evt.shortDescription,
      fullDetails: evt.fullDetails,
      organizer: evt.organizer,
      gradeScope: evt.gradeScope,
      imageKey: evt.imageKey,
      capacity: evt.capacity,
    });
    setEditStatus(evt.status);
    setErrors({});
    setSubmitError(null);
    setConfirmDeleteId(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validationErrors = validateEventDraft(form);
    if (editingEvent && !editingEvent.isLocalSeed) {
      const cap = Math.trunc(form.capacity);
      if (Number.isInteger(cap) && cap < editingEvent.rsvpCount) {
        validationErrors.capacity = `Capacity must be at least ${editingEvent.rsvpCount} (current registrations).`;
      }
    }

    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    try {
      if (editingEvent) {
        await onUpdateEvent(editingEvent, form, editStatus);
      } else {
        await onCreateEvent(form);
      }
      resetToCreateMode();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save event.');
    }
  };

  const handleConfirmDelete = async (evt: CampusEvent) => {
    await onDeleteEvent(evt);
    if (editingEvent?.id === evt.id) {
      resetToCreateMode();
    }
    if (expandedEventId === evt.id) {
      setExpandedEventId(null);
    }
    setConfirmDeleteId(null);
  };

  const loadAttendeesForEvent = async (evt: CampusEvent) => {
    setLoadingAttendeesId(evt.id);
    setAttendeeErrorByEventId((prev) => {
      const next = { ...prev };
      delete next[evt.id];
      return next;
    });
    try {
      const roster = await onFetchAttendees(evt);
      setAttendeesByEventId((prev) => ({ ...prev, [evt.id]: roster }));
    } catch (err) {
      setAttendeeErrorByEventId((prev) => ({
        ...prev,
        [evt.id]: err instanceof Error ? err.message : 'Unable to load registered attendees.',
      }));
    } finally {
      setLoadingAttendeesId((current) => (current === evt.id ? null : current));
    }
  };

  const handleToggleAttendees = (evt: CampusEvent) => {
    setConfirmRemoveKey(null);
    if (expandedEventId === evt.id) {
      setExpandedEventId(null);
      return;
    }
    setExpandedEventId(evt.id);
    void loadAttendeesForEvent(evt);
  };

  const handleConfirmRemoveAttendee = async (evt: CampusEvent, attendee: EventAttendee) => {
    const key = `${evt.id}:${attendee.userId}`;
    setRemovingKey(key);
    setAttendeeErrorByEventId((prev) => {
      const next = { ...prev };
      delete next[evt.id];
      return next;
    });
    try {
      await onRemoveAttendee(evt, attendee);
      setAttendeesByEventId((prev) => ({
        ...prev,
        [evt.id]: (prev[evt.id] || []).filter((item) => item.userId !== attendee.userId),
      }));
      setConfirmRemoveKey(null);
    } catch (err) {
      setAttendeeErrorByEventId((prev) => ({
        ...prev,
        [evt.id]: err instanceof Error ? err.message : 'Unable to remove attendee.',
      }));
    } finally {
      setRemovingKey((current) => (current === key ? null : current));
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <section className="bg-white border border-[#EAE7DF] rounded-3xl p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#B45309] tracking-wide">
            Admin Organiser Workspace
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#18181B] mt-1">
            Create &amp; Manage High School Events
          </h1>
          <p className="text-sm text-[#52525B] mt-1">
            New events publish directly to the Campus Events home page and monthly calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!hasCloudSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedEvents}
              className="px-4 py-2.5 rounded-xl bg-[#F59E0B] text-[#18181B] text-xs font-semibold hover:bg-[#D97706] hover:text-white inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
            >
              <CloudUpload className="w-4 h-4" />
              <span>{seeding ? 'Publishing...' : 'Publish 8 Starter Events to Cloud'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBrowseHome}
            className="px-4 py-2.5 rounded-xl border border-[#EAE7DF] bg-[#FCFBF7] text-xs font-semibold text-[#18181B] hover:bg-[#F4F1E8] inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <span>View Home Page</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Inline Create / Edit Event Form */}
      <section
        ref={formRef}
        id="organiser-form"
        aria-labelledby="organiser-form-heading"
        className="bg-white border border-[#EAE7DF] rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#F2EFE8]">
          <div>
            <h2
              id="organiser-form-heading"
              className="font-display text-xl sm:text-2xl font-bold text-[#18181B]"
            >
              {editingEvent ? 'Edit Event' : 'Create New Event'}
            </h2>
            <p className="text-sm text-[#52525B] mt-1">
              {editingEvent
                ? `Updating "${editingEvent.title}". Changes sync immediately to the home page.`
                : 'Fill in the event details below to publish a new activity immediately on the home page.'}
            </p>
          </div>

          {editingEvent && (
            <button
              type="button"
              onClick={resetToCreateMode}
              className="px-3.5 py-2 rounded-xl border border-[#EAE7DF] bg-[#FCFBF7] text-xs font-semibold text-[#18181B] hover:bg-[#F4F1E8] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        <form onSubmit={handleFormSubmit} noValidate className="mt-6 space-y-5">
          {submitError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]"
            >
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="org-title" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Event Title
              </label>
              <input
                id="org-title"
                type="text"
                maxLength={BLUEPRINT_LIMITS.titleMax}
                value={form.title}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, title: val }));
                  if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
                }}
                placeholder="e.g. Varsity Debate & Oratory Showcase"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.title
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.title && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.title}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="org-category" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Category
              </label>
              <select
                id="org-category"
                value={form.category}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, category: e.target.value as EventCategory }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DEC9] bg-[#FCFBF7] text-sm text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="org-date" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Date
              </label>
              <input
                id="org-date"
                type="date"
                value={form.dateISO}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, dateISO: val }));
                  if (errors.dateISO) setErrors((prev) => ({ ...prev, dateISO: '' }));
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.dateISO
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.dateISO && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.dateISO}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="org-time" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Time Window
              </label>
              <input
                id="org-time"
                type="text"
                maxLength={BLUEPRINT_LIMITS.timeLabelMax}
                value={form.timeLabel}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, timeLabel: val }));
                  if (errors.timeLabel) setErrors((prev) => ({ ...prev, timeLabel: '' }));
                }}
                placeholder="3:30 PM – 5:00 PM"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.timeLabel
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.timeLabel && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.timeLabel}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="org-location" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Campus Location
              </label>
              <input
                id="org-location"
                type="text"
                maxLength={BLUEPRINT_LIMITS.locationMax}
                value={form.location}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, location: val }));
                  if (errors.location) setErrors((prev) => ({ ...prev, location: '' }));
                }}
                placeholder="e.g. Main Auditorium"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.location
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.location && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.location}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="org-organizer" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Host Club or Department
              </label>
              <input
                id="org-organizer"
                type="text"
                maxLength={BLUEPRINT_LIMITS.organizerMax}
                value={form.organizer}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, organizer: val }));
                  if (errors.organizer) setErrors((prev) => ({ ...prev, organizer: '' }));
                }}
                placeholder="e.g. Speech & Debate Society"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.organizer
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.organizer && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.organizer}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="org-grades" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Eligible High School Grades
              </label>
              <input
                id="org-grades"
                type="text"
                maxLength={BLUEPRINT_LIMITS.gradeScopeMax}
                value={form.gradeScope}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, gradeScope: val }));
                  if (errors.gradeScope) setErrors((prev) => ({ ...prev, gradeScope: '' }));
                }}
                placeholder="Grades 9–12"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.gradeScope
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.gradeScope && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.gradeScope}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="org-capacity" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Student Capacity
              </label>
              <input
                id="org-capacity"
                type="number"
                min={
                  editingEvent && !editingEvent.isLocalSeed
                    ? Math.max(BLUEPRINT_LIMITS.capacityMin, editingEvent.rsvpCount)
                    : BLUEPRINT_LIMITS.capacityMin
                }
                max={BLUEPRINT_LIMITS.capacityMax}
                value={form.capacity}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    capacity: Number.isFinite(parsed) ? parsed : 0,
                  }));
                  if (errors.capacity) setErrors((prev) => ({ ...prev, capacity: '' }));
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono tabular-nums text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.capacity
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.capacity && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.capacity}
                </p>
              )}
            </div>

            <div className={editingEvent ? '' : 'sm:col-span-2 lg:col-span-3'}>
              <label htmlFor="org-cover" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Card Visual Theme
              </label>
              <select
                id="org-cover"
                value={form.imageKey}
                onChange={(e) => setForm((prev) => ({ ...prev, imageKey: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DEC9] bg-[#FCFBF7] text-sm text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
              >
                {IMAGE_KEY_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {editingEvent && (
              <div className="sm:col-span-1 lg:col-span-2">
                <label htmlFor="org-status" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                  Home Page Visibility
                </label>
                <select
                  id="org-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as EventStatus)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DEC9] bg-[#FCFBF7] text-sm text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                >
                  <option value="published">Published (Visible on Home Page)</option>
                  <option value="archived">Archived (Hidden from Home Page)</option>
                  {editingEvent.status === 'pending' && (
                    <option value="pending">Pending Review</option>
                  )}
                </select>
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-3">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="org-short" className="block text-xs font-semibold text-[#18181B]">
                  Short Card Description
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                  {form.shortDescription.length}/{BLUEPRINT_LIMITS.shortDescriptionMax}
                </span>
              </div>
              <textarea
                id="org-short"
                rows={2}
                maxLength={BLUEPRINT_LIMITS.shortDescriptionMax}
                value={form.shortDescription}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, shortDescription: val }));
                  if (errors.shortDescription) {
                    setErrors((prev) => ({ ...prev, shortDescription: '' }));
                  }
                }}
                placeholder="Concise two-line overview shown on the home page event card."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.shortDescription
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.shortDescription && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.shortDescription}
                </p>
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="org-details" className="block text-xs font-semibold text-[#18181B]">
                  Full Event Details
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                  {form.fullDetails.length}/{BLUEPRINT_LIMITS.fullDetailsMax}
                </span>
              </div>
              <textarea
                id="org-details"
                rows={3}
                maxLength={BLUEPRINT_LIMITS.fullDetailsMax}
                value={form.fullDetails}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, fullDetails: val }));
                  if (errors.fullDetails) {
                    setErrors((prev) => ({ ...prev, fullDetails: '' }));
                  }
                }}
                placeholder="Schedule highlights, equipment provided, or eligibility notes for students."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.fullDetails
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.fullDetails && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                  {errors.fullDetails}
                </p>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[#F2EFE8] flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#71717A]">
              {editingEvent
                ? 'Saving updates this event across Campus Events, Calendar, and Admin.'
                : 'Submitting publishes this event immediately onto the home page.'}
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={savingForm}
                onClick={resetToCreateMode}
                className="px-4 py-2.5 rounded-xl border border-[#EAE7DF] text-xs font-semibold text-[#52525B] hover:text-[#18181B] cursor-pointer disabled:opacity-50"
              >
                {editingEvent ? 'Cancel Edit' : 'Clear Form'}
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="px-6 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
              >
                {!editingEvent && <Plus className="w-4 h-4" aria-hidden="true" />}
                <span>
                  {savingForm
                    ? editingEvent
                      ? 'Saving Changes...'
                      : 'Publishing...'
                    : editingEvent
                      ? 'Save Changes'
                      : 'Publish Event'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Existing Events Management List */}
      <section aria-labelledby="existing-events-heading" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2
              id="existing-events-heading"
              className="font-display text-xl sm:text-2xl font-bold text-[#18181B]"
            >
              Existing Events ({filteredEvents.length})
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              Select Edit to update any event in the form above, or Delete to remove it.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter existing events by status"
              className="flex items-center gap-1 p-1 bg-[#F2EFE8] rounded-xl overflow-x-auto"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'published', label: 'Published' },
                  { id: 'archived', label: 'Archived' },
                  { id: 'pending', label: 'Pending' },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#18181B] shadow-sm'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Filter existing events..."
                aria-label="Filter existing events"
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#EAE7DF] bg-white text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
              />
            </div>
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="bg-white border border-[#EAE7DF] rounded-3xl p-10 text-center">
            <p className="font-display text-lg font-bold text-[#18181B]">No matching events</p>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Create a new event above or clear your status/search filters.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#EAE7DF] rounded-3xl divide-y divide-[#F2EFE8] overflow-hidden">
            {filteredEvents.map((evt) => {
              const busy = moderatingId === evt.id;
              const isEditingThis = editingEvent?.id === evt.id;
              const isConfirmingDelete = confirmDeleteId === evt.id;
              const isExpanded = expandedEventId === evt.id;
              const spotsLeft = Math.max(0, evt.capacity - evt.rsvpCount);
              const attendees = attendeesByEventId[evt.id] || [];
              const hasLoadedRoster = Object.prototype.hasOwnProperty.call(
                attendeesByEventId,
                evt.id,
              );
              const isLoadingRoster = loadingAttendeesId === evt.id;
              const rosterError = attendeeErrorByEventId[evt.id];
              const displayedTotal = hasLoadedRoster ? attendees.length : evt.rsvpCount;

              return (
                <div
                  key={evt.id}
                  className={`p-5 transition-colors ${isEditingThis ? 'bg-[#FEF3C7]/25' : ''}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#52525B]">
                        <span className={`font-semibold ${STATUS_TEXT_COLOR[evt.status]}`}>
                          {STATUS_LABEL[evt.status]}
                        </span>
                        {evt.isLocalSeed && (
                          <>
                            <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                            <span className="text-[#71717A]">Starter Template</span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                        <span>{evt.category}</span>
                        <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                        <span className="font-mono tabular-nums">{formatCardDate(evt.dateISO)}</span>
                        <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                        <span className="font-mono tabular-nums">
                          {evt.rsvpCount}/{evt.capacity} ({spotsLeft} left)
                        </span>
                      </div>

                      <h3 className="font-display text-lg font-bold text-[#18181B] mt-1 truncate">
                        {evt.title}
                      </h3>
                      <p className="text-xs text-[#71717A] mt-0.5 truncate">
                        {evt.timeLabel} · {evt.location} · {evt.organizer}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isConfirmingDelete ? (
                        <>
                          <span className="text-xs font-semibold text-[#991B1B] mr-1">
                            Remove event?
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleConfirmDelete(evt)}
                            className="px-3.5 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            {busy ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3.5 py-2 rounded-xl border border-[#EAE7DF] bg-white text-xs font-semibold text-[#52525B] hover:text-[#18181B] whitespace-nowrap cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          {evt.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onPublishPending(evt.id)}
                              className="px-3.5 py-2 rounded-xl bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#D1FAE5] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Publish</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busy}
                            aria-expanded={isExpanded}
                            onClick={() => handleToggleAttendees(evt)}
                            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              isExpanded
                                ? 'border-[#18181B] bg-[#18181B] text-white'
                                : 'border-[#EAE7DF] bg-[#FCFBF7] text-[#18181B] hover:bg-[#F4F1E8]'
                            }`}
                          >
                            <Users className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              Attendees (
                              <span className="font-mono tabular-nums">{evt.rsvpCount}</span>)
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStartEdit(evt)}
                            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              isEditingThis
                                ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
                                : 'border-[#EAE7DF] bg-[#FCFBF7] text-[#18181B] hover:bg-[#F4F1E8]'
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(evt.id)}
                            className="px-3.5 py-2 rounded-xl bg-[#FEF2F2] text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 bg-[#FCFBF7] border border-[#EAE7DF] rounded-2xl p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h4 className="font-display text-sm font-bold text-[#18181B]">
                            Registered Attendees
                          </h4>
                          <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#B45309]">
                            Total: {displayedTotal}
                          </span>
                          <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                          <span className="font-mono tabular-nums text-xs text-[#52525B]">
                            {spotsLeft} of {evt.capacity} spots left
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleAttendees(evt)}
                          className="text-xs font-semibold text-[#52525B] hover:text-[#18181B] cursor-pointer"
                        >
                          Hide
                        </button>
                      </div>

                      {rosterError && (
                        <div
                          role="alert"
                          className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B] flex items-center justify-between gap-3"
                        >
                          <span>{rosterError}</span>
                          <button
                            type="button"
                            onClick={() => void loadAttendeesForEvent(evt)}
                            className="font-semibold underline cursor-pointer shrink-0"
                          >
                            Retry
                          </button>
                        </div>
                      )}

                      {isLoadingRoster ? (
                        <div className="bg-white border border-[#EAE7DF] rounded-xl p-4 text-xs text-[#71717A]">
                          Loading registered attendees...
                        </div>
                      ) : attendees.length === 0 ? (
                        <div className="bg-white border border-[#EAE7DF] rounded-xl p-4 text-xs text-[#52525B]">
                          {evt.isLocalSeed && evt.rsvpCount > 0
                            ? 'No new student registrations submitted yet. Starter template counts represent pre-filled sample activity before publishing to Cloud Firestore.'
                            : 'No students have registered for this event yet.'}
                        </div>
                      ) : (
                        <div className="bg-white border border-[#EAE7DF] rounded-xl divide-y divide-[#F2EFE8] overflow-hidden">
                          {attendees.map((attendee) => {
                            const key = `${evt.id}:${attendee.userId}`;
                            const isConfirming = confirmRemoveKey === key;
                            const isRemoving = removingKey === key;

                            return (
                              <div
                                key={attendee.userId}
                                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="text-sm font-semibold text-[#18181B]">
                                      {attendee.registrantName}
                                    </span>
                                    <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
                                    <span className="text-xs font-medium text-[#52525B]">
                                      {attendee.registrantGrade}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#71717A] truncate mt-0.5">
                                    {attendee.registrantEmail}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {isConfirming ? (
                                    <>
                                      <span className="text-xs font-semibold text-[#991B1B]">
                                        Remove &amp; free spot?
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isRemoving}
                                        onClick={() => void handleConfirmRemoveAttendee(evt, attendee)}
                                        className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] whitespace-nowrap cursor-pointer disabled:opacity-50"
                                      >
                                        {isRemoving ? 'Removing...' : 'Confirm Remove'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isRemoving}
                                        onClick={() => setConfirmRemoveKey(null)}
                                        className="px-3 py-1.5 rounded-lg border border-[#EAE7DF] bg-white text-xs font-semibold text-[#52525B] hover:text-[#18181B] whitespace-nowrap cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={Boolean(removingKey)}
                                      onClick={() => setConfirmRemoveKey(key)}
                                      className="px-3 py-1.5 rounded-lg bg-[#FEF2F2] text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                                    >
                                      <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Remove</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
