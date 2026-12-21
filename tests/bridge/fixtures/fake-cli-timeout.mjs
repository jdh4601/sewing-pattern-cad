#!/usr/bin/env node
import process from 'node:process';
import { setTimeout } from 'node:timers';

process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));

setTimeout(() => process.exit(0), 30_000);
