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
      <div className="max-w-xl mx-auto my-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-8 text-center space-y-5 shadow-xl">
        <div className="mx-auto h-14 w-14 rounded-2xl border border-blue-500/30 bg-blue-600/10 flex items-center justify-center text-blue-500">
          <Mail className="h-7 w-7" />
        </div>
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Connect Gmail to RAMTi AUTOSYNC
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Sign in with Google to view your Gmail messages and email validated OBD2 vehicle monitoring reports directly from the cockpit.
          </p>
        </div>

        {authNotice && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-left text-xs text-amber-200">
            <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{authNotice}</span>
          </div>
        )}

        <div className="flex justify-center pt-1">
          <GoogleSignInButton onClick={() => void onConnectGmail()} loading={isConnecting} />
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          OAuth access tokens are stored strictly in memory for this session and cleared on sign out.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Mail className="h-5 w-5 text-cyan-500" />
            <span>Gmail Diagnostics &amp; Inbox</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
            {profileEmail ? `Connected mailbox: ${profileEmail}` : 'Loading mailbox profile...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadMailbox(searchQuery)}
            disabled={loadingList}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCompose(true)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>Compose Email</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-xs text-red-200">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void onConnectGmail()}
            className="shrink-0 font-semibold text-cyan-300 hover:underline cursor-pointer"
          >
            Reconnect
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Compose Panel */}
      {showCompose && (
        <form
          onSubmit={handleRequestSend}
          className="rounded-2xl border border-blue-500/40 bg-white dark:bg-[#0F1520] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Compose Message
            </h3>
            <button
              type="button"
              onClick={() => setShowCompose(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close composer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Recipient (To)
              </label>
              <input
                type="email"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                placeholder="service@example.com"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="RAMTi AUTOSYNC Vehicle Monitoring Report"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Message Body
            </label>
            <textarea
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message or diagnostic report..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowCompose(false)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Review &amp; Send</span>
            </button>
          </div>
        </form>
      )}

      {/* Search + Inbox / Message Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-4 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadMailbox(searchQuery);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Gmail (e.g. RAMTi, service)..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-700 cursor-pointer"
            >
              Search
            </button>
          </form>

          {loadingList ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 space-y-2">
              <Inbox className="h-6 w-6 mx-auto text-slate-400" />
              <p>No Gmail messages found matching this query.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[460px] overflow-y-auto">
              {messages.map((msg) => {
                const isSelected = selectedMessage?.id === msg.id;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => void handleOpenMessage(msg)}
                    className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-500 bg-blue-600/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] hover:border-slate-400 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          msg.isUnread
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'font-medium text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {msg.from}
                      </span>
                      {msg.isUnread && (
                        <span className="text-[10px] font-semibold text-cyan-500 shrink-0">
                          UNREAD
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {msg.subject}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {msg.snippet}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Message Detail Viewer */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 flex flex-col justify-between min-h-[380px]">
          {loadingDetail ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              <span>Loading email content...</span>
            </div>
          ) : !selectedMessage ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-slate-500">
              <MailOpen className="h-8 w-8 text-slate-400 mb-2" />
              <p>Select a message from the inbox to read its contents.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1 min-w-0">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {selectedMessage.subject}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 break-all">
                    From: <strong>{selectedMessage.from}</strong>
                  </p>
                  <p className="text-[11px] font-mono-tabular text-slate-400">
                    {selectedMessage.date}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setPendingMutation({
                        type: 'markRead',
                        message: selectedMessage,
                        markAsRead: selectedMessage.isUnread,
                      })
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {selectedMessage.isUnread ? 'Mark Read' : 'Mark Unread'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingMutation({
                        type: 'trash',
                        message: selectedMessage,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-500 hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Trash</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-4 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[360px] overflow-y-auto">
                {selectedMessage.bodyText || '(Empty message body)'}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mandatory User Confirmation Dialog for Mutating/Destructive Gmail Actions */}
      {pendingMutation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0F1520] p-6 text-slate-100 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-semibold text-white">
              {pendingMutation.type === 'send' && 'Confirm Sending Email'}
              {pendingMutation.type === 'trash' && 'Move Email to Trash?'}
              {pendingMutation.type === 'markRead' && 'Update Email Read Status?'}
            </h3>

            <p className="text-xs text-slate-300 leading-relaxed">
              {pendingMutation.type === 'send' && (
                <>
                  Send email to <strong>{pendingMutation.to}</strong> with subject{' '}
                  <strong>&ldquo;{pendingMutation.subject}&rdquo;</strong>?
                </>
              )}
              {pendingMutation.type === 'trash' && (
                <>
                  Move <strong>&ldquo;{pendingMutation.message.subject}&rdquo;</strong> from{' '}
                  <strong>{pendingMutation.message.from}</strong> to Gmail Trash?
                </>
              )}
              {pendingMutation.type === 'markRead' && (
                <>
                  Mark <strong>&ldquo;{pendingMutation.message.subject}&rdquo;</strong> as{' '}
                  <strong>{pendingMutation.markAsRead ? 'read' : 'unread'}</strong>?
                </>
              )}
            </p>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setPendingMutation(null)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => void executeConfirmedMutation()}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer ${
                  pendingMutation.type === 'trash'
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                {mutating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {pendingMutation.type === 'send'
                    ? 'Confirm & Send'
                    : pendingMutation.type === 'trash'
                      ? 'Confirm Trash'
                      : 'Confirm'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
