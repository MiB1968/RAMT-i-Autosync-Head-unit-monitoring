export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  labelIds: string[];
  isUnread: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
}

export class GmailAuthExpiredError extends Error {
  constructor(message = 'Gmail access token expired or revoked. Please sign in with Google again.') {
    super(message);
    this.name = 'GmailAuthExpiredError';
  }
}

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

function decodeBase64Url(encoded: string): string {
  try {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const binary = atob(base64 + pad);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function extractPlainBody(payload?: GmailPayloadPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const found = extractPlainBody(part);
      if (found) return found;
    }
  }
  if (payload.body?.data) {
    const raw = decodeBase64Url(payload.body.data);
    // Strip HTML tags safely if only text/html was returned
    return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function getHeader(headers: Array<{ name?: string; value?: string }> | undefined, target: string): string {
  if (!headers) return '';
  const match = headers.find((h) => h.name?.toLowerCase() === target.toLowerCase());
  return match?.value || '';
}

async function gmailFetch<T>(
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new GmailAuthExpiredError();
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg =
      (errBody as { error?: { message?: string } })?.error?.message ||
      `Gmail API error (${res.status})`;
    throw new Error(msg);
  }

  if (res.status === 204) {
    return {} as T;
  }

  return (await res.json()) as T;
}

export async function getGmailProfile(
  accessToken: string,
): Promise<{ emailAddress: string; messagesTotal: number }> {
  return gmailFetch(accessToken, '/profile');
}

export async function listGmailMessages(
  accessToken: string,
  query = '',
  maxResults = 15,
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({
    maxResults: String(maxResults),
  });
  if (query.trim()) {
    params.set('q', query.trim());
  }

  const listData = await gmailFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    accessToken,
    `/messages?${params.toString()}`,
  );

  const refs = listData.messages || [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.map((ref) =>
      gmailFetch<{
        id: string;
        threadId: string;
        snippet?: string;
        labelIds?: string[];
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      }>(
        accessToken,
        `/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`,
      ),
    ),
  );

  return details.map((msg) => {
    const headers = msg.payload?.headers;
    const labels = msg.labelIds || [];
    return {
      id: msg.id,
      threadId: msg.threadId,
      subject: getHeader(headers, 'Subject') || '(No Subject)',
      from: getHeader(headers, 'From') || 'Unknown Sender',
      to: getHeader(headers, 'To') || '',
      date: getHeader(headers, 'Date') || '',
      snippet: msg.snippet || '',
      labelIds: labels,
      isUnread: labels.includes('UNREAD'),
    };
  });
}

export async function getGmailMessageDetail(
  accessToken: string,
  messageId: string,
): Promise<GmailMessageDetail> {
  const msg = await gmailFetch<{
    id: string;
    threadId: string;
    snippet?: string;
    labelIds?: string[];
    payload?: GmailPayloadPart & { headers?: Array<{ name?: string; value?: string }> };
  }>(accessToken, `/messages/${encodeURIComponent(messageId)}?format=full`);

  const headers = msg.payload?.headers;
  const labels = msg.labelIds || [];
  const bodyText = extractPlainBody(msg.payload) || msg.snippet || '';

  return {
    id: msg.id,
    threadId: msg.threadId,
    subject: getHeader(headers, 'Subject') || '(No Subject)',
    from: getHeader(headers, 'From') || 'Unknown Sender',
    to: getHeader(headers, 'To') || '',
    date: getHeader(headers, 'Date') || '',
    snippet: msg.snippet || '',
    labelIds: labels,
    isUnread: labels.includes('UNREAD'),
    bodyText,
  };
}

export async function sendGmailMessage(
  accessToken: string,
  input: { to: string; subject: string; body: string },
): Promise<{ id: string }> {
  const cleanTo = input.to.trim().replace(/[\r\n]/g, '');
  const cleanSubject = input.subject.trim().replace(/[\r\n]/g, '');
  const rawMime = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    '',
    input.body,
  ].join('\r\n');

  const raw = encodeBase64Url(rawMime);
  return gmailFetch(accessToken, '/messages/send', {
    method: 'POST',
    body: JSON.stringify({ raw }),
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function setGmailMessageReadStatus(
  accessToken: string,
  messageId: string,
  markAsRead: boolean,
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/modify`, {
    method: 'POST',
    body: JSON.stringify(
      markAsRead ? { removeLabelIds: ['UNREAD'] } : { addLabelIds: ['UNREAD'] },
    ),
  });
}
