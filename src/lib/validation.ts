import type { EventCategory, GradeLevel, RegistrationFormInput, StudentGrade } from '../types/jamboree';

// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  idMin: 2,
  idMax: 64,
  titleMin: 3,
  titleMax: 100,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  timeLabelMin: 3,
  timeLabelMax: 48,
  locationMin: 2,
  locationMax: 80,
  shortDescriptionMin: 10,
  shortDescriptionMax: 220,
  fullDetailsMin: 10,
  fullDetailsMax: 1200,
  organizerMin: 2,
  organizerMax: 80,
  gradeScopeMin: 3,
  gradeScopeMax: 40,
  imageKeyMin: 2,
  imageKeyMax: 64,
  capacityMin: 1,
  capacityMax: 5000,
  createdByNameMin: 1,
  createdByNameMax: 80,
  displayNameMax: 80,
  photoUrlMax: 500,
  emailMin: 5,
  emailMax: 160,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  registrantNameMin: 2,
  registrantNameMax: 80,
} as const;

export const EVENT_CATEGORIES: readonly EventCategory[] = [
  'Sports',
  'Clubs',
  'Competitions',
  'Arts',
  'Academic',
] as const;

export const STUDENT_GRADES: readonly StudentGrade[] = [
  '7th Grade',
  '8th Grade',
  '9th Grade',
  '10th Grade',
  '11th Grade',
  '12th Grade',
] as const;

export const GRADE_LEVELS: readonly GradeLevel[] = [
  ...STUDENT_GRADES,
  'Staff / Advisor',
] as const;

export interface EventDraftInput {
  title: string;
  category: EventCategory;
  dateISO: string;
  timeLabel: string;
  location: string;
  shortDescription: string;
  fullDetails: string;
  organizer: string;
  gradeScope: string;
  imageKey: string;
  capacity: number;
}

export function validateRegistrationForm(input: RegistrationFormInput): Record<string, string> {
  const errors: Record<string, string> = {};

  const fullName = input.fullName.trim();
  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (
    fullName.length < BLUEPRINT_LIMITS.registrantNameMin ||
    fullName.length > BLUEPRINT_LIMITS.registrantNameMax
  ) {
    errors.fullName = `Full name must be between ${BLUEPRINT_LIMITS.registrantNameMin} and ${BLUEPRINT_LIMITS.registrantNameMax} characters.`;
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = 'Email address is required.';
  } else if (
    email.length < BLUEPRINT_LIMITS.emailMin ||
    email.length > BLUEPRINT_LIMITS.emailMax ||
    !BLUEPRINT_LIMITS.emailPattern.test(email)
  ) {
    errors.email = 'Please enter a valid email address (for example, name@school.edu).';
  }

  if (!input.grade || !STUDENT_GRADES.includes(input.grade)) {
    errors.grade = 'Please select your grade.';
  }

  return errors;
}

export function validateEventDraft(input: EventDraftInput): Record<string, string> {
  const errors: Record<string, string> = {};

  const title = input.title.trim();
  if (title.length < BLUEPRINT_LIMITS.titleMin || title.length > BLUEPRINT_LIMITS.titleMax) {
    errors.title = `Title must be between ${BLUEPRINT_LIMITS.titleMin} and ${BLUEPRINT_LIMITS.titleMax} characters.`;
  }

  if (!EVENT_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid high school activity category.';
  }

  if (!BLUEPRINT_LIMITS.datePattern.test(input.dateISO.trim())) {
    errors.dateISO = 'Date must follow YYYY-MM-DD format.';
  }

  const timeLabel = input.timeLabel.trim();
  if (timeLabel.length < BLUEPRINT_LIMITS.timeLabelMin || timeLabel.length > BLUEPRINT_LIMITS.timeLabelMax) {
    errors.timeLabel = `Time must be between ${BLUEPRINT_LIMITS.timeLabelMin} and ${BLUEPRINT_LIMITS.timeLabelMax} characters.`;
  }

  const location = input.location.trim();
  if (location.length < BLUEPRINT_LIMITS.locationMin || location.length > BLUEPRINT_LIMITS.locationMax) {
    errors.location = `Location must be between ${BLUEPRINT_LIMITS.locationMin} and ${BLUEPRINT_LIMITS.locationMax} characters.`;
  }

  const shortDesc = input.shortDescription.trim();
  if (
    shortDesc.length < BLUEPRINT_LIMITS.shortDescriptionMin ||
    shortDesc.length > BLUEPRINT_LIMITS.shortDescriptionMax
  ) {
    errors.shortDescription = `Short description must be between ${BLUEPRINT_LIMITS.shortDescriptionMin} and ${BLUEPRINT_LIMITS.shortDescriptionMax} characters.`;
  }

  const details = input.fullDetails.trim();
  if (details.length < BLUEPRINT_LIMITS.fullDetailsMin || details.length > BLUEPRINT_LIMITS.fullDetailsMax) {
    errors.fullDetails = `Full details must be between ${BLUEPRINT_LIMITS.fullDetailsMin} and ${BLUEPRINT_LIMITS.fullDetailsMax} characters.`;
  }

  const organizer = input.organizer.trim();
  if (organizer.length < BLUEPRINT_LIMITS.organizerMin || organizer.length > BLUEPRINT_LIMITS.organizerMax) {
    errors.organizer = `Organizer must be between ${BLUEPRINT_LIMITS.organizerMin} and ${BLUEPRINT_LIMITS.organizerMax} characters.`;
  }

  const gradeScope = input.gradeScope.trim();
  if (
    gradeScope.length < BLUEPRINT_LIMITS.gradeScopeMin ||
    gradeScope.length > BLUEPRINT_LIMITS.gradeScopeMax
  ) {
    errors.gradeScope = `Grade scope must be between ${BLUEPRINT_LIMITS.gradeScopeMin} and ${BLUEPRINT_LIMITS.gradeScopeMax} characters.`;
  }

  if (
    !Number.isInteger(input.capacity) ||
    input.capacity < BLUEPRINT_LIMITS.capacityMin ||
    input.capacity > BLUEPRINT_LIMITS.capacityMax
  ) {
    errors.capacity = `Capacity must be a whole number from ${BLUEPRINT_LIMITS.capacityMin} to ${BLUEPRINT_LIMITS.capacityMax}.`;
  }

  if (!BLUEPRINT_LIMITS.idPattern.test(input.imageKey)) {
    errors.imageKey = 'Select a valid cover visual.';
  }

  return errors;
}

export function sanitizeSlugId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 44);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `evt_${cleaned || 'campus'}_${suffix}`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function hashEmail(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const bytes = new TextEncoder().encode(normalized);

  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic 256-bit fallback if WebCrypto SubtleCrypto is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0xdeadbeef;
  let h4 = 0xcafebabe;
  for (let i = 0; i < bytes.length; i += 1) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (ch * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (ch + 0x9e3779b9), 0x27d4eb2f) >>> 0;
  }
  const part = (n: number) => n.toString(16).padStart(8, '0');
  return `${part(h1)}${part(h2)}${part(h3)}${part(h4)}${part(h1 ^ h3)}${part(h2 ^ h4)}${part(h1 ^ h2)}${part(h3 ^ h4)}`;
}
