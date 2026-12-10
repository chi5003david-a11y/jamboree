import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import { SAMPLE_EVENTS } from '../data/sampleEvents';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import {
  hashEmail,
  sanitizeSlugId,
  validateEventDraft,
  validateRegistrationForm,
  type EventDraftInput,
} from './validation';
import type { CampusEvent, EventAttendee, EventStatus, RegistrationFormInput } from '../types/jamboree';

export class RegistrationBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RegistrationBlockedError';
  }
}

export async function fetchPublishedEvents(): Promise<CampusEvent[]> {
  try {
    const q = query(
      collection(db, 'events'),
      where('status', '==', 'published'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CampusEvent), isLocalSeed: false }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'events');
  }
}

export async function fetchUserCreatedEvents(uid: string): Promise<CampusEvent[]> {
  try {
    const q = query(
      collection(db, 'events'),
      where('createdBy', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CampusEvent), isLocalSeed: false }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'events');
  }
}

export async function fetchAllEventsForAdmin(): Promise<CampusEvent[]> {
  try {
    const q = query(collection(db, 'events'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CampusEvent), isLocalSeed: false }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'events');
  }
}

export async function seedOfficialEventsToCloud(adminUser: User): Promise<number> {
  const batch = writeBatch(db);
  const creatorName = (adminUser.displayName || 'Staff Administrator').slice(0, 80);

  for (const evt of SAMPLE_EVENTS) {
    const ref = doc(db, 'events', evt.id);
    batch.set(ref, {
      id: evt.id,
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
      rsvpCount: 0,
      status: 'published',
      createdBy: adminUser.uid,
      createdByName: creatorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return SAMPLE_EVENTS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'events');
  }
}

export async function isEmailRegisteredForEvent(eventId: string, email: string): Promise<boolean> {
  const emailHash = await hashEmail(email);
  const path = `events/${eventId}/registrations/${emailHash}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'registrations', emailHash));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function registerForEvent(
  event: CampusEvent,
  uid: string,
  form: RegistrationFormInput,
): Promise<{ emailHash: string; nextRsvpCount: number }> {
  const errors = validateRegistrationForm(form);
  if (Object.keys(errors).length > 0) {
    throw new RegistrationBlockedError(Object.values(errors)[0]);
  }

  const emailHash = await hashEmail(form.email);
  const rsvpRef = doc(db, 'users', uid, 'rsvps', event.id);
  const eventRef = doc(db, 'events', event.id);
  const regLockRef = doc(db, 'events', event.id, 'registrations', emailHash);
  const attendeeRef = doc(db, 'events', event.id, 'attendees', uid);

  try {
    const nextRsvpCount = await runTransaction(db, async (transaction) => {
      const [eventSnap, rsvpSnap, regLockSnap] = await Promise.all([
        transaction.get(eventRef),
        transaction.get(rsvpRef),
        transaction.get(regLockRef),
      ]);

      if (!eventSnap.exists()) {
        throw new RegistrationBlockedError('This event is no longer available.');
      }

      const eventData = eventSnap.data() as CampusEvent;
      if (eventData.status !== 'published') {
        throw new RegistrationBlockedError('This event is not open for registration.');
      }

      if (rsvpSnap.exists()) {
        throw new RegistrationBlockedError('You are already registered for this event.');
      }

      if (regLockSnap.exists()) {
        throw new RegistrationBlockedError('This email address is already registered for this event.');
      }

      if (eventData.rsvpCount >= eventData.capacity) {
        throw new RegistrationBlockedError('Event Full: no spots remain for this event.');
      }

      const updatedCount = eventData.rsvpCount + 1;
      const trimmedName = form.fullName.trim().slice(0, 80);
      const trimmedEmail = form.email.trim().slice(0, 160);

      transaction.set(rsvpRef, {
        eventId: event.id,
        userId: uid,
        eventTitle: event.title.slice(0, 100),
        category: event.category,
        dateISO: event.dateISO,
        timeLabel: event.timeLabel.slice(0, 48),
        location: event.location.slice(0, 80),
        registrantName: trimmedName,
        registrantEmail: trimmedEmail,
        registrantGrade: form.grade,
        emailHash,
        createdAt: serverTimestamp(),
      });

      transaction.set(regLockRef, {
        eventId: event.id,
        emailHash,
        userId: uid,
        createdAt: serverTimestamp(),
      });

      transaction.set(attendeeRef, {
        eventId: event.id,
        userId: uid,
        registrantName: trimmedName,
        registrantEmail: trimmedEmail,
        registrantGrade: form.grade,
        emailHash,
        createdAt: serverTimestamp(),
      });

      transaction.update(eventRef, {
        rsvpCount: updatedCount,
        updatedAt: serverTimestamp(),
      });

      return updatedCount;
    });

    return { emailHash, nextRsvpCount };
  } catch (error) {
    if (error instanceof RegistrationBlockedError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/rsvps/${event.id}`);
  }
}

export async function unregisterFromEvent(
  eventId: string,
  uid: string,
): Promise<{ nextRsvpCount: number | null }> {
  const rsvpRef = doc(db, 'users', uid, 'rsvps', eventId);
  const eventRef = doc(db, 'events', eventId);
  const attendeeRef = doc(db, 'events', eventId, 'attendees', uid);

  try {
    const nextRsvpCount = await runTransaction(db, async (transaction) => {
      const [rsvpSnap, eventSnap, attendeeSnap] = await Promise.all([
        transaction.get(rsvpRef),
        transaction.get(eventRef),
        transaction.get(attendeeRef),
      ]);

      if (!rsvpSnap.exists()) {
        return eventSnap.exists() ? ((eventSnap.data() as CampusEvent).rsvpCount ?? 0) : null;
      }

      const existingRsvp = rsvpSnap.data() as { emailHash?: string };
      const emailHash = typeof existingRsvp.emailHash === 'string' ? existingRsvp.emailHash : null;

      let lockExists = false;
      const regLockRef = emailHash ? doc(db, 'events', eventId, 'registrations', emailHash) : null;
      if (regLockRef) {
        const lockSnap = await transaction.get(regLockRef);
        lockExists = lockSnap.exists();
      }

      transaction.delete(rsvpRef);

      if (attendeeSnap.exists()) {
        transaction.delete(attendeeRef);
      }

      if (regLockRef && lockExists) {
        transaction.delete(regLockRef);
      }

      if (eventSnap.exists()) {
        const currentCount = (eventSnap.data() as CampusEvent).rsvpCount ?? 0;
        const updatedCount = Math.max(0, currentCount - 1);
        transaction.update(eventRef, {
          rsvpCount: updatedCount,
          updatedAt: serverTimestamp(),
        });
        return updatedCount;
      }

      return null;
    });

    return { nextRsvpCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/rsvps/${eventId}`);
  }
}

export async function fetchEventAttendees(eventId: string): Promise<EventAttendee[]> {
  const path = `events/${eventId}/attendees`;
  try {
    const q = query(
      collection(db, 'events', eventId, 'attendees'),
      where('eventId', '==', eventId),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as EventAttendee), isLocalPreview: false }))
      .sort((a, b) => a.registrantName.localeCompare(b.registrantName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function removeEventAttendee(
  eventId: string,
  attendee: EventAttendee,
): Promise<{ nextRsvpCount: number | null }> {
  const attendeeRef = doc(db, 'events', eventId, 'attendees', attendee.userId);
  const rsvpRef = doc(db, 'users', attendee.userId, 'rsvps', eventId);
  const eventRef = doc(db, 'events', eventId);
  const emailHash = attendee.emailHash ? attendee.emailHash : await hashEmail(attendee.registrantEmail);
  const regLockRef = emailHash ? doc(db, 'events', eventId, 'registrations', emailHash) : null;

  try {
    const nextRsvpCount = await runTransaction(db, async (transaction) => {
      const [attendeeSnap, rsvpSnap, eventSnap, lockSnap] = await Promise.all([
        transaction.get(attendeeRef),
        transaction.get(rsvpRef),
        transaction.get(eventRef),
        regLockRef ? transaction.get(regLockRef) : Promise.resolve(null),
      ]);

      const hadRegistration = attendeeSnap.exists() || rsvpSnap.exists();

      if (attendeeSnap.exists()) {
        transaction.delete(attendeeRef);
      }
      if (rsvpSnap.exists()) {
        transaction.delete(rsvpRef);
      }
      if (regLockRef && lockSnap?.exists()) {
        transaction.delete(regLockRef);
      }

      if (eventSnap.exists()) {
        const currentCount = (eventSnap.data() as CampusEvent).rsvpCount ?? 0;
        const updatedCount = hadRegistration ? Math.max(0, currentCount - 1) : currentCount;
        if (hadRegistration && updatedCount !== currentCount) {
          transaction.update(eventRef, {
            rsvpCount: updatedCount,
            updatedAt: serverTimestamp(),
          });
        }
        return updatedCount;
      }

      return null;
    });

    return { nextRsvpCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}/attendees/${attendee.userId}`);
  }
}

export async function createCampusEvent(
  draft: EventDraftInput,
  user: User,
  isAdmin: boolean,
): Promise<CampusEvent> {
  const errors = validateEventDraft(draft);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const newId = sanitizeSlugId(draft.title);
  const status: EventStatus = isAdmin ? 'published' : 'pending';
  const payload = {
    id: newId,
    title: draft.title.trim().slice(0, 100),
    category: draft.category,
    dateISO: draft.dateISO.trim(),
    timeLabel: draft.timeLabel.trim().slice(0, 48),
    location: draft.location.trim().slice(0, 80),
    shortDescription: draft.shortDescription.trim().slice(0, 220),
    fullDetails: draft.fullDetails.trim().slice(0, 1200),
    organizer: draft.organizer.trim().slice(0, 80),
    gradeScope: draft.gradeScope.trim().slice(0, 40),
    imageKey: draft.imageKey,
    capacity: Math.trunc(draft.capacity),
    rsvpCount: 0,
    status,
    createdBy: user.uid,
    createdByName: (user.displayName || 'Douglass Student').slice(0, 80),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'events', newId), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isLocalSeed: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${newId}`);
  }
}

export async function updateCampusEvent(
  eventId: string,
  draft: EventDraftInput,
  status: EventStatus,
  currentRsvpCount: number,
): Promise<void> {
  const errors = validateEventDraft(draft);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const nextCapacity = Math.trunc(draft.capacity);
  if (nextCapacity < currentRsvpCount) {
    throw new Error(
      `Capacity cannot be lower than current registrations (${currentRsvpCount}).`,
    );
  }

  try {
    await updateDoc(doc(db, 'events', eventId), {
      title: draft.title.trim().slice(0, 100),
      category: draft.category,
      dateISO: draft.dateISO.trim(),
      timeLabel: draft.timeLabel.trim().slice(0, 48),
      location: draft.location.trim().slice(0, 80),
      shortDescription: draft.shortDescription.trim().slice(0, 220),
      fullDetails: draft.fullDetails.trim().slice(0, 1200),
      organizer: draft.organizer.trim().slice(0, 80),
      gradeScope: draft.gradeScope.trim().slice(0, 40),
      imageKey: draft.imageKey,
      capacity: nextCapacity,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function upsertStarterEventToCloud(
  eventId: string,
  draft: EventDraftInput,
  status: EventStatus,
  adminUser: User,
): Promise<void> {
  const errors = validateEventDraft(draft);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  try {
    await setDoc(doc(db, 'events', eventId), {
      id: eventId,
      title: draft.title.trim().slice(0, 100),
      category: draft.category,
      dateISO: draft.dateISO.trim(),
      timeLabel: draft.timeLabel.trim().slice(0, 48),
      location: draft.location.trim().slice(0, 80),
      shortDescription: draft.shortDescription.trim().slice(0, 220),
      fullDetails: draft.fullDetails.trim().slice(0, 1200),
      organizer: draft.organizer.trim().slice(0, 80),
      gradeScope: draft.gradeScope.trim().slice(0, 40),
      imageKey: draft.imageKey,
      capacity: Math.trunc(draft.capacity),
      rsvpCount: 0,
      status,
      createdBy: adminUser.uid,
      createdByName: (adminUser.displayName || 'Staff Administrator').slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${eventId}`);
  }
}

export async function updateEventStatus(eventId: string, status: EventStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'events', eventId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function deleteEventById(eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
  }
}

export function downloadEventIcs(event: {
  id: string;
  title: string;
  dateISO: string;
  timeLabel: string;
  location: string;
  shortDescription?: string;
}): void {
  const cleanDate = event.dateISO.replace(/-/g, '');
  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jamboree//High School Events//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@jamboree.highschool`,
    `DTSTAMP:${cleanDate}T120000Z`,
    `DTSTART;VALUE=DATE:${cleanDate}`,
    `SUMMARY:${event.title}`,
    `LOCATION:${event.location}`,
    `DESCRIPTION:${event.timeLabel}${event.shortDescription ? ' - ' + event.shortDescription : ''}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${event.id}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
