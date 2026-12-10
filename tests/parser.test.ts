import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterEvents, isParseIssue, parseLine, parseStream, summarize } from '../src/parser.ts';

const sample = [
  '{"ts":"2025-02-03T10:00:00Z","event":"connect","session":"s-1","host":"bastion"}',
  '{"ts":"2025-02-03T10:00:02Z","event":"delta","session":"s-1","bytes":2048}',
  '{"ts":"2025-02-03T10:00:03Z","event":"close","session":"s-1","status":0}',
].join('\n');

test('parses valid records and keeps optional fields', () => {
  const result = parseStream(sample);
  assert.equal(result.issues.length, 0);
  assert.equal(result.events.length, 3);
  assert.equal(result.events[0]?.host, 'bastion');
  assert.equal(result.events[1]?.bytes, 2048);
  assert.equal(result.events[2]?.status, 0);
});

test('filters records by event kind', () => {
  const result = parseStream(sample);
  const deltas = filterEvents(result.events, 'delta');
  assert.equal(deltas.length, 1);
  assert.equal(deltas[0]?.session, 's-1');
});

test('summarizes event counts', () => {
  const result = parseStream(sample);
  assert.deepEqual(summarize(result.events), { connect: 1, delta: 1, close: 1 });
});

test('continues after malformed lines', () => {
  const input = [
    'not json',
    '{"ts":"2025-02-03T10:00:00Z","event":"delta","session":"s-2","bytes":12}',
    '{"ts":"2025-02-03T10:00:01Z","event":"bogus","session":"s-2"}',
  ].join('\n');
  const result = parseStream(input);
  assert.equal(result.events.length, 1);
  assert.equal(result.issues.length, 2);
  assert.match(result.issues[0]?.reason ?? '', /invalid json/);
  assert.match(result.issues[1]?.reason ?? '', /unknown event kind/);
});

test('ignores blank lines', () => {
  const result = parseStream('\n\n{"ts":"t","event":"auth","session":"s"}\n');
  assert.equal(result.events.length, 1);
  assert.equal(result.issues.length, 0);
});

test('rejects negative byte counts', () => {
  const result = parseLine('{"ts":"t","event":"delta","session":"s","bytes":-1}', 7);
  assert.equal(isParseIssue(result), true);
  if (isParseIssue(result)) {
    assert.equal(result.line, 7);
    assert.match(result.reason, /bytes/);
  }
});

test('rejects non-integer status values', () => {
  const result = parseLine('{"ts":"t","event":"close","session":"s","status":1.5}', 9);
  assert.equal(isParseIssue(result), true);
  if (isParseIssue(result)) {
    assert.match(result.reason, /status/);
  }
});

test('rejects optional fields with wrong types', () => {
  const host = parseLine('{"ts":"t","event":"connect","session":"s","host":4}', 11);
  assert.equal(isParseIssue(host), true);
  if (isParseIssue(host)) {
    assert.match(host.reason, /host/);
  }

  const message = parseLine('{"ts":"t","event":"error","session":"s","message":false}', 12);
  assert.equal(isParseIssue(message), true);
  if (isParseIssue(message)) {
    assert.match(message.reason, /message/);
  }
});
