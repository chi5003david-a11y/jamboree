# Jamboree Security Specification (Phase 0)

## 1. Data Invariants
1. **Event Ownership & Lifecycle**: Every `CampusEvent` has an immutable `createdBy` UID matching the authenticated creator on creation, server-validated `createdAt`/`updatedAt` timestamps (`request.time`), and a strict lifecycle (`pending` -> `published` -> `archived`). Non-admin students may only submit events with `status: 'pending'` and `rsvpCount: 0`.
2. **Atomic RSVP Integrity**: Creating or deleting `/users/{userId}/rsvps/{eventId}` is bound atomically via `getAfter` to incrementing or decrementing `rsvpCount` by exactly `1` on `/events/{eventId}`, preventing counter spoofing or ghost RSVPs.
3. **PII Isolation**: User email addresses are stored exclusively at `/users/{userId}/private/info` and are readable only by the owner or a verified staff admin.
4. **Query Enforcer**: `allow list` on `/events/{eventId}` explicitly inspects `resource.data.status == 'published'` or owner/admin identity—never delegating filtering to the client.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Event Create**: Adding `isFeatured: true` or `adminOverride: true` to a `CampusEvent` payload. Rejected by `hasOnly(...)`.
2. **Identity Spoofing on Event Create**: Setting `createdBy` to another student's UID. Rejected by `incoming().createdBy == request.auth.uid`.
3. **Self-Publishing Bypass**: Non-admin student submitting `status: 'published'` directly on create. Rejected by `isAdmin() || incoming().status == 'pending'`.
4. **RSVP Count Tampering on Create**: Submitting `rsvpCount: 500` on a new event. Rejected by `incoming().rsvpCount == 0`.
5. **Unverified Email Write**: Attempting write when `request.auth.token.email_verified == false`. Rejected by `isVerifiedUser()`.
6. **Document ID Poisoning**: Using a 1.5KB string or path-traversal characters in `{eventId}`. Rejected by `isValidId(eventId)`.
7. **Timestamp Forgery**: Passing a backdated client timestamp for `createdAt` or `updatedAt`. Rejected by `== request.time`.
8. **RSVP Counter Drift (Non-Atomic)**: Incrementing `rsvpCount` on `/events/{eventId}` without creating a matching `/users/{uid}/rsvps/{eventId}` doc in the same batch. Rejected by `existsAfter(...)`.
9. **Archived Event Mutation by Non-Admin**: Updating an event after `status == 'archived'`. Rejected by terminal state guard.
10. **PII Read Leak**: Non-owner authenticated student reading `/users/{otherUid}/private/info`. Rejected by `isOwner(userId) || isAdmin()`.
11. **Privilege Escalation on Admin Collection**: Non-admin user creating `/admins/{myUid}`. Rejected by `isAdmin()`.
12. **Blanket Unfiltered List Query**: Querying `/events` without filtering `status == 'published'` as a non-admin. Rejected by `resource.data` enforcement in `allow list`.
