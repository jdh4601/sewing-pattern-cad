#!/usr/bin/env node
import fs from 'node:fs';
import process from 'node:process';

fs.readFileSync(0, 'utf8');
process.stdout.write('<<< NOT VALID JSON AT ALL >>>\n');
