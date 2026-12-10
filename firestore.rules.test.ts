/**
 * Phase 0 Dirty Dozen Security Invariant Verification Suite
 * Mirrors the exact constraints enforced in firestore.rules and firebase-blueprint.json.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: 'Shadow Field Injection on Event Create',
    payload: { id: 'evt_1', isFeatured: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Identity Spoofing on Event Create',
    payload: { id: 'evt_2', createdBy: 'other_student_uid' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Self-Publishing Bypass by Student',
    payload: { id: 'evt_3', status: 'published' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'RSVP Count Tampering on Create',
    payload: { id: 'evt_4', rsvpCount: 500 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Unverified Email Write',
    payload: { emailVerified: false },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Document ID Poisoning',
    payload: { id: '../admin/override'.repeat(20) },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Client-Forged Timestamp',
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Non-Atomic RSVP Counter Drift',
    payload: { rsvpCount: 42, batchHasRsvpDoc: false },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Archived Event Mutation by Non-Admin',
    payload: { status: 'archived', title: 'Hijacked Title' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Cross-User PII Read Leak',
    payload: { path: '/users/other_uid/private/info' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Privilege Escalation on Admins Collection',
    payload: { path: '/admins/self_uid', role: 'staff_admin' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    name: 'Unfiltered Blanket Events List Query',
    payload: { query: 'collection(db, "events")' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
] as const;

export function assertValidEventId(id: string): boolean {
  return id.length >= 2 && id.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(id);
}
