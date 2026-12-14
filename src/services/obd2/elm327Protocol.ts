import { PidCode } from '../../types/ramti';
import { decodePidBytes, decodeSupportedPidsBitmap } from './pidCatalog';

export interface ParsedObdResponse {
  ok: boolean;
  errorReason?: 'NO_DATA' | 'UNABLE_TO_CONNECT' | 'BUS_ERROR' | 'SYNTAX_ERROR' | 'MALFORMED';
  rawClean: string;
  bytes: number[];
}

export function cleanElmResponse(raw: string): string {
  return raw
    .replace(/>/g, '')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.toUpperCase().startsWith('SEARCHING'))
    .join(' ')
    .trim();
}

export function parseElmMode01Frame(raw: string, requestedPid: string): ParsedObdResponse {
  const cleaned = cleanElmResponse(raw);
  const upper = cleaned.toUpperCase();

  if (!upper) {
    return { ok: false, errorReason: 'MALFORMED', rawClean: cleaned, bytes: [] };
  }
  if (upper.includes('NO DATA')) {
    return { ok: false, errorReason: 'NO_DATA', rawClean: cleaned, bytes: [] };
  }
  if (upper.includes('UNABLE TO CONNECT')) {
    return { ok: false, errorReason: 'UNABLE_TO_CONNECT', rawClean: cleaned, bytes: [] };
  }
  if (upper.includes('BUS INIT') || upper.includes('CAN ERROR') || upper.includes('ERROR')) {
    return { ok: false, errorReason: 'BUS_ERROR', rawClean: cleaned, bytes: [] };
  }
  if (upper.includes('?')) {
    return { ok: false, errorReason: 'SYNTAX_ERROR', rawClean: cleaned, bytes: [] };
  }

  // Strip spaces so both "41 0C 1A F8" and "410C1AF8" work reliably
  const compact = upper.replace(/\s+/g, '');
  const expectedPrefix = `41${requestedPid.slice(2, 4).toUpperCase()}`;
  const idx = compact.indexOf(expectedPrefix);
  if (idx === -1) {
    return { ok: false, errorReason: 'MALFORMED', rawClean: cleaned, bytes: [] };
  }

  const payloadHex = compact.slice(idx + 4);
  if (payloadHex.length < 2 || !/^[0-9A-F]+$/.test(payloadHex)) {
    return { ok: false, errorReason: 'MALFORMED', rawClean: cleaned, bytes: [] };
  }

  const bytes: number[] = [];
  for (let i = 0; i + 1 < payloadHex.length; i += 2) {
    bytes.push(parseInt(payloadHex.slice(i, i + 2), 16));
  }

  return { ok: true, rawClean: cleaned, bytes };
}

export function parseAndDecodePid(
  raw: string,
  pid: PidCode,
): {
  ok: boolean;
  numericValue: number | null;
  textValue: string | null;
  rawHex: string | null;
  errorReason?: ParsedObdResponse['errorReason'];
} {
  const parsed = parseElmMode01Frame(raw, pid);
  if (!parsed.ok) {
    return {
      ok: false,
      numericValue: null,
      textValue: null,
      rawHex: parsed.rawClean || null,
      errorReason: parsed.errorReason,
    };
  }

  const decoded = decodePidBytes(pid, parsed.bytes);
  if (!decoded) {
    return {
      ok: false,
      numericValue: null,
      textValue: null,
      rawHex: parsed.rawClean,
      errorReason: 'MALFORMED',
    };
  }

  return {
    ok: true,
    numericValue: decoded.numericValue,
    textValue: decoded.textValue,
    rawHex: parsed.rawClean,
  };
}

export function parseSupportedBitmapResponse(raw: string, basePidHex: '0100' | '0120' | '0140'): {
  ok: boolean;
  pids: PidCode[];
  hasNextBlock: boolean;
} {
  const parsed = parseElmMode01Frame(raw, basePidHex);
  if (!parsed.ok || parsed.bytes.length < 4) {
    return { ok: false, pids: [], hasNextBlock: false };
  }
  const baseNum = parseInt(basePidHex.slice(2, 4), 16);
  const pids = decodeSupportedPidsBitmap(baseNum, parsed.bytes.slice(0, 4));
  // Bit 0 of byte 3 indicates if the next 0x20 PID range is supported
  const hasNextBlock = (parsed.bytes[3] & 0x01) !== 0;
  return { ok: true, pids, hasNextBlock };
}
