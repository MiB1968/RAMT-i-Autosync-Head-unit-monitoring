import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CalendarAuthExpiredError,
  CalendarEventDraft,
  createCalendarEvent,
  deleteCalendarEvent,
  GoogleCalendarEvent,
  GoogleCalendarSummary,
  listCalendarEvents,
  listUserCalendars,
  updateCalendarEvent,
} from '../services/calendarService';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  Button,
  Card,
  CardList,
  cn,
  Field,
  Input,
  SearchInput,
  SectionHeader,
  SegmentedControl,
  Select,
  StatusPill,
  Textarea,
} from '../ui';

interface CalendarWorkspaceViewProps {
  accessToken: string | null;
  isConnecting: boolean;
  authNotice: string | null;
  activeVehicleLabel: string;
  compact?: boolean;
  onConnectWorkspace: () => Promise<void>;
  onTokenExpired: () => void;
}

type TimeRangeFilter = '7d' | '30d' | 'all';

type PendingCalendarMutation =
  | { type: 'create'; calendarId: string; calendarLabel: string; draft: CalendarEventDraft }
  | {
      type: 'update';
      calendarId: string;
      calendarLabel: string;
      eventId: string;
      draft: CalendarEventDraft;
    }
  | {
      type: 'delete';
      calendarId: string;
      calendarLabel: string;
      event: GoogleCalendarEvent;
    };

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildDefaultDraft(vehicleLabel?: string, isServicePreset = false): CalendarEventDraft {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  if (isServicePreset) {
    start.setDate(start.getDate() + 1);
    start.setHours(9, 0, 0, 0);
  }
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  return {
    summary: isServicePreset
      ? `Vehicle Maintenance — ${vehicleLabel || 'RAMTi Vehicle'}`
      : '',
    description: isServicePreset
      ? `Scheduled maintenance / OBD2 inspection for ${vehicleLabel || 'vehicle'}.\nChecklist: coolant temp baseline, charging voltage check, fuel trim review.`
      : '',
    location: '',
    startInput: toLocalDateTimeInput(start),
    endInput: toLocalDateTimeInput(end),
    isAllDay: false,
  };
}

function formatEventWindow(ev: GoogleCalendarEvent): string {
  if (!ev.startIso) return 'No time specified';
  if (ev.isAllDay) {
    return `${ev.startIso} · All day`;
  }
  const s = new Date(ev.startIso);
  const e = ev.endIso ? new Date(ev.endIso) : null;
  if (Number.isNaN(s.getTime())) return ev.startIso;

  const datePart = s.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const startTime = s.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const endTime =
    e && !Number.isNaN(e.getTime())
      ? e.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
  return endTime ? `${datePart} · ${startTime}–${endTime}` : `${datePart} · ${startTime}`;
}

export const CalendarWorkspaceView: React.FC<CalendarWorkspaceViewProps> = ({
  accessToken,
  isConnecting,
  authNotice,
  activeVehicleLabel,
  compact = false,
  onConnectWorkspace,
  onTokenExpired,
}) => {
  const [calendars, setCalendars] = useState<GoogleCalendarSummary[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string>('primary');
  const [rangeFilter, setRangeFilter] = useState<TimeRangeFilter>('30d');
  const [searchQuery, setSearchQuery] = useState('');
  const [events, setEvents] = useState<GoogleCalendarEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<GoogleCalendarEvent | null>(null);

  const [loadingCalendars, setLoadingCalendars] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Create / Edit Form state
  const [editorMode, setEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CalendarEventDraft>(() => buildDefaultDraft());

  // Mandatory explicit confirmation state
  const [pendingMutation, setPendingMutation] = useState<PendingCalendarMutation | null>(null);
  const [mutating, setMutating] = useState(false);

  const activeCalendar =
    calendars.find((c) => c.id === selectedCalendarId) ||
    calendars.find((c) => c.primary) ||
    null;
  const activeCalendarLabel = activeCalendar?.summary || 'Primary Calendar';
  const canEditSelectedCalendar =
    !activeCalendar ||
    activeCalendar.accessRole === 'owner' ||
    activeCalendar.accessRole === 'writer';

  const loadEvents = useCallback(
    async (calId = selectedCalendarId, range = rangeFilter, q = searchQuery) => {
      if (!accessToken) return;
      setLoadingEvents(true);
      setError(null);
      try {
        const now = new Date();
        let timeMin: string | undefined;
        let timeMax: string | undefined;

        if (range === '7d') {
          timeMin = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
          timeMax = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
        } else if (range === '30d') {
          timeMin = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
          timeMax = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
        }

        const list = await listCalendarEvents(accessToken, calId, {
          timeMin,
          timeMax,
          query: q,
          maxResults: 30,
        });
        setEvents(list);
        setSelectedEvent((prev) => (prev ? list.find((item) => item.id === prev.id) || null : null));
      } catch (err) {
        if (err instanceof CalendarAuthExpiredError) {
          onTokenExpired();
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load calendar events.');
        }
      } finally {
        setLoadingEvents(false);
      }
    },
    [accessToken, onTokenExpired, rangeFilter, searchQuery, selectedCalendarId],
  );

  const loadWorkspace = useCallback(async () => {
    if (!accessToken) return;
    setLoadingCalendars(true);
    setError(null);
    try {
      const cals = await listUserCalendars(accessToken);
      setCalendars(cals);
      const primaryCal = cals.find((c) => c.primary)?.id || cals[0]?.id || 'primary';
      setSelectedCalendarId(primaryCal);
      await loadEvents(primaryCal, rangeFilter, searchQuery);
    } catch (err) {
      if (err instanceof CalendarAuthExpiredError) {
        onTokenExpired();
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load Google Calendars.');
      }
    } finally {
      setLoadingCalendars(false);
    }
  }, [accessToken, loadEvents, onTokenExpired, rangeFilter, searchQuery]);

  useEffect(() => {
    if (accessToken) {
      void loadWorkspace();
    } else {
      setCalendars([]);
      setEvents([]);
      setSelectedEvent(null);
      setEditorMode('closed');
    }
  }, [accessToken]);

  const openCreateForm = (servicePreset = false) => {
    setError(null);
    setStatusNotice(null);
    setEditingEventId(null);
    setDraft(buildDefaultDraft(activeVehicleLabel, servicePreset));
    setEditorMode('create');
  };

  const openEditForm = (ev: GoogleCalendarEvent) => {
    setError(null);
    setStatusNotice(null);
    setEditingEventId(ev.id);

    const startVal = ev.isAllDay
      ? ev.startIso.slice(0, 10)
      : toLocalDateTimeInput(new Date(ev.startIso));
    let endVal = '';
    if (ev.isAllDay) {
      endVal = ev.endIso.slice(0, 10) || startVal;
    } else if (ev.endIso) {
      endVal = toLocalDateTimeInput(new Date(ev.endIso));
    } else {
      endVal = startVal;
    }

    setDraft({
      summary: ev.summary === '(Untitled Event)' ? '' : ev.summary,
      description: ev.description,
      location: ev.location,
      startInput: startVal,
      endInput: endVal,
      isAllDay: ev.isAllDay,
    });
    setEditorMode('edit');
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!draft.summary.trim()) {
      setError('Please enter an event title.');
      return;
    }
    if (!draft.startInput || !draft.endInput) {
      setError('Please enter both start and end dates.');
      return;
    }
    if (!draft.isAllDay) {
      const s = new Date(draft.startInput);
      const en = new Date(draft.endInput);
      if (Number.isNaN(s.getTime()) || Number.isNaN(en.getTime()) || en <= s) {
        setError('End date/time must be after start date/time.');
        return;
      }
    }

    if (editorMode === 'edit' && editingEventId) {
      setPendingMutation({
        type: 'update',
        calendarId: selectedCalendarId,
        calendarLabel: activeCalendarLabel,
        eventId: editingEventId,
        draft: { ...draft },
      });
    } else {
      setPendingMutation({
        type: 'create',
        calendarId: selectedCalendarId,
        calendarLabel: activeCalendarLabel,
        draft: { ...draft },
      });
    }
  };

  const executeConfirmedMutation = async () => {
    if (!pendingMutation || !accessToken) return;
    setMutating(true);
    setError(null);
    setStatusNotice(null);

    try {
      if (pendingMutation.type === 'create') {
        const created = await createCalendarEvent(
          accessToken,
          pendingMutation.calendarId,
          pendingMutation.draft,
        );
        setStatusNotice(`Scheduled "${created.summary}" on ${pendingMutation.calendarLabel}.`);
        setEditorMode('closed');
        setSelectedEvent(created);
        await loadEvents(selectedCalendarId, rangeFilter, searchQuery);
      } else if (pendingMutation.type === 'update') {
        const updated = await updateCalendarEvent(
          accessToken,
          pendingMutation.calendarId,
          pendingMutation.eventId,
          pendingMutation.draft,
        );
        setStatusNotice(`Updated "${updated.summary}".`);
        setEditorMode('closed');
        setSelectedEvent(updated);
        await loadEvents(selectedCalendarId, rangeFilter, searchQuery);
      } else if (pendingMutation.type === 'delete') {
        await deleteCalendarEvent(
          accessToken,
          pendingMutation.calendarId,
          pendingMutation.event.id,
        );
        setStatusNotice(`Deleted "${pendingMutation.event.summary}" from Google Calendar.`);
        if (selectedEvent?.id === pendingMutation.event.id) {
          setSelectedEvent(null);
        }
        setEvents((prev) => prev.filter((item) => item.id !== pendingMutation.event.id));
      }
    } catch (err) {
      if (err instanceof CalendarAuthExpiredError) {
        onTokenExpired();
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Google Calendar operation failed.');
      }
    } finally {
      setMutating(false);
      setPendingMutation(null);
    }
  };

  // Signed-out / No Workspace Token Gate
  if (!accessToken) {
    return (
      <Card glass className="mx-auto my-6 max-w-xl space-y-5 p-6 text-center shadow-e2 sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg border border-accent-line bg-accent-soft text-accent">
          <Calendar className="h-7 w-7" />
        </div>
        <div>
          <h2 className="font-display text-title font-bold text-ink">
            Connect Google Calendar to RAMTi AUTOSYNC
          </h2>
          <p className="mt-2 text-body leading-relaxed text-ink-2">
            Sign in with Google to view your upcoming calendar schedule, create vehicle service
            appointments, and manage maintenance reminders directly from the cockpit.
          </p>
        </div>

        {authNotice && (
          <div className="flex items-start gap-2 rounded-md border border-warn/35 bg-warn-soft p-3 text-left text-body text-warn">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{authNotice}</span>
          </div>
        )}

        <div className="flex justify-center pt-1">
          <GoogleSignInButton onClick={() => void onConnectWorkspace()} loading={isConnecting} />
        </div>

        <p className="text-micro normal-case tracking-normal text-ink-3">
          OAuth access tokens stay strictly in memory for this session and are cleared on sign out.
        </p>
      </Card>
    );
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Toolbar */}
      <Card
        padded={!compact}
        className={cn(
          'flex flex-col justify-between gap-3 lg:flex-row lg:items-center',
          compact && 'p-3',
        )}
      >
        <SectionHeader
          title="Google Calendar & Service Schedule"
          subtitle={
            loadingCalendars
              ? 'Loading calendars...'
              : `${activeCalendarLabel} · ${events.length} event${events.length === 1 ? '' : 's'} shown`
          }
          icon={Calendar}
          dense={compact}
          className="min-w-0 flex-1"
        />

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {calendars.length > 0 && (
            <Select
              aria-label="Select Google Calendar"
              value={selectedCalendarId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCalendarId(nextId);
                void loadEvents(nextId, rangeFilter, searchQuery);
              }}
              className="h-8 max-w-[200px] text-body"
            >
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.summary}
                  {c.primary ? ' (Primary)' : ''}
                </option>
              ))}
            </Select>
          )}

          <SegmentedControl<TimeRangeFilter>
            ariaLabel="Calendar time window"
            value={rangeFilter}
            onChange={(next) => {
              setRangeFilter(next);
              void loadEvents(selectedCalendarId, next, searchQuery);
            }}
            options={[
              { value: '7d', label: '7 Days' },
              { value: '30d', label: '30 Days' },
              { value: 'all', label: 'All' },
            ]}
          />

          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            disabled={loadingEvents}
            onClick={() => void loadEvents(selectedCalendarId, rangeFilter, searchQuery)}
            className={loadingEvents ? '[&_svg]:animate-spin' : undefined}
          >
            Refresh
          </Button>

          {canEditSelectedCalendar && (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={Wrench}
                onClick={() => openCreateForm(true)}
              >
                Schedule Service
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={CalendarPlus}
                onClick={() => openCreateForm(false)}
              >
                New Event
              </Button>
            </>
          )}
        </div>
      </Card>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-danger/35 bg-danger-soft p-3.5 text-body text-danger">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void onConnectWorkspace()}
            className="shrink-0 text-accent"
          >
            Reconnect
          </Button>
        </div>
      )}

      {statusNotice && (
        <div className="flex items-center gap-2.5 rounded-md border border-ok/35 bg-ok-soft p-3.5 text-body text-ok">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Create / Edit Event Panel */}
      {editorMode !== 'closed' && (
        <Card glass className="border-accent-line">
          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <SectionHeader
                title={editorMode === 'edit' ? 'Edit Calendar Event' : 'Schedule Calendar Event'}
                subtitle={`Calendar: ${activeCalendarLabel}`}
                dense
                className="min-w-0 flex-1"
              />
              <Button
                variant="ghost"
                size="sm"
                icon={X}
                onClick={() => setEditorMode('closed')}
                aria-label="Close event editor"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Event Title" htmlFor="cal-summary">
                <Input
                  id="cal-summary"
                  type="text"
                  value={draft.summary}
                  onChange={(e) => setDraft((d) => ({ ...d, summary: e.target.value }))}
                  placeholder="Oil Change & OBD2 Check"
                  required
                />
              </Field>

              <Field label="Location (Optional)" htmlFor="cal-location">
                <Input
                  id="cal-location"
                  type="text"
                  value={draft.location}
                  onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))}
                  placeholder="Auto Service Center"
                />
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-body text-ink-2">
                <input
                  type="checkbox"
                  checked={draft.isAllDay}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setDraft((d) => ({
                      ...d,
                      isAllDay: checked,
                      startInput: checked
                        ? d.startInput.slice(0, 10)
                        : d.startInput.length === 10
                          ? `${d.startInput}T09:00`
                          : d.startInput,
                      endInput: checked
                        ? d.endInput.slice(0, 10)
                        : d.endInput.length === 10
                          ? `${d.endInput}T10:00`
                          : d.endInput,
                    }));
                  }}
                  className="h-4 w-4 rounded border-line bg-inset accent-accent"
                />
                <span>All-day event</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Start" htmlFor="cal-start">
                <Input
                  id="cal-start"
                  type={draft.isAllDay ? 'date' : 'datetime-local'}
                  value={draft.startInput}
                  onChange={(e) => setDraft((d) => ({ ...d, startInput: e.target.value }))}
                  className="tabular"
                  required
                />
              </Field>

              <Field label="End" htmlFor="cal-end">
                <Input
                  id="cal-end"
                  type={draft.isAllDay ? 'date' : 'datetime-local'}
                  value={draft.endInput}
                  onChange={(e) => setDraft((d) => ({ ...d, endInput: e.target.value }))}
                  className="tabular"
                  required
                />
              </Field>
            </div>

            <Field label="Notes / Service Checklist" htmlFor="cal-description">
              <Textarea
                id="cal-description"
                rows={3}
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                placeholder="Notes, parts list, or diagnostic observations..."
              />
            </Field>

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setEditorMode('closed')}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" icon={CalendarPlus}>
                {editorMode === 'edit' ? 'Review & Update' : 'Review & Schedule'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Search + Events List / Event Detail Split */}
      <div
        className={cn(
          'grid grid-cols-1 items-stretch lg:grid-cols-12',
          compact ? 'gap-3' : 'gap-4',
        )}
      >
        <Card
          padded={!compact}
          className={cn('flex flex-col gap-3 lg:col-span-5', compact && 'p-3')}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadEvents(selectedCalendarId, rangeFilter, searchQuery);
            }}
            className="flex items-center gap-2"
          >
            <SearchInput
              icon={Search}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events (e.g. Service, Oil)..."
              aria-label="Search Google Calendar events"
              className="flex-1"
            />
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>

          {loadingEvents ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-md border border-line bg-inset" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center space-y-2 py-12 text-center text-body text-ink-3">
              <Calendar className="h-6 w-6 text-ink-3" />
              <p>No calendar events found in this window.</p>
              {canEditSelectedCalendar && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Wrench}
                  onClick={() => openCreateForm(true)}
                >
                  Schedule Vehicle Service
                </Button>
              )}
            </div>
          ) : (
            <CardList className="max-h-[460px] overflow-y-auto [@media(max-height:520px)]:max-h-[260px]">
              {events.map((ev) => {
                const isSelected = selectedEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className={cn(
                      'w-full cursor-pointer px-3.5 py-3 text-left transition-colors',
                      isSelected ? 'bg-accent-soft/60' : 'bg-inset hover:bg-raised/60',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-body font-semibold text-ink">
                        {ev.summary}
                      </span>
                      {ev.isAllDay && <StatusPill label="ALL DAY" tone="neutral" mono />}
                    </div>
                    <div className="tabular mt-1 flex items-center gap-1.5 text-micro normal-case tracking-normal text-ink-2">
                      <Clock className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                      <span className="truncate">{formatEventWindow(ev)}</span>
                    </div>
                    {ev.location && (
                      <div className="mt-0.5 flex items-center gap-1.5 text-micro normal-case tracking-normal text-ink-3">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{ev.location}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </CardList>
          )}
        </Card>

        {/* Event Detail Inspector */}
        <Card
          padded={!compact}
          className={cn(
            'flex flex-col justify-between lg:col-span-7 [@media(max-height:520px)]:min-h-[240px]',
            compact ? 'min-h-[300px] p-3.5' : 'min-h-[360px]',
          )}
        >
          {loadingEvents && !selectedEvent ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-body text-ink-2">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Loading Google Calendar events...</span>
            </div>
          ) : !selectedEvent ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-body text-ink-3">
              <Calendar className="mb-2 h-8 w-8 text-ink-3" />
              <p>Select an event from the schedule to inspect or update its details.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="min-w-0 space-y-1.5">
                  <h3 className="font-display text-title font-bold text-ink">
                    {selectedEvent.summary}
                  </h3>
                  <div className="tabular flex items-center gap-1.5 text-body text-ink-2">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span>{formatEventWindow(selectedEvent)}</span>
                  </div>
                  {selectedEvent.location && (
                    <div className="flex items-center gap-1.5 text-body text-ink-3">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{selectedEvent.location}</span>
                    </div>
                  )}
                  {selectedEvent.organizerEmail && (
                    <p className="text-micro normal-case tracking-normal text-ink-3">
                      Organizer: {selectedEvent.organizerEmail}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selectedEvent.htmlLink && (
                    <a
                      href={selectedEvent.htmlLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-line bg-inset px-2.5 text-body font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {canEditSelectedCalendar && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Pencil}
                        onClick={() => openEditForm(selectedEvent)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        onClick={() =>
                          setPendingMutation({
                            type: 'delete',
                            calendarId: selectedCalendarId,
                            calendarLabel: activeCalendarLabel,
                            event: selectedEvent,
                          })
                        }
                        className="border border-danger/35 text-danger hover:bg-danger-soft"
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <Card
                tone="inset"
                className="max-h-[320px] overflow-y-auto whitespace-pre-wrap p-4 text-body leading-relaxed text-ink"
              >
                {selectedEvent.description || 'No description or service notes attached to this event.'}
              </Card>
            </div>
          )}
        </Card>
      </div>

      {/* Mandatory User Confirmation Dialog for Mutating/Destructive Calendar Actions */}
      {pendingMutation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <Card glass className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto p-6 shadow-e2">
            <h3 className="font-display text-title font-semibold text-ink">
              {pendingMutation.type === 'create' && 'Confirm New Calendar Event'}
              {pendingMutation.type === 'update' && 'Confirm Calendar Event Update'}
              {pendingMutation.type === 'delete' && 'Delete Calendar Event?'}
            </h3>

            <p className="text-body leading-relaxed text-ink-2">
              {pendingMutation.type === 'create' && (
                <>
                  Create <strong className="text-ink">&ldquo;{pendingMutation.draft.summary}&rdquo;</strong>{' '}
                  in <strong className="text-ink">{pendingMutation.calendarLabel}</strong> ({pendingMutation.draft.startInput.replace('T', ' ')} to{' '}
                  {pendingMutation.draft.endInput.replace('T', ' ')})?
                </>
              )}
              {pendingMutation.type === 'update' && (
                <>
                  Update event <strong className="text-ink">&ldquo;{pendingMutation.draft.summary}&rdquo;</strong>{' '}
                  in <strong className="text-ink">{pendingMutation.calendarLabel}</strong>?
                </>
              )}
              {pendingMutation.type === 'delete' && (
                <>
                  Permanently delete{' '}
                  <strong className="text-ink">&ldquo;{pendingMutation.event.summary}&rdquo;</strong>{' '}
                  ({formatEventWindow(pendingMutation.event)}) from{' '}
                  <strong className="text-ink">{pendingMutation.calendarLabel}</strong>? This action
                  cannot be undone.
                </>
              )}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={mutating}
                onClick={() => setPendingMutation(null)}
              >
                Cancel
              </Button>
              <Button
                variant={pendingMutation.type === 'delete' ? 'danger' : 'primary'}
                size="sm"
                loading={mutating}
                onClick={() => void executeConfirmedMutation()}
              >
                {pendingMutation.type === 'create'
                  ? 'Confirm & Create'
                  : pendingMutation.type === 'update'
                    ? 'Confirm Update'
                    : 'Confirm Delete'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
