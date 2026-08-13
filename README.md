# sparity-stream

Streaming audit logs from SSH gateways often arrive as newline-delimited JSON. This utility parses those records into typed events and filters them from a small CLI.

## Behavior

- Reads one JSON object per line and ignores blank lines.
- Validates `ts`, `event`, and `session` on every record.
- Supports `connect`, `auth`, `delta`, `close`, and `error` event kinds.
- Keeps optional `host`, `bytes`, `status`, `message`, and `raw` fields.
- Reports malformed lines on stderr and continues with later records.
- Rejects negative byte counts and non-integer status codes.

## Usage

```sh
node --experimental-strip-types src/cli.ts stream.log --event delta
```

Filtered records print as compact JSON lines. Use `--summary` to count events and `--pretty` for indented output.

Sample input:

```json
{"ts":"2025-02-03T10:00:00Z","event":"delta","session":"s-12","bytes":2048}
```

Sample output:

```json
{"ts":"2025-02-03T10:00:00Z","event":"delta","session":"s-12","bytes":2048}
```

## Caveats

- The parser does not validate timestamp formats; it preserves the source string.
- Event kinds outside the supported set are skipped and counted as issues.
- Malformed lines set exit code 1 after valid records are printed.
- Input is read fully into memory, which is fine for modest audit files.

## Tests

```sh
npm test
```
