#!/usr/bin/env node
import fs from 'node:fs';
import process from 'node:process';

fs.readFileSync(0, 'utf8');
process.stdout.write(
  `${JSON.stringify({
    type: 'result',
    subtype: 'success',
    is_error: false,
    structured_output: { kind: 'not-a-valid-kind', bogus: true },
  })}\n`,
);
