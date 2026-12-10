import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CloudUpload,
  LayoutGrid,
  LogOut,
  Search,
  Sparkles,
} from 'lucide-react';
import { CalendarView } from './components/CalendarView';
import { EventCard } from './components/EventCard';
import { EventDetailModal } from './components/EventDetailModal';
import { ManageEventsView } from './components/ManageEventsView';
import { RegisterModal, type RegistrationSubmitResult } from './components/RegisterModal';
import { ScheduleView } from './components/ScheduleView';
import { useAuth } from './context/AuthContext';
import { HERO_IMAGE_PATH, SAMPLE_EVENTS } from './data/sampleEvents';
import {
  createCampusEvent,
  deleteEventById,
  fetchAllEventsForAdmin,
  fetchEventAttendees,
  fetchPublishedEvents,
  isEmailRegisteredForEvent,
  registerForEvent,
  RegistrationBlockedError,
  removeEventAttendee,
  seedOfficialEventsToCloud,
  unregisterFromEvent,
  updateCampusEvent,
  updateEventStatus,
  upsertStarterEventToCloud,
} from './lib/jamboreeService';
import {
  EVENT_CATEGORIES,
  hashEmail,
  STUDENT_GRADES,
  type EventDraftInput,
} from './lib/validation';
import { syncRegistrationToWorkspace, type WorkspaceSyncResult } from './lib/workspaceService';
import type {
  ActiveTab,
  CampusEvent,
  EventAttendee,
  EventCategory,
  EventRsvp,
  EventStatus,
  RegistrationFormInput,
  StudentGrade,
} from './types/jamboree';

const LOCAL_PREVIEW_REGISTRATIONS_KEY = 'jamboree_preview_registrations_v1';
const LOCAL_PREVIEW_EMAIL_LOCKS_KEY = 'jamboree_preview_email_locks_v1';
const DELETED_STARTER_IDS_KEY = 'jamboree_deleted_starter_ids_v1';

export default function App() {
  const {
    user,
    authReady,
    isAdmin,
    profile,
    rsvps,
    workspaceToken,
    authBusy,
    signInWithGoogle,
    connectWorkspace,
    clearWorkspaceToken,
    signOutUser,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [selectedCategory, setSelectedCategory] = useState<'All' | EventCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [cloudPublished, setCloudPublished] = useState<CampusEvent[]>([]);
  const [adminEvents, setAdminEvents] = useState<CampusEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [previewRegistrations, setPreviewRegistrations] = useState<Record<string, EventRsvp>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREVIEW_REGISTRATIONS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, EventRsvp>) : {};
    } catch {
      return {};
    }
  });

  const [previewEmailLocks, setPreviewEmailLocks] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREVIEW_EMAIL_LOCKS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    } catch {
      return {};
    }
  });

  const [deletedStarterIds, setDeletedStarterIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DELETED_STARTER_IDS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [registerEventId, setRegisterEventId] = useState<string | null>(null);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [savingOrganiserForm, setSavingOrganiserForm] = useState(false);
  const [seedingCloud, setSeedingCloud] = useState(false);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  const loadEvents = useCallback(async () => {
    if (!authReady) return;
    setLoadingEvents(true);
    try {
      const published = await fetchPublishedEvents();
      setCloudPublished(published);

      if (user && isAdmin) {
        const all = await fetchAllEventsForAdmin();
        setAdminEvents(all);
      } else {
        setAdminEvents([]);
      }
    } catch (err) {
      console.error('Error loading campus events:', err);
    } finally {
      setLoadingEvents(false);
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  // Merge cloud published events with active starter templates so home page always updates immediately
  const displayEvents = useMemo(() => {
    const deletedSet = new Set(deletedStarterIds);
    const hiddenCloudIds = new Set(
      adminEvents.filter((e) => e.status !== 'published').map((e) => e.id),
    );
    const byId = new Map<string, CampusEvent>();
    for (const sample of SAMPLE_EVENTS) {
      if (deletedSet.has(sample.id) || hiddenCloudIds.has(sample.id)) continue;
      const localDelta = previewRegistrations[sample.id] ? 1 : 0;
      byId.set(sample.id, {
        ...sample,
        rsvpCount: Math.min(sample.capacity, sample.rsvpCount + localDelta),
      });
    }
    for (const cloudEvt of cloudPublished) {
      byId.set(cloudEvt.id, cloudEvt);
    }
    return Array.from(byId.values()).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  }, [cloudPublished, adminEvents, previewRegistrations, deletedStarterIds]);

  const organiserEvents = useMemo(() => {
    const deletedSet = new Set(deletedStarterIds);
    const byId = new Map<string, CampusEvent>();
    for (const sample of SAMPLE_EVENTS) {
      if (deletedSet.has(sample.id)) continue;
      const localDelta = previewRegistrations[sample.id] ? 1 : 0;
      byId.set(sample.id, {
        ...sample,
        rsvpCount: Math.min(sample.capacity, sample.rsvpCount + localDelta),
      });
    }
    for (const cloudEvt of adminEvents) {
      byId.set(cloudEvt.id, cloudEvt);
    }
    return Array.from(byId.values()).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  }, [adminEvents, previewRegistrations, deletedStarterIds]);

  const hasCloudSeeded = useMemo(() => {
    const deletedSet = new Set(deletedStarterIds);
    const cloudIds = new Set(
      (isAdmin ? adminEvents : cloudPublished).map((e) => e.id),
    );
    return SAMPLE_EVENTS.filter((s) => !deletedSet.has(s.id)).every((s) => cloudIds.has(s.id));
  }, [cloudPublished, adminEvents, isAdmin, deletedStarterIds]);

  const rsvpedIdSet = useMemo(() => {
    const set = new Set<string>(Object.keys(rsvps));
    for (const id of Object.keys(previewRegistrations)) {
      set.add(id);
    }
    return set;
  }, [rsvps, previewRegistrations]);

  const mergedScheduleList = useMemo(() => {
    const list = Object.values(rsvps);
    const cloudSet = new Set(list.map((r) => r.eventId));
    for (const reg of Object.values(previewRegistrations)) {
      if (!cloudSet.has(reg.eventId)) {
        list.push(reg);
      }
    }
    return list;
  }, [rsvps, previewRegistrations]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayEvents.filter((evt) => {
      if (selectedCategory !== 'All' && evt.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        evt.title.toLowerCase().includes(q) ||
        evt.location.toLowerCase().includes(q) ||
        evt.shortDescription.toLowerCase().includes(q) ||
        evt.organizer.toLowerCase().includes(q) ||
        evt.category.toLowerCase().includes(q)
      );
    });
  }, [displayEvents, selectedCategory, searchQuery]);

  const selectedEvent = useMemo(
    () => displayEvents.find((e) => e.id === selectedEventId) || null,
    [displayEvents, selectedEventId],
  );

  const registerEvent = useMemo(
    () => displayEvents.find((e) => e.id === registerEventId) || null,
    [displayEvents, registerEventId],
  );

  const handleRequestRegister = useCallback(
    async (event: CampusEvent) => {
      if (!user) {
        try {
          await signInWithGoogle();
          setSelectedEventId(null);
          setRegisterEventId(event.id);
        } catch {
          showToast('Please sign in with Google to register for high school events.');
        }
        return;
      }
      setSelectedEventId(null);
      setRegisterEventId(event.id);
    },
    [user, signInWithGoogle, showToast],
  );

  const handleCheckDuplicateEmail = useCallback(
    async (event: CampusEvent, email: string): Promise<boolean> => {
      const emailHash = await hashEmail(email);
      if (event.isLocalSeed) {
        const locks = previewEmailLocks[event.id] || [];
        return locks.includes(emailHash);
      }
      return isEmailRegisteredForEvent(event.id, email);
    },
    [previewEmailLocks],
  );

  const handleSubmitRegistration = useCallback(
    async (
      event: CampusEvent,
      form: RegistrationFormInput,
      tokenOverride?: string | null,
    ): Promise<RegistrationSubmitResult> => {
      if (!user) throw new Error('Please sign in with Google first.');
      if (!form.grade) throw new Error('Please select your grade.');

      const token = tokenOverride || workspaceToken;
      let workspaceResult: WorkspaceSyncResult | null = null;

      setBusyEventId(event.id);
      try {
        if (event.isLocalSeed) {
          const emailHash = await hashEmail(form.email);
          const existingLocks = previewEmailLocks[event.id] || [];
          if (existingLocks.includes(emailHash)) {
            throw new RegistrationBlockedError(
              'This email address is already registered for this event.',
            );
          }
          if (event.rsvpCount >= event.capacity) {
            throw new RegistrationBlockedError('Event Full: no spots remain for this event.');
          }

          const entry: EventRsvp = {
            eventId: event.id,
            userId: user.uid,
            eventTitle: event.title,
            category: event.category,
            dateISO: event.dateISO,
            timeLabel: event.timeLabel,
            location: event.location,
            registrantName: form.fullName,
            registrantEmail: form.email,
            registrantGrade: form.grade,
            emailHash,
          };
          const nextMap = { ...previewRegistrations, [event.id]: entry };
          const nextLocks = {
            ...previewEmailLocks,
            [event.id]: [...existingLocks, emailHash],
          };
          setPreviewRegistrations(nextMap);
          setPreviewEmailLocks(nextLocks);
          try {
            localStorage.setItem(LOCAL_PREVIEW_REGISTRATIONS_KEY, JSON.stringify(nextMap));
            localStorage.setItem(LOCAL_PREVIEW_EMAIL_LOCKS_KEY, JSON.stringify(nextLocks));
          } catch {
            // Ignore storage quota
          }
        } else {
          try {
            const { nextRsvpCount } = await registerForEvent(event, user.uid, form);
            setCloudPublished((prev) =>
              prev.map((item) =>
                item.id === event.id ? { ...item, rsvpCount: nextRsvpCount } : item,
              ),
            );
          } catch (err) {
            if (err instanceof RegistrationBlockedError) {
              void loadEvents();
            }
            throw err;
          }
        }

        if (token) {
          workspaceResult = await syncRegistrationToWorkspace(token, event, form, user.email);
          if (workspaceResult.authExpired) {
            clearWorkspaceToken();
          }
        } else {
          workspaceResult = {
            emailSent: false,
            emailError: 'Gmail access was not authorized in this session.',
            calendarAdded: false,
            calendarError: 'Google Calendar access was not authorized in this session.',
          };
        }
      } finally {
        setBusyEventId(null);
      }

      showToast(
        workspaceResult.emailSent && workspaceResult.calendarAdded
          ? `Registered! Email alert sent and Calendar reminder added for "${event.title}".`
          : `Registration saved for "${event.title}".`,
      );

      return { registration: form, workspace: workspaceResult };
    },
    [
      user,
      workspaceToken,
      previewRegistrations,
      previewEmailLocks,
      clearWorkspaceToken,
      loadEvents,
      showToast,
    ],
  );

  const handleRetryWorkspace = useCallback(
    async (event: CampusEvent, form: RegistrationFormInput): Promise<WorkspaceSyncResult> => {
      const token = workspaceToken || (await connectWorkspace());
      if (!token) {
        return {
          emailSent: false,
          emailError: 'Google authorization was cancelled.',
          calendarAdded: false,
          calendarError: 'Google authorization was cancelled.',
        };
      }
      const ws = await syncRegistrationToWorkspace(token, event, form, user?.email);
      if (ws.authExpired) {
        clearWorkspaceToken();
      } else if (ws.emailSent && ws.calendarAdded) {
        showToast('Email alert sent and Google Calendar reminder added!');
      }
      return ws;
    },
    [workspaceToken, connectWorkspace, clearWorkspaceToken, user?.email, showToast],
  );

  const handleCancelRegistration = useCallback(
    async (event: CampusEvent) => {
      if (!user) return;

      if (event.isLocalSeed || previewRegistrations[event.id]) {
        const existingEntry = previewRegistrations[event.id];
        const nextMap = { ...previewRegistrations };
        delete nextMap[event.id];
        setPreviewRegistrations(nextMap);

        const removedHash =
          existingEntry?.emailHash ||
          (existingEntry?.registrantEmail ? await hashEmail(existingEntry.registrantEmail) : null);
        const nextLocks = { ...previewEmailLocks };
        if (removedHash && nextLocks[event.id]) {
          nextLocks[event.id] = nextLocks[event.id].filter((h) => h !== removedHash);
        }
        setPreviewEmailLocks(nextLocks);

        try {
          localStorage.setItem(LOCAL_PREVIEW_REGISTRATIONS_KEY, JSON.stringify(nextMap));
          localStorage.setItem(LOCAL_PREVIEW_EMAIL_LOCKS_KEY, JSON.stringify(nextLocks));
        } catch {
          // Ignore storage quota
        }
        if (event.isLocalSeed) {
          showToast(`Cancelled registration for "${event.title}".`);
          return;
        }
      }

      if (rsvps[event.id]) {
        setBusyEventId(event.id);
        try {
          const { nextRsvpCount } = await unregisterFromEvent(event.id, user.uid);
          setCloudPublished((prev) =>
            prev.map((item) =>
              item.id === event.id
                ? {
                    ...item,
                    rsvpCount: nextRsvpCount !== null ? nextRsvpCount : Math.max(0, item.rsvpCount - 1),
                  }
                : item,
            ),
          );
          showToast(`Cancelled registration for "${event.title}".`);
        } finally {
          setBusyEventId(null);
        }
      }
    },
    [user, previewRegistrations, previewEmailLocks, rsvps, showToast],
  );

  const handleRemoveScheduleRsvp = useCallback(
    async (eventId: string) => {
      const target = displayEvents.find((e) => e.id === eventId);
      if (target) {
        await handleCancelRegistration(target);
      } else if (previewRegistrations[eventId]) {
        const existingEntry = previewRegistrations[eventId];
        const nextMap = { ...previewRegistrations };
        delete nextMap[eventId];
        setPreviewRegistrations(nextMap);

        const removedHash =
          existingEntry?.emailHash ||
          (existingEntry?.registrantEmail ? await hashEmail(existingEntry.registrantEmail) : null);
        const nextLocks = { ...previewEmailLocks };
        if (removedHash && nextLocks[eventId]) {
          nextLocks[eventId] = nextLocks[eventId].filter((h) => h !== removedHash);
        }
        setPreviewEmailLocks(nextLocks);

        localStorage.setItem(LOCAL_PREVIEW_REGISTRATIONS_KEY, JSON.stringify(nextMap));
        localStorage.setItem(LOCAL_PREVIEW_EMAIL_LOCKS_KEY, JSON.stringify(nextLocks));
      }
    },
    [displayEvents, handleCancelRegistration, previewRegistrations, previewEmailLocks],
  );

  const handleSeedCloud = useCallback(async () => {
    if (!user || !isAdmin) return;
    setSeedingCloud(true);
    try {
      const count = await seedOfficialEventsToCloud(user);
      setDeletedStarterIds([]);
      try {
        localStorage.removeItem(DELETED_STARTER_IDS_KEY);
      } catch {
        // Ignore storage error
      }
      await loadEvents();
      showToast(`Published all ${count} official high school events to Cloud Firestore.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not publish starter events.');
    } finally {
      setSeedingCloud(false);
    }
  }, [user, isAdmin, loadEvents, showToast]);

  const handleCreateEvent = useCallback(
    async (draft: EventDraftInput) => {
      if (!user || !isAdmin) {
        throw new Error('Only designated staff/admin accounts can publish events.');
      }
      setSavingOrganiserForm(true);
      try {
        const created = await createCampusEvent(draft, user, true);
        await loadEvents();
        showToast(`"${created.title}" is now live on the home page!`);
      } finally {
        setSavingOrganiserForm(false);
      }
    },
    [user, isAdmin, loadEvents, showToast],
  );

  const handleUpdateEvent = useCallback(
    async (event: CampusEvent, draft: EventDraftInput, status: EventStatus) => {
      if (!user || !isAdmin) {
        throw new Error('Only designated staff/admin accounts can edit events.');
      }
      setSavingOrganiserForm(true);
      try {
        if (event.isLocalSeed) {
          await upsertStarterEventToCloud(event.id, draft, status, user);
        } else {
          await updateCampusEvent(event.id, draft, status, event.rsvpCount);
        }
        await loadEvents();
        showToast(`Updated "${draft.title.trim()}" on Jamboree.`);
      } finally {
        setSavingOrganiserForm(false);
      }
    },
    [user, isAdmin, loadEvents, showToast],
  );

  const handlePublishPending = useCallback(
    async (eventId: string) => {
      if (!user || !isAdmin) return;
      setModeratingId(eventId);
      try {
        await updateEventStatus(eventId, 'published');
        await loadEvents();
        showToast('Event published to the home page.');
      } finally {
        setModeratingId(null);
      }
    },
    [user, isAdmin, loadEvents, showToast],
  );

  const handleDeleteEvent = useCallback(
    async (event: CampusEvent) => {
      if (!user || !isAdmin) return;
      setModeratingId(event.id);
      try {
        if (!event.isLocalSeed) {
          await deleteEventById(event.id);
        }
        if (SAMPLE_EVENTS.some((s) => s.id === event.id) && !deletedStarterIds.includes(event.id)) {
          const nextDeleted = [...deletedStarterIds, event.id];
          setDeletedStarterIds(nextDeleted);
          try {
            localStorage.setItem(DELETED_STARTER_IDS_KEY, JSON.stringify(nextDeleted));
          } catch {
            // Ignore storage error
          }
        }
        await loadEvents();
        showToast(`Deleted "${event.title}".`);
      } finally {
        setModeratingId(null);
      }
    },
    [user, isAdmin, deletedStarterIds, loadEvents, showToast],
  );

  const handleFetchEventAttendees = useCallback(
    async (event: CampusEvent): Promise<EventAttendee[]> => {
      const localReg = previewRegistrations[event.id];
      const localList: EventAttendee[] = localReg
        ? [
            {
              eventId: event.id,
              userId: localReg.userId,
              registrantName: localReg.registrantName,
              registrantEmail: localReg.registrantEmail,
              registrantGrade: localReg.registrantGrade,
              emailHash:
                localReg.emailHash || (await hashEmail(localReg.registrantEmail)),
              isLocalPreview: true,
            },
          ]
        : [];

      if (event.isLocalSeed) {
        return localList;
      }

      const cloudAttendees = await fetchEventAttendees(event.id);
      if (localList.length === 0) return cloudAttendees;

      const seenUserIds = new Set(cloudAttendees.map((a) => a.userId));
      return [
        ...cloudAttendees,
        ...localList.filter((a) => !seenUserIds.has(a.userId)),
      ].sort((a, b) => a.registrantName.localeCompare(b.registrantName));
    },
    [previewRegistrations],
  );

  const handleRemoveEventAttendee = useCallback(
    async (event: CampusEvent, attendee: EventAttendee) => {
      if (!user || !isAdmin) return;

      if (attendee.isLocalPreview || previewRegistrations[event.id]?.userId === attendee.userId) {
        const existingEntry = previewRegistrations[event.id];
        const nextMap = { ...previewRegistrations };
        delete nextMap[event.id];
        setPreviewRegistrations(nextMap);

        const removedHash =
          attendee.emailHash ||
          existingEntry?.emailHash ||
          (attendee.registrantEmail ? await hashEmail(attendee.registrantEmail) : null);

        const nextLocks = { ...previewEmailLocks };
        if (removedHash && nextLocks[event.id]) {
          nextLocks[event.id] = nextLocks[event.id].filter((h) => h !== removedHash);
        }
        setPreviewEmailLocks(nextLocks);

        try {
          localStorage.setItem(LOCAL_PREVIEW_REGISTRATIONS_KEY, JSON.stringify(nextMap));
          localStorage.setItem(LOCAL_PREVIEW_EMAIL_LOCKS_KEY, JSON.stringify(nextLocks));
        } catch {
          // Ignore storage quota
        }

        if (attendee.isLocalPreview && event.isLocalSeed) {
          showToast(`Removed ${attendee.registrantName} from "${event.title}".`);
          return;
        }
      }

      if (!event.isLocalSeed) {
        const { nextRsvpCount } = await removeEventAttendee(event.id, attendee);
        const applyCount = (item: CampusEvent) =>
          item.id === event.id
            ? {
                ...item,
                rsvpCount:
                  nextRsvpCount !== null ? nextRsvpCount : Math.max(0, item.rsvpCount - 1),
              }
            : item;

        setCloudPublished((prev) => prev.map(applyCount));
        setAdminEvents((prev) => prev.map(applyCount));
        await loadEvents();
        showToast(`Removed ${attendee.registrantName} from "${event.title}". Spot freed.`);
      }
    },
    [user, isAdmin, previewRegistrations, previewEmailLocks, loadEvents, showToast],
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFBF7] text-[#18181B]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FCFBF7]/92 backdrop-blur-md border-b border-[#EAE7DF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className="font-display text-2xl font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded-lg"
          >
            Jamboree
          </button>

          {/* Zone 2: 4 Concise Single-Line Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            <button
              type="button"
              onClick={() => setActiveTab('discover')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'discover'
                  ? 'border-[#F59E0B] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Campus Events
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'calendar'
                  ? 'border-[#F59E0B] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Calendar
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'schedule'
                  ? 'border-[#F59E0B] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              My Schedule ({mergedScheduleList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'manage'
                  ? 'border-[#F59E0B] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Admin
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={signOutUser}
                title="Sign out"
                className="px-4 py-2 rounded-xl border border-[#EAE7DF] bg-white text-xs font-semibold text-[#18181B] hover:bg-[#F4F1E8] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <span className="max-w-[120px] truncate">{user.displayName || 'Account'}</span>
                <LogOut className="w-3.5 h-3.5 text-[#52525B]" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy || !authReady}
                onClick={signInWithGoogle}
                className="px-4 py-2 rounded-xl border border-[#DADCE0] bg-white text-[#1F1F1F] text-xs font-semibold hover:bg-[#F8F9FA] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Secondary Navigation Strip */}
      <div className="md:hidden border-b border-[#EAE7DF] bg-white px-4 py-2 flex items-center gap-2 overflow-x-auto">
        {(
          [
            { id: 'discover', label: 'Events' },
            { id: 'calendar', label: 'Calendar' },
            { id: 'schedule', label: `Schedule (${mergedScheduleList.length})` },
            { id: 'manage', label: 'Admin' },
          ] as { id: ActiveTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#18181B] text-white'
                : 'text-[#52525B] hover:bg-[#FCFBF7]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
        {isAdmin && !hasCloudSeeded && (
          <div className="bg-[#FEF3C7]/60 border border-[#F59E0B]/40 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm font-medium text-[#78350F]">
              Staff Admin connected: Publish the 8 starter high school events to Cloud Firestore so all student RSVPs sync live.
            </p>
            <button
              type="button"
              disabled={seedingCloud}
              onClick={handleSeedCloud}
              className="px-4 py-2 rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-[#27272A] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{seedingCloud ? 'Publishing...' : 'Publish 8 Events to Cloud'}</span>
            </button>
          </div>
        )}

        {activeTab === 'discover' && (
          <>
            {/* Editorial 2-Column Hero Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
              <div className="lg:col-span-6 bg-white border border-[#EAE7DF] rounded-3xl p-7 sm:p-10 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#B45309] tracking-wide">
                    Douglass STEM &amp; Arts High School · Grades 9–12
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#18181B] tracking-tight leading-[1.08] mt-3">
                    Where high school talent builds, performs, and leads.
                  </h1>
                  <p className="mt-4 text-base text-[#52525B] leading-relaxed max-w-xl">
                    Explore robotics scrimmages, jazz and step showcases, varsity basketball, student union forums, and coding sprints across our secondary campus.
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <a
                    href="#events-feed"
                    className="px-5 py-3 rounded-xl bg-[#F59E0B] text-[#18181B] text-sm font-semibold hover:bg-[#D97706] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Browse {displayEvents.length} Campus Events
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveTab(isAdmin ? 'manage' : 'calendar')}
                    className="px-5 py-3 rounded-xl border border-[#EAE7DF] bg-[#FCFBF7] text-sm font-semibold text-[#18181B] hover:bg-[#F4F1E8] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <CalendarIcon className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                    <span>{isAdmin ? 'Manage Events' : 'View Calendar'}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-3xl overflow-hidden border border-[#EAE7DF] bg-[#F4F1E8] min-h-[280px] sm:min-h-[340px]">
                <img
                  src={HERO_IMAGE_PATH}
                  alt="African American high school students testing a competition robot inside a sunlit STEM studio"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </section>

            {/* Full-Width 4-Column Secondary Campus Summary Strip */}
            <section
              aria-label="Campus activity highlights"
              className="grid grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <div className="bg-white border border-[#EAE7DF] rounded-2xl p-5">
                <div className="font-display text-2xl font-bold text-[#18181B] tabular-nums">
                  {displayEvents.length}
                </div>
                <div className="text-xs font-medium text-[#52525B] mt-1">
                  Featured High School Events
                </div>
              </div>
              <div className="bg-white border border-[#EAE7DF] rounded-2xl p-5">
                <div className="font-display text-2xl font-bold text-[#18181B] tabular-nums">
                  5 Tracks
                </div>
                <div className="text-xs font-medium text-[#52525B] mt-1">
                  Sports, Clubs, Competitions, Arts, Academic
                </div>
              </div>
              <div className="bg-white border border-[#EAE7DF] rounded-2xl p-5">
                <div className="font-display text-2xl font-bold text-[#18181B] tabular-nums">
                  Grades 9–12
                </div>
                <div className="text-xs font-medium text-[#52525B] mt-1">
                  Secondary School Activities Only
                </div>
              </div>
              <div className="bg-white border border-[#EAE7DF] rounded-2xl p-5">
                <div className="font-display text-2xl font-bold text-[#18181B] tabular-nums">
                  {mergedScheduleList.length} Saved
                </div>
                <div className="text-xs font-medium text-[#52525B] mt-1">
                  Events in Your Personal Schedule
                </div>
              </div>
            </section>

            {/* Interactive Category Filter & Search Bar */}
            <section id="events-feed" className="space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div
                  role="tablist"
                  aria-label="Filter events by category"
                  className="flex items-center gap-1.5 p-1.5 bg-[#F2EFE8] rounded-2xl overflow-x-auto"
                >
                  {(['All', ...EVENT_CATEGORIES] as const).map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#18181B] shadow-sm'
                            : 'text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative flex-1 sm:w-72">
                    <Search
                      className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search robotics, jazz, room..."
                      aria-label="Search high school events"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#EAE7DF] bg-white text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('calendar')}
                    className="px-4 py-2.5 rounded-xl border border-[#EAE7DF] bg-white text-xs font-semibold text-[#18181B] hover:bg-[#F4F1E8] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <CalendarIcon className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                    <span>Calendar View</span>
                  </button>
                </div>
              </div>

              {loadingEvents && cloudPublished.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-[#EAE7DF] rounded-3xl p-3 h-[380px] animate-pulse"
                    >
                      <div className="aspect-[4/3] rounded-[14px] bg-[#F2EFE8]" />
                      <div className="p-2 mt-4 space-y-3">
                        <div className="h-3 w-32 bg-[#F2EFE8] rounded" />
                        <div className="h-5 w-4/5 bg-[#F2EFE8] rounded" />
                        <div className="h-4 w-full bg-[#F2EFE8] rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredEvents.length === 0 ? (
                <div className="bg-white border border-[#EAE7DF] rounded-3xl p-12 text-center">
                  <p className="font-display text-xl font-bold text-[#18181B]">
                    No matching high school events found
                  </p>
                  <p className="mt-2 text-sm text-[#52525B]">
                    Try clearing your search or switching back to all campus categories.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSearchQuery('');
                    }}
                    className="mt-5 px-5 py-2.5 rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-[#27272A] cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredEvents.map((evt) => (
                    <EventCard
                      key={evt.id}
                      event={evt}
                      isRegistered={rsvpedIdSet.has(evt.id)}
                      isBusy={busyEventId === evt.id}
                      onSelect={(item) => setSelectedEventId(item.id)}
                      onRegisterClick={handleRequestRegister}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'calendar' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab('discover')}
                className="px-4 py-2 rounded-xl border border-[#EAE7DF] bg-white text-xs font-semibold text-[#18181B] hover:bg-[#F4F1E8] inline-flex items-center gap-2 cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4 text-[#D97706]" />
                <span>Back to Event Cards</span>
              </button>
            </div>
            <CalendarView
              events={displayEvents}
              rsvpedIds={rsvpedIdSet}
              onSelectEvent={(evt) => setSelectedEventId(evt.id)}
            />
          </div>
        )}

        {activeTab === 'schedule' && (
          <ScheduleView
            events={displayEvents}
            rsvpList={mergedScheduleList}
            busyEventId={busyEventId}
            onSelectEvent={(evt) => setSelectedEventId(evt.id)}
            onRemoveRsvp={handleRemoveScheduleRsvp}
            onBrowseEvents={() => setActiveTab('discover')}
          />
        )}

        {activeTab === 'manage' && (
          <ManageEventsView
            events={organiserEvents}
            hasCloudSeeded={hasCloudSeeded}
            seeding={seedingCloud}
            savingForm={savingOrganiserForm}
            moderatingId={moderatingId}
            onSeedEvents={handleSeedCloud}
            onCreateEvent={handleCreateEvent}
            onUpdateEvent={handleUpdateEvent}
            onPublishPending={handlePublishPending}
            onDeleteEvent={handleDeleteEvent}
            onFetchAttendees={handleFetchEventAttendees}
            onRemoveAttendee={handleRemoveEventAttendee}
            onBrowseHome={() => setActiveTab('discover')}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#EAE7DF] bg-white/70 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="font-display text-lg font-bold text-[#18181B]">Jamboree</span>
            <p className="text-xs text-[#71717A] mt-1">
              Douglass STEM &amp; Arts High School · Secondary School Student Activities Portal
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#52525B]">
            <button
              type="button"
              onClick={() => setActiveTab('discover')}
              className="hover:text-[#18181B] cursor-pointer"
            >
              Campus Events
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="hover:text-[#18181B] cursor-pointer"
            >
              Calendar
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="hover:text-[#18181B] cursor-pointer"
            >
              My Schedule
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className="hover:text-[#18181B] cursor-pointer"
            >
              Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Detail & Registration Modals */}
      <EventDetailModal
        event={selectedEvent}
        isRegistered={selectedEvent ? rsvpedIdSet.has(selectedEvent.id) : false}
        isBusy={selectedEvent ? busyEventId === selectedEvent.id : false}
        onClose={() => setSelectedEventId(null)}
        onRegisterClick={handleRequestRegister}
      />

      <RegisterModal
        event={registerEvent}
        defaultFullName={profile?.displayName || user?.displayName || ''}
        defaultEmail={user?.email || ''}
        defaultGrade={
          profile?.gradeLevel &&
          STUDENT_GRADES.includes(profile.gradeLevel as StudentGrade)
            ? (profile.gradeLevel as StudentGrade)
            : ''
        }
        existingRegistration={
          registerEvent
            ? rsvps[registerEvent.id] || previewRegistrations[registerEvent.id] || null
            : null
        }
        hasWorkspaceToken={Boolean(workspaceToken)}
        submitting={registerEvent ? busyEventId === registerEvent.id : false}
        onClose={() => setRegisterEventId(null)}
        onAuthorizeWorkspace={connectWorkspace}
        onCheckDuplicateEmail={handleCheckDuplicateEmail}
        onSubmit={handleSubmitRegistration}
        onRetryWorkspace={handleRetryWorkspace}
        onCancelRegistration={handleCancelRegistration}
      />

      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#18181B] text-white px-4 py-3 rounded-2xl shadow-lg text-xs font-medium flex items-center gap-2.5"
        >
          <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
