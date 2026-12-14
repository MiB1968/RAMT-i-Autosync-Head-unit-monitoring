import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  getGmailMessageDetail,
  getGmailProfile,
  GmailAuthExpiredError,
  GmailMessageDetail,
  GmailMessageSummary,
  listGmailMessages,
  sendGmailMessage,
  setGmailMessageReadStatus,
  trashGmailMessage,
} from '../services/gmailService';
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
  StatusPill,
  Textarea,
} from '../ui';

export interface GmailComposeDraft {
  to: string;
  subject: string;
  body: string;
}

interface GmailWorkspaceViewProps {
  accessToken: string | null;
  isConnecting: boolean;
  authNotice: string | null;
  initialDraft: GmailComposeDraft | null;
  compact?: boolean;
  onClearInitialDraft: () => void;
  onConnectGmail: () => Promise<void>;
  onTokenExpired: () => void;
}

type PendingMutation =
  | { type: 'send'; to: string; subject: string; body: string }
  | { type: 'trash'; message: GmailMessageSummary }
  | { type: 'markRead'; message: GmailMessageSummary; markAsRead: boolean };

export const GmailWorkspaceView: React.FC<GmailWorkspaceViewProps> = ({
  accessToken,
  isConnecting,
  authNotice,
  initialDraft,
  compact = false,
  onClearInitialDraft,
  onConnectGmail,
  onTokenExpired,
}) => {
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageDetail | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Compose state
  const [showCompose, setShowCompose] = useState(false);
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [mutating, setMutating] = useState(false);
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);

  useEffect(() => {
    if (initialDraft) {
      setToEmail(initialDraft.to);
      setSubject(initialDraft.subject);
      setBody(initialDraft.body);
      setShowCompose(true);
      onClearInitialDraft();
    }
  }, [initialDraft, onClearInitialDraft]);

  const loadMailbox = useCallback(
    async (q = searchQuery) => {
      if (!accessToken) return;
      setLoadingList(true);
      setError(null);
      try {
        const [prof, msgs] = await Promise.all([
          getGmailProfile(accessToken),
          listGmailMessages(accessToken, q, 15),
        ]);
        setProfileEmail(prof.emailAddress);
        setMessages(msgs);
      } catch (err) {
        if (err instanceof GmailAuthExpiredError) {
          onTokenExpired();
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load Gmail inbox.');
        }
      } finally {
        setLoadingList(false);
      }
    },
    [accessToken, onTokenExpired, searchQuery],
  );

  useEffect(() => {
    if (accessToken) {
      void loadMailbox('');
    } else {
      setMessages([]);
      setSelectedMessage(null);
      setProfileEmail(null);
    }
  }, [accessToken]);

  const handleOpenMessage = async (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await getGmailMessageDetail(accessToken, msg.id);
      setSelectedMessage(detail);
    } catch (err) {
      if (err instanceof GmailAuthExpiredError) {
        onTokenExpired();
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load message details.');
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleRequestSend = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!toEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail.trim())) {
      setError('Please enter a valid recipient email address.');
      return;
    }
    if (!subject.trim()) {
      setError('Please enter an email subject.');
      return;
    }
    setPendingMutation({
      type: 'send',
      to: toEmail.trim(),
      subject: subject.trim(),
      body: body.trim(),
    });
  };

  const executeConfirmedMutation = async () => {
    if (!pendingMutation || !accessToken) return;
    setMutating(true);
    setError(null);
    setStatusNotice(null);

    try {
      if (pendingMutation.type === 'send') {
        await sendGmailMessage(accessToken, {
          to: pendingMutation.to,
          subject: pendingMutation.subject,
          body: pendingMutation.body,
        });
        setStatusNotice(`Email sent to ${pendingMutation.to}.`);
        setShowCompose(false);
        setToEmail('');
        setSubject('');
        setBody('');
        await loadMailbox(searchQuery);
      } else if (pendingMutation.type === 'trash') {
        await trashGmailMessage(accessToken, pendingMutation.message.id);
        setStatusNotice(`Moved "${pendingMutation.message.subject}" to Trash.`);
        if (selectedMessage?.id === pendingMutation.message.id) {
          setSelectedMessage(null);
        }
        setMessages((prev) => prev.filter((m) => m.id !== pendingMutation.message.id));
      } else if (pendingMutation.type === 'markRead') {
        await setGmailMessageReadStatus(
          accessToken,
          pendingMutation.message.id,
          pendingMutation.markAsRead,
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMutation.message.id
              ? { ...m, isUnread: !pendingMutation.markAsRead }
              : m,
          ),
        );
        if (selectedMessage?.id === pendingMutation.message.id) {
          setSelectedMessage((prev) =>
            prev ? { ...prev, isUnread: !pendingMutation.markAsRead } : null,
          );
        }
        setStatusNotice(
          pendingMutation.markAsRead ? 'Message marked as read.' : 'Message marked as unread.',
        );
      }
    } catch (err) {
      if (err instanceof GmailAuthExpiredError) {
        onTokenExpired();
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Gmail operation failed.');
      }
    } finally {
      setMutating(false);
      setPendingMutation(null);
    }
  };

  // Signed-out / No Gmail Token State
  if (!accessToken) {
    return (
      <Card glass className="mx-auto my-6 max-w-xl space-y-5 p-6 text-center shadow-e2 sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg border border-accent-line bg-accent-soft text-accent">
          <Mail className="h-7 w-7" />
        </div>
        <div>
          <h2 className="font-display text-title font-bold text-ink">
            Connect Gmail to RAMTi AUTOSYNC
          </h2>
          <p className="mt-2 text-body leading-relaxed text-ink-2">
            Sign in with Google to view your Gmail messages and email validated OBD2 vehicle
            monitoring reports directly from the cockpit.
          </p>
        </div>

        {authNotice && (
          <div className="flex items-start gap-2 rounded-md border border-warn/35 bg-warn-soft p-3 text-left text-body text-warn">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{authNotice}</span>
          </div>
        )}

        <div className="flex justify-center pt-1">
          <GoogleSignInButton onClick={() => void onConnectGmail()} loading={isConnecting} />
        </div>

        <p className="text-micro normal-case tracking-normal text-ink-3">
          OAuth access tokens are stored strictly in memory for this session and cleared on sign out.
        </p>
      </Card>
    );
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Top Toolbar */}
      <Card
        padded={!compact}
        className={cn(
          'flex flex-col justify-between gap-3 sm:flex-row sm:items-center',
          compact && 'p-3',
        )}
      >
        <SectionHeader
          title="Gmail Diagnostics & Inbox"
          subtitle={profileEmail ? `Connected mailbox: ${profileEmail}` : 'Loading mailbox profile...'}
          icon={Mail}
          dense={compact}
          className="min-w-0 flex-1"
        />

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            disabled={loadingList}
            onClick={() => void loadMailbox(searchQuery)}
            className={loadingList ? '[&_svg]:animate-spin' : undefined}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Send}
            onClick={() => setShowCompose(true)}
          >
            Compose Email
          </Button>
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
            onClick={() => void onConnectGmail()}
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

      {/* Compose Panel */}
      {showCompose && (
        <Card glass className="border-accent-line">
          <form onSubmit={handleRequestSend} className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <SectionHeader title="Compose Message" dense className="min-w-0 flex-1" />
              <Button
                variant="ghost"
                size="sm"
                icon={X}
                onClick={() => setShowCompose(false)}
                aria-label="Close composer"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Recipient (To)" htmlFor="gmail-to">
                <Input
                  id="gmail-to"
                  type="email"
                  value={toEmail}
                  onChange={(e) => setToEmail(e.target.value)}
                  placeholder="service@example.com"
                  required
                />
              </Field>

              <Field label="Subject" htmlFor="gmail-subject">
                <Input
                  id="gmail-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="RAMTi AUTOSYNC Vehicle Monitoring Report"
                  required
                />
              </Field>
            </div>

            <Field label="Message Body" htmlFor="gmail-body">
              <Textarea
                id="gmail-body"
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your message or diagnostic report..."
                className="tabular"
              />
            </Field>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowCompose(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" icon={Send}>
                Review &amp; Send
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Search + Inbox / Message Detail Split */}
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
              void loadMailbox(searchQuery);
            }}
            className="flex items-center gap-2"
          >
            <SearchInput
              icon={Search}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Gmail (e.g. RAMTi, service)..."
              aria-label="Search Gmail messages"
              className="flex-1"
            />
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>

          {loadingList ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-md border border-line bg-inset" />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center space-y-2 py-12 text-center text-body text-ink-3">
              <Inbox className="h-6 w-6 text-ink-3" />
              <p>No Gmail messages found matching this query.</p>
            </div>
          ) : (
            <CardList className="max-h-[460px] overflow-y-auto [@media(max-height:520px)]:max-h-[260px]">
              {messages.map((msg) => {
                const isSelected = selectedMessage?.id === msg.id;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => void handleOpenMessage(msg)}
                    className={cn(
                      'w-full cursor-pointer px-3.5 py-3 text-left transition-colors',
                      isSelected ? 'bg-accent-soft/60' : 'bg-inset hover:bg-raised/60',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'truncate text-body',
                          msg.isUnread ? 'font-bold text-ink' : 'font-medium text-ink-2',
                        )}
                      >
                        {msg.from}
                      </span>
                      {msg.isUnread && (
                        <StatusPill label="UNREAD" tone="accent" dot={false} mono />
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-body font-semibold text-ink">
                      {msg.subject}
                    </div>
                    <div className="mt-1 line-clamp-1 text-micro normal-case tracking-normal text-ink-3">
                      {msg.snippet}
                    </div>
                  </button>
                );
              })}
            </CardList>
          )}
        </Card>

        {/* Message Detail Viewer */}
        <Card
          padded={!compact}
          className={cn(
            'flex flex-col justify-between lg:col-span-7 [@media(max-height:520px)]:min-h-[240px]',
            compact ? 'min-h-[320px] p-3.5' : 'min-h-[380px]',
          )}
        >
          {loadingDetail ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-body text-ink-2">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Loading email content...</span>
            </div>
          ) : !selectedMessage ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-body text-ink-3">
              <MailOpen className="mb-2 h-8 w-8 text-ink-3" />
              <p>Select a message from the inbox to read its contents.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="min-w-0 space-y-1">
                  <h3 className="font-display text-title font-bold text-ink">
                    {selectedMessage.subject}
                  </h3>
                  <p className="break-all text-body text-ink-2">
                    From: <strong className="text-ink">{selectedMessage.from}</strong>
                  </p>
                  <p className="tabular text-micro normal-case tracking-normal text-ink-3">
                    {selectedMessage.date}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setPendingMutation({
                        type: 'markRead',
                        message: selectedMessage,
                        markAsRead: selectedMessage.isUnread,
                      })
                    }
                  >
                    {selectedMessage.isUnread ? 'Mark Read' : 'Mark Unread'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() =>
                      setPendingMutation({
                        type: 'trash',
                        message: selectedMessage,
                      })
                    }
                    className="border border-danger/35 text-danger hover:bg-danger-soft"
                  >
                    Trash
                  </Button>
                </div>
              </div>

              <Card
                tone="inset"
                className="max-h-[360px] overflow-y-auto whitespace-pre-wrap p-4 text-body leading-relaxed text-ink [@media(max-height:520px)]:max-h-[220px]"
              >
                {selectedMessage.bodyText || '(Empty message body)'}
              </Card>
            </div>
          )}
        </Card>
      </div>

      {/* Mandatory User Confirmation Dialog for Mutating/Destructive Gmail Actions */}
      {pendingMutation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <Card glass className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto p-6 shadow-e2">
            <h3 className="font-display text-title font-semibold text-ink">
              {pendingMutation.type === 'send' && 'Confirm Sending Email'}
              {pendingMutation.type === 'trash' && 'Move Email to Trash?'}
              {pendingMutation.type === 'markRead' && 'Update Email Read Status?'}
            </h3>

            <p className="text-body leading-relaxed text-ink-2">
              {pendingMutation.type === 'send' && (
                <>
                  Send email to <strong className="text-ink">{pendingMutation.to}</strong> with
                  subject{' '}
                  <strong className="text-ink">&ldquo;{pendingMutation.subject}&rdquo;</strong>?
                </>
              )}
              {pendingMutation.type === 'trash' && (
                <>
                  Move{' '}
                  <strong className="text-ink">
                    &ldquo;{pendingMutation.message.subject}&rdquo;
                  </strong>{' '}
                  from <strong className="text-ink">{pendingMutation.message.from}</strong> to Gmail
                  Trash?
                </>
              )}
              {pendingMutation.type === 'markRead' && (
                <>
                  Mark{' '}
                  <strong className="text-ink">
                    &ldquo;{pendingMutation.message.subject}&rdquo;
                  </strong>{' '}
                  as{' '}
                  <strong className="text-ink">
                    {pendingMutation.markAsRead ? 'read' : 'unread'}
                  </strong>
                  ?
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
                variant={pendingMutation.type === 'trash' ? 'danger' : 'primary'}
                size="sm"
                loading={mutating}
                onClick={() => void executeConfirmedMutation()}
              >
                {pendingMutation.type === 'send'
                  ? 'Confirm & Send'
                  : pendingMutation.type === 'trash'
                    ? 'Confirm Trash'
                    : 'Confirm'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
