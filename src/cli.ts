import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { filterEvents, isEventKind, parseStream, summarize, type EventKind } from './parser.ts';

const USAGE = [
  'Usage: sparity <stream.log> [--event <kind>] [--summary] [--pretty]',
  '',
  'Event kinds: connect, auth, delta, close, error',
].join('\n');

function fail(message: string): never {
  process.stderr.write(`${message}\n${USAGE}\n`);
  process.exit(2);
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      event: { type: 'string' },
      summary: { type: 'boolean' },
      pretty: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return;
  }

  const file = positionals[0];
  if (file === undefined) {
    fail('missing input file');
  }
  if (positionals.length > 1) {
    fail('expected one input file');
  }

  const requested = values.event;
  let eventFilter: EventKind | undefined;
  if (requested !== undefined) {
    if (!isEventKind(requested)) {
      fail(`unknown event kind: ${requested}`);
    }
    eventFilter = requested;
  }

  const text = await readFile(resolve(file), 'utf8');
  const parsed = parseStream(text);

  for (const problem of parsed.issues) {
    process.stderr.write(`line ${problem.line}: ${problem.reason}\n`);
  }

  const selected = eventFilter === undefined ? parsed.events : filterEvents(parsed.events, eventFilter);

  if (values.summary) {
    console.log(JSON.stringify(summarize(selected), null, 2));
  } else {
    for (const event of selected) {
      console.log(JSON.stringify(event));
    }
  }

  if (parsed.issues.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`sparity: ${message}\n`);
  process.exitCode = 1;
});
