export type EventKind = 'connect' | 'auth' | 'delta' | 'close' | 'error';

export interface StreamEvent {
  ts: string;
  event: EventKind;
  session: string;
  host?: string;
  bytes?: number;
  status?: number;
  message?: string;
  raw?: string;
}

export interface ParseIssue {
  line: number;
  reason: string;
}

export interface ParseResult {
  events: StreamEvent[];
  issues: ParseIssue[];
}

const EVENT_KINDS: readonly EventKind[] = [
  'connect',
  'auth',
  'delta',
  'close',
  'error',
];

const EVENT_KIND_SET = new Set<string>(EVENT_KINDS);

export function isEventKind(value: unknown): value is EventKind {
  return typeof value === 'string' && EVENT_KIND_SET.has(value);
}

function issue(line: number, reason: string): ParseIssue {
  return { line, reason };
}

export function isParseIssue(value: StreamEvent | ParseIssue): value is ParseIssue {
  return 'reason' in value;
}

export function parseLine(line: string, lineNumber: number): StreamEvent | ParseIssue {
  const trimmed = line.trim();
  if (trimmed.length === 0) {
    return issue(lineNumber, 'empty line');
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(trimmed);
  } catch {
    return issue(lineNumber, 'invalid json');
  }

  if (typeof decoded !== 'object' || decoded === null || Array.isArray(decoded)) {
    return issue(lineNumber, 'record must be an object');
  }

  const record = decoded as Record<string, unknown>;
  if (!isEventKind(record.event)) {
    return issue(lineNumber, 'unknown event kind');
  }
  if (typeof record.ts !== 'string' || record.ts.length === 0) {
    return issue(lineNumber, 'missing ts');
  }
  if (typeof record.session !== 'string' || record.session.length === 0) {
    return issue(lineNumber, 'missing session');
  }

  const event: StreamEvent = {
    ts: record.ts,
    event: record.event,
    session: record.session,
  };

  if (record.host !== undefined) {
    if (typeof record.host !== 'string') {
      return issue(lineNumber, 'host must be a string');
    }
    event.host = record.host;
  }

  if (record.bytes !== undefined) {
    if (typeof record.bytes !== 'number' || !Number.isFinite(record.bytes) || record.bytes < 0) {
      return issue(lineNumber, 'bytes must be a non-negative number');
    }
    event.bytes = record.bytes;
  }

  if (record.status !== undefined) {
    if (typeof record.status !== 'number' || !Number.isInteger(record.status) || record.status < 0) {
      return issue(lineNumber, 'status must be a non-negative integer');
    }
    event.status = record.status;
  }

  if (record.message !== undefined) {
    if (typeof record.message !== 'string') {
      return issue(lineNumber, 'message must be a string');
    }
    event.message = record.message;
  }

  if (record.raw !== undefined) {
    if (typeof record.raw !== 'string') {
      return issue(lineNumber, 'raw must be a string');
    }
    event.raw = record.raw;
  }

  return event;
}

export function parseStream(text: string): ParseResult {
  const events: StreamEvent[] = [];
  const issues: ParseIssue[] = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((line, index) => {
    if (line.trim().length === 0) {
      return;
    }
    const parsed = parseLine(line, index + 1);
    if (isParseIssue(parsed)) {
      issues.push(parsed);
    } else {
      events.push(parsed);
    }
  });

  return { events, issues };
}

export function filterEvents(events: readonly StreamEvent[], kind: EventKind): StreamEvent[] {
  return events.filter((event) => event.event === kind);
}

export function summarize(events: readonly StreamEvent[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const event of events) {
    counts[event.event] = (counts[event.event] ?? 0) + 1;
  }
  return counts;
}
