import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import { formatLongDate } from '../lib/dateUtils';
import { downloadEventIcs } from '../lib/jamboreeService';
import { BLUEPRINT_LIMITS, STUDENT_GRADES, validateRegistrationForm } from '../lib/validation';
import type { WorkspaceSyncResult } from '../lib/workspaceService';
import type {
  CampusEvent,
  EventRsvp,
  RegistrationFormInput,
  StudentGrade,
} from '../types/jamboree';

export interface RegistrationSubmitResult {
  registration: RegistrationFormInput;
  workspace: WorkspaceSyncResult | null;
}

interface RegisterModalProps {
  event: CampusEvent | null;
  defaultFullName: string;
  defaultEmail: string;
  defaultGrade: StudentGrade | '';
  existingRegistration?: EventRsvp | null;
  hasWorkspaceToken: boolean;
  submitting: boolean;
  onClose: () => void;
  onAuthorizeWorkspace: () => Promise<string | null>;
  onCheckDuplicateEmail: (event: CampusEvent, email: string) => Promise<boolean>;
  onSubmit: (
    event: CampusEvent,
    form: RegistrationFormInput,
    tokenOverride?: string | null,
  ) => Promise<RegistrationSubmitResult>;
  onRetryWorkspace: (
    event: CampusEvent,
    form: RegistrationFormInput,
  ) => Promise<WorkspaceSyncResult>;
  onCancelRegistration: (event: CampusEvent) => Promise<void>;
}

export function RegisterModal({
  event,
  defaultFullName,
  defaultEmail,
  defaultGrade,
  existingRegistration,
  hasWorkspaceToken,
  submitting,
  onClose,
  onAuthorizeWorkspace,
  onCheckDuplicateEmail,
  onSubmit,
  onRetryWorkspace,
  onCancelRegistration,
}: RegisterModalProps) {
  const [form, setForm] = useState<RegistrationFormInput>({
    fullName: '',
    email: '',
    grade: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [result, setResult] = useState<RegistrationSubmitResult | null>(null);
  const [retryingWorkspace, setRetryingWorkspace] = useState(false);

  useEffect(() => {
    if (!event) return;
    setForm({
      fullName: existingRegistration?.registrantName || defaultFullName || '',
      email: existingRegistration?.registrantEmail || defaultEmail || '',
      grade: existingRegistration?.registrantGrade || defaultGrade || '',
    });
    setErrors({});
    setSubmitError(null);
    setCheckingDuplicate(false);
    setAwaitingConfirm(false);
    setResult(null);
  }, [event, defaultFullName, defaultEmail, defaultGrade, existingRegistration]);

  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  const spotsLeft = Math.max(0, event.capacity - event.rsvpCount);
  const isFull = spotsLeft === 0;

  const handleValidateAndReview = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (isFull) {
      setSubmitError('Event Full: all spots for this event have been filled.');
      return;
    }

    const nextErrors = validateRegistrationForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setCheckingDuplicate(true);
    try {
      const alreadyUsed = await onCheckDuplicateEmail(event, form.email);
      if (alreadyUsed) {
        setErrors({ email: 'This email address is already registered for this event.' });
        return;
      }
      setAwaitingConfirm(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to verify registration availability.',
      );
    } finally {
      setCheckingDuplicate(false);
    }
  };

  const handleConfirmAndExecute = async () => {
    setSubmitError(null);
    if (isFull) {
      setSubmitError('Event Full: all spots for this event have been filled.');
      return;
    }

    const cleanedForm: RegistrationFormInput = {
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      grade: form.grade,
    };

    try {
      let tokenToUse: string | null = null;
      if (!hasWorkspaceToken) {
        tokenToUse = await onAuthorizeWorkspace();
      }
      const outcome = await onSubmit(event, cleanedForm, tokenToUse);
      setResult(outcome);
      setAwaitingConfirm(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to complete registration.');
    }
  };

  const handleRetrySync = async () => {
    if (!result) return;
    setRetryingWorkspace(true);
    try {
      const ws = await onRetryWorkspace(event, result.registration);
      setResult({ ...result, workspace: ws });
    } finally {
      setRetryingWorkspace(false);
    }
  };

  const handleCancel = async () => {
    setSubmitError(null);
    try {
      await onCancelRegistration(event);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to cancel registration.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#18181B]/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#EAE7DF] rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F2EFE8]">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#52525B]">
              <span className="font-semibold text-[#B45309]">{event.category}</span>
              <span aria-hidden="true" className="text-[#D4D0C5]">·</span>
              <span className="font-mono tabular-nums">{formatLongDate(event.dateISO)}</span>
            </div>
            <h2
              id="register-modal-title"
              className="font-display text-2xl font-bold text-[#18181B] mt-1.5 leading-snug"
            >
              {result
                ? 'Registration Confirmed'
                : awaitingConfirm
                  ? 'Confirm Email & Calendar Reminder'
                  : existingRegistration
                    ? 'Your Event Registration'
                    : 'Register for Event'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close registration modal"
            onClick={onClose}
            className="w-10 h-10 rounded-xl border border-[#EAE7DF] flex items-center justify-center text-[#18181B] hover:bg-[#FCFBF7] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 p-3.5 rounded-2xl bg-[#FCFBF7] border border-[#EAE7DF]">
          <p className="font-display font-bold text-sm text-[#18181B]">{event.title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52525B]">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#D97706]" />
              {event.timeLabel}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#D97706]" />
              {event.location}
            </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                isFull ? 'text-[#DC2626]' : 'text-[#047857]'
              }`}
            >
              {isFull
                ? 'Event Full · 0 spots left'
                : `${spotsLeft} of ${event.capacity} ${spotsLeft === 1 ? 'spot' : 'spots'} left`}
            </span>
          </div>
        </div>

        {result ? (
          <div className="mt-5 space-y-4">
            <div className="p-4 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-display text-sm font-bold">
                    You&apos;re registered for {event.title}!
                  </p>
                  <p className="mt-1 text-xs text-[#047857]">
                    {result.registration.fullName} · {result.registration.grade} · {result.registration.email}
                  </p>
                </div>
              </div>
            </div>

            {result.workspace && (
              <div className="p-4 rounded-2xl bg-[#FCFBF7] border border-[#EAE7DF] space-y-3 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {result.workspace.emailSent ? (
                      <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-semibold text-[#18181B]">
                        {result.workspace.emailSent
                          ? `Confirmation email sent to ${result.registration.email}`
                          : 'Gmail alert could not be delivered'}
                      </p>
                      {result.workspace.emailError && (
                        <p className="text-[#991B1B] mt-0.5">{result.workspace.emailError}</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3 pt-2 border-t border-[#EAE7DF]">
                  <div className="flex items-start gap-2.5">
                    {result.workspace.calendarAdded ? (
                      <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-semibold text-[#18181B]">
                        {result.workspace.calendarAdded
                          ? 'Added to Google Calendar (reminders: 1 day & 1 hour before)'
                          : 'Google Calendar reminder was not added'}
                      </p>
                      {result.workspace.calendarError && (
                        <p className="text-[#991B1B] mt-0.5">{result.workspace.calendarError}</p>
                      )}
                    </div>
                  </div>
                  {result.workspace.calendarLink && (
                    <a
                      href={result.workspace.calendarLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#B45309] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {(!result.workspace.emailSent || !result.workspace.calendarAdded) && (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={retryingWorkspace}
                      onClick={handleRetrySync}
                      className="px-3.5 py-2 rounded-xl bg-[#FEF3C7] text-[#92400E] text-xs font-semibold hover:bg-[#FDE68A] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${retryingWorkspace ? 'animate-spin' : ''}`} />
                      <span>{retryingWorkspace ? 'Retrying...' : 'Retry Gmail & Calendar Sync'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => downloadEventIcs(event)}
                className="px-4 py-2.5 rounded-xl border border-[#EAE7DF] bg-white text-xs font-semibold text-[#18181B] hover:bg-[#FCFBF7] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download .ics Backup</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] whitespace-nowrap cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : awaitingConfirm ? (
          <div className="mt-5 space-y-5">
            {submitError && (
              <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
                {submitError}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-[#FEF3C7]/45 border border-[#F59E0B]/40 space-y-3">
              <p className="text-xs font-semibold text-[#78350F]">
                Please confirm the following actions for your registration:
              </p>
              <ul className="space-y-2 text-xs text-[#78350F]">
                <li className="flex items-start gap-2">
                  <Mail className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                  <span>
                    Send an event confirmation email via <strong>Gmail</strong> to{' '}
                    <strong>{form.email.trim()}</strong>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <BellRing className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                  <span>
                    Add <strong>{event.title}</strong> to your <strong>Google Calendar</strong> with
                    reminders <strong>1 day</strong> and <strong>1 hour</strong> before start time
                  </span>
                </li>
              </ul>

              {!hasWorkspaceToken && (
                <p className="text-[11px] text-[#92400E] pt-1 border-t border-[#F59E0B]/25">
                  Clicking confirm will ask Google to refresh your Gmail &amp; Calendar permission for this session.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F2EFE8]">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setAwaitingConfirm(false)}
                className="px-4 py-2.5 rounded-xl border border-[#EAE7DF] text-xs font-semibold text-[#52525B] hover:text-[#18181B] cursor-pointer"
              >
                Back to Edit
              </button>

              <button
                type="button"
                disabled={submitting || isFull}
                onClick={handleConfirmAndExecute}
                className="px-6 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isFull
                  ? 'Event Full'
                  : submitting
                    ? 'Confirming & Syncing...'
                    : 'Confirm & Complete Registration'}
              </button>
            </div>
          </div>
        ) : existingRegistration ? (
          <div className="mt-5 space-y-5">
            {submitError && (
              <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
                {submitError}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-[#FEF3C7]/45 border border-[#F59E0B]/40">
              <p className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5">
                <Calendar className="w-4 h-4" />
                <span>Registered in My Schedule</span>
              </p>
              <dl className="mt-3 space-y-1.5 text-xs text-[#78350F]">
                <div className="flex justify-between gap-4">
                  <dt className="font-medium">Full Name</dt>
                  <dd className="font-semibold">{existingRegistration.registrantName}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="font-medium">Email</dt>
                  <dd className="font-semibold">{existingRegistration.registrantEmail}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="font-medium">Grade</dt>
                  <dd className="font-semibold">{existingRegistration.registrantGrade}</dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F2EFE8]">
              <button
                type="button"
                disabled={submitting}
                onClick={handleCancel}
                className="px-4 py-2.5 rounded-xl bg-[#FEF2F2] text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Cancelling...' : 'Cancel Registration'}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] whitespace-nowrap cursor-pointer"
              >
                Keep Spot
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleValidateAndReview} noValidate className="mt-5 space-y-4">
            {isFull && (
              <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#991B1B]">
                Event Full — all {event.capacity} spots have been claimed for this activity.
              </div>
            )}

            {submitError && (
              <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
                {submitError}
              </div>
            )}

            <div>
              <label htmlFor="reg-fullname" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Full Name
              </label>
              <input
                id="reg-fullname"
                type="text"
                maxLength={BLUEPRINT_LIMITS.registrantNameMax}
                value={form.fullName}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'reg-fullname-err' : undefined}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, fullName: val }));
                  if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: '' }));
                }}
                placeholder="Enter your full name"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.fullName
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.fullName && (
                <p id="reg-fullname-err" role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626]">
                  {errors.fullName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                maxLength={BLUEPRINT_LIMITS.emailMax}
                value={form.email}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'reg-email-err' : undefined}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, email: val }));
                  if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                }}
                placeholder="student@douglasshigh.edu"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.email
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              />
              {errors.email && (
                <p id="reg-email-err" role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626]">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-grade" className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Grade
              </label>
              <select
                id="reg-grade"
                value={form.grade}
                aria-invalid={Boolean(errors.grade)}
                aria-describedby={errors.grade ? 'reg-grade-err' : undefined}
                onChange={(e) => {
                  const val = e.target.value as StudentGrade | '';
                  setForm((prev) => ({ ...prev, grade: val }));
                  if (errors.grade) setErrors((prev) => ({ ...prev, grade: '' }));
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#18181B] bg-[#FCFBF7] focus:outline-none focus:ring-2 ${
                  errors.grade
                    ? 'border-[#DC2626] focus:ring-[#DC2626]'
                    : 'border-[#E5DEC9] focus:ring-[#F59E0B]'
                }`}
              >
                <option value="">Select your grade</option>
                {STUDENT_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              {errors.grade && (
                <p id="reg-grade-err" role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626]">
                  {errors.grade}
                </p>
              )}
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#F2EFE8]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-[#EAE7DF] text-sm font-semibold text-[#52525B] hover:text-[#18181B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || checkingDuplicate || isFull}
                className="px-6 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isFull
                  ? 'Event Full'
                  : checkingDuplicate
                    ? 'Checking availability...'
                    : 'Continue to Confirm'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
