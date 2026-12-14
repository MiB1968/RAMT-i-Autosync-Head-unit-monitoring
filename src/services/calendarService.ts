export interface GoogleCalendarSummary {
  id: string;
  summary: string;
  primary: boolean;
  accessRole: string;
  timeZone?: string;
  backgroundColor?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  calendarId: string;
  summary: string;
  description: string;
  location: string;
  startIso: string;
  endIso: string;
  isAllDay: boolean;
  status: string;
  htmlLink?: string;
  organizerEmail?: string;
}

export interface CalendarEventDraft {
  summary: string;
  description: string;
  location: string;
  startInput: string;
  endInput: string;
  isAllDay: boolean;
}

export class CalendarAuthExpiredError extends Error {
  constructor(
    message = 'Google Calendar authorization expired or missing permissions. Please sign in with Google again.',
  ) {
    super(message);
    this.name = 'CalendarAuthExpiredError';
  }
}

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

async function calendarFetch<T>(
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${CALENDAR_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new CalendarAuthExpiredError();
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const errObj = (errBody as { error?: { message?: string; errors?: Array<{ reason?: string }> } })
      ?.error;
    const reason = errObj?.errors?.[0]?.reason;
    if (res.status === 403 && (reason === 'insufficientPermissions' || reason === 'forbidden')) {
      throw new CalendarAuthExpiredError(
        'Google Calendar permissions were not granted on this session token. Please reconnect with Google to authorize Calendar access.',
      );
    }
    throw new Error(errObj?.message || `Google Calendar API error (${res.status})`);
  }

  if (res.status === 204) {
    return {} as T;
  }

  return (await res.json()) as T;
}

interface RawCalendarListEntry {
  id: string;
  summary?: string;
  summaryOverride?: string;
  primary?: boolean;
  accessRole?: string;
  timeZone?: string;
  backgroundColor?: string;
}

interface RawCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  htmlLink?: string;
  organizer?: { email?: string };
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

function mapEvent(calendarId: string, ev: RawCalendarEvent): GoogleCalendarEvent {
  const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
  return {
    id: ev.id,
    calendarId,
    summary: ev.summary || '(Untitled Event)',
    description: ev.description || '',
    location: ev.location || '',
    startIso: ev.start?.dateTime || ev.start?.date || '',
    endIso: ev.end?.dateTime || ev.end?.date || '',
    isAllDay,
    status: ev.status || 'confirmed',
    htmlLink: ev.htmlLink,
    organizerEmail: ev.organizer?.email,
  };
}

export async function listUserCalendars(accessToken: string): Promise<GoogleCalendarSummary[]> {
  const data = await calendarFetch<{ items?: RawCalendarListEntry[] }>(
    accessToken,
    '/users/me/calendarList?minAccessRole=reader',
  );
  return (data.items || []).map((c) => ({
    id: c.id,
    summary: c.summaryOverride || c.summary || c.id,
    primary: Boolean(c.primary),
    accessRole: c.accessRole || 'reader',
    timeZone: c.timeZone,
    backgroundColor: c.backgroundColor,
  }));
}

export async function listCalendarEvents(
  accessToken: string,
  calendarId = 'primary',
  options?: {
    timeMin?: string;
    timeMax?: string;
    query?: string;
    maxResults?: number;
  },
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(options?.maxResults ?? 25),
  });
  if (options?.timeMin) params.set('timeMin', options.timeMin);
  if (options?.timeMax) params.set('timeMax', options.timeMax);
  if (options?.query?.trim()) params.set('q', options.query.trim());

  const data = await calendarFetch<{ items?: RawCalendarEvent[] }>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
  );

  return (data.items || [])
    .filter((ev) => ev.status !== 'cancelled')
    .map((ev) => mapEvent(calendarId, ev));
}

function buildEventPayload(draft: CalendarEventDraft) {
  if (draft.isAllDay) {
    const startDate = draft.startInput.slice(0, 10);
    const endRaw = draft.endInput.slice(0, 10) || startDate;
    // Google Calendar all-day end.date is exclusive; ensure end >= start + 1 day if equal
    let endDate = endRaw;
    if (endDate <= startDate) {
      const nextDay = new Date(`${startDate}T00:00:00`);
      nextDay.setDate(nextDay.getDate() + 1);
      endDate = nextDay.toISOString().slice(0, 10);
    }
    return {
      summary: draft.summary.trim(),
      description: draft.description.trim() || undefined,
      location: draft.location.trim() || undefined,
      start: { date: startDate },
      end: { date: endDate },
    };
  }

  const startDt = new Date(draft.startInput);
  const endDt = new Date(draft.endInput);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    throw new Error('Please provide valid start and end date/times.');
  }
  if (endDt.getTime() <= startDt.getTime()) {
    throw new Error('Event end time must be after start time.');
  }
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return {
    summary: draft.summary.trim(),
    description: draft.description.trim() || undefined,
    location: draft.location.trim() || undefined,
    start: { dateTime: startDt.toISOString(), timeZone },
    end: { dateTime: endDt.toISOString(), timeZone },
  };
}

export async function createCalendarEvent(
  accessToken: string,
  calendarId: string,
  draft: CalendarEventDraft,
): Promise<GoogleCalendarEvent> {
  const payload = buildEventPayload(draft);
  const created = await calendarFetch<RawCalendarEvent>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return mapEvent(calendarId, created);
}

export async function updateCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  draft: CalendarEventDraft,
): Promise<GoogleCalendarEvent> {
  const payload = buildEventPayload(draft);
  const updated = await calendarFetch<RawCalendarEvent>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
  return mapEvent(calendarId, updated);
}

export async function deleteCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
): Promise<void> {
  await calendarFetch<void>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
  );
}
