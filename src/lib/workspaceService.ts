import { formatLongDate } from './dateUtils';
import type { CampusEvent, RegistrationFormInput } from '../types/jamboree';

export interface WorkspaceSyncResult {
  emailSent: boolean;
  emailError?: string;
  calendarAdded: boolean;
  calendarLink?: string;
  calendarError?: string;
  authExpired?: boolean;
}

function encodeBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function encodeBase64UrlUtf8(input: string): string {
  return encodeBase64Utf8(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeaderUtf8(text: string): string {
  return `=?UTF-8?B?${encodeBase64Utf8(text)}?=`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseTimeTokenTo24h(token: string): { hour: number; minute: number } | null {
  const match = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || '0');
  const period = match[3].toUpperCase();
  if (period === 'PM' && hour < 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  return { hour, minute };
}

function toLocalDateTimeString(dateISO: string, hour: number, minute: number): string {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${dateISO}T${hh}:${mm}:00`;
}

export function parseEventDateTimeRange(
  dateISO: string,
  timeLabel: string,
): { startDateTime: string; endDateTime: string; timeZone: string } {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
  const parts = timeLabel.split(/\s*[–—-]\s*|\s+to\s+/i);

  const parsedStart = parts[0] ? parseTimeTokenTo24h(parts[0]) : null;
  const parsedEnd = parts[1] ? parseTimeTokenTo24h(parts[1]) : null;

  const start = parsedStart || { hour: 15, minute: 30 };
  let end = parsedEnd;
  if (!end) {
    const endHour = Math.min(23, start.hour + 2);
    end = { hour: endHour, minute: start.minute };
  }

  return {
    startDateTime: toLocalDateTimeString(dateISO, start.hour, start.minute),
    endDateTime: toLocalDateTimeString(dateISO, end.hour, end.minute),
    timeZone,
  };
}

class WorkspaceAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

export async function sendRegistrationEmailAlert(
  accessToken: string,
  event: CampusEvent,
  registration: RegistrationFormInput,
  senderEmail?: string | null,
): Promise<void> {
  const toAddress = registration.email.trim();
  const fromAddress = (senderEmail || toAddress).trim();
  const dateDisplay = formatLongDate(event.dateISO);
  const subject = `Jamboree Event Confirmation: ${event.title}`;

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; color: #18181B; max-width: 580px; margin: 0 auto; padding: 24px; background-color: #FCFBF7; border: 1px solid #EAE7DF; border-radius: 16px;">
      <p style="font-size: 12px; font-weight: 700; color: #B45309; margin: 0 0 8px 0;">DOUGLASS STEM &amp; ARTS HIGH SCHOOL · JAMBOREE</p>
      <h1 style="font-size: 22px; margin: 0 0 12px 0; color: #18181B;">You&apos;re registered for ${escapeHtml(event.title)}</h1>
      <p style="font-size: 14px; line-height: 1.6; color: #3F3F46; margin: 0 0 20px 0;">
        Hi ${escapeHtml(registration.fullName)}, your high school event registration is confirmed. Here are your event details and reminder info:
      </p>
      <div style="background-color: #FFFFFF; border: 1px solid #EAE7DF; border-radius: 12px; padding: 16px; margin-bottom: 18px;">
        <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Category:</strong> ${escapeHtml(event.category)}</p>
        <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Date:</strong> ${escapeHtml(dateDisplay)}</p>
        <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Time:</strong> ${escapeHtml(event.timeLabel)}</p>
        <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Location:</strong> ${escapeHtml(event.location)}</p>
        <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Organizer:</strong> ${escapeHtml(event.organizer)}</p>
        <p style="margin: 0; font-size: 14px;"><strong>Registered Student:</strong> ${escapeHtml(registration.fullName)} (${escapeHtml(registration.grade)})</p>
      </div>
      <p style="font-size: 13px; line-height: 1.6; color: #52525B; margin: 0 0 12px 0;">
        ${escapeHtml(event.fullDetails)}
      </p>
      <p style="font-size: 12px; color: #71717A; margin: 16px 0 0 0; padding-top: 12px; border-top: 1px solid #EAE7DF;">
        Google Calendar reminders have been scheduled for 1 day and 1 hour before this event begins.
      </p>
    </div>
  `.trim();

  const mimeLines = [
    `From: ${fromAddress}`,
    `To: ${toAddress}`,
    `Subject: ${encodeMimeHeaderUtf8(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64Utf8(htmlBody),
  ];

  const raw = encodeBase64UrlUtf8(mimeLines.join('\r\n'));

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (res.status === 401) {
    throw new WorkspaceAuthError('Google session expired. Please retry to re-authorize Gmail.');
  }

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Gmail send failed (${res.status}): ${errBody}`);
  }
}

export async function addEventToGoogleCalendar(
  accessToken: string,
  event: CampusEvent,
  registration: RegistrationFormInput,
): Promise<{ id: string; htmlLink?: string }> {
  const { startDateTime, endDateTime, timeZone } = parseEventDateTimeRange(
    event.dateISO,
    event.timeLabel,
  );

  const payload = {
    summary: `${event.title} (Jamboree)`,
    location: `${event.location}, Douglass STEM & Arts High School`,
    description: [
      event.fullDetails,
      '',
      `Category: ${event.category}`,
      `Organizer: ${event.organizer}`,
      `Registered Student: ${registration.fullName} (${registration.grade})`,
      `Confirmation Email: ${registration.email}`,
    ].join('\n'),
    start: {
      dateTime: startDateTime,
      timeZone,
    },
    end: {
      dateTime: endDateTime,
      timeZone,
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 1440 },
        { method: 'email', minutes: 1440 },
        { method: 'popup', minutes: 60 },
      ],
    },
  };

  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 401) {
    throw new WorkspaceAuthError('Google session expired. Please retry to re-authorize Calendar.');
  }

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Google Calendar event creation failed (${res.status}): ${errBody}`);
  }

  const created = (await res.json()) as { id: string; htmlLink?: string };
  return created;
}

export async function syncRegistrationToWorkspace(
  accessToken: string,
  event: CampusEvent,
  registration: RegistrationFormInput,
  senderEmail?: string | null,
): Promise<WorkspaceSyncResult> {
  const result: WorkspaceSyncResult = {
    emailSent: false,
    calendarAdded: false,
  };

  const [emailSettled, calSettled] = await Promise.allSettled([
    sendRegistrationEmailAlert(accessToken, event, registration, senderEmail),
    addEventToGoogleCalendar(accessToken, event, registration),
  ]);

  if (emailSettled.status === 'fulfilled') {
    result.emailSent = true;
  } else {
    if (emailSettled.reason instanceof WorkspaceAuthError) {
      result.authExpired = true;
    }
    result.emailError =
      emailSettled.reason instanceof Error ? emailSettled.reason.message : 'Unable to send Gmail alert.';
  }

  if (calSettled.status === 'fulfilled') {
    result.calendarAdded = true;
    result.calendarLink = calSettled.value.htmlLink;
  } else {
    if (calSettled.reason instanceof WorkspaceAuthError) {
      result.authExpired = true;
    }
    result.calendarError =
      calSettled.reason instanceof Error
        ? calSettled.reason.message
        : 'Unable to add Google Calendar reminder.';
  }

  return result;
}
