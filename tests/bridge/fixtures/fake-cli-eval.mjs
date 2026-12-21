#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const evalPath = path.resolve(__dirname, '../../../fixtures/assist-eval.json');
const evalSuite = JSON.parse(fs.readFileSync(evalPath, 'utf8'));

function emitReply(reply) {
  const envelope = {
    type: 'result',
    subtype: 'success',
    is_error: false,
    result: '',
    structured_output: reply,
  };
  process.stdout.write(`${JSON.stringify(envelope)}\n`);
}

function matchEvalCase(stdin) {
  const sorted = [...evalSuite.cases].sort((a, b) => b.request.length - a.request.length);
  return sorted.find((item) => stdin.includes(item.request));
}

function replyForEvalCase(item, stdin) {
  if (item.category === 'clear') {
    return {
      kind: 'commands',
      commands: item.expectedCommands,
      summary: item.expectedSummary,
    };
  }
  if (item.category === 'ambiguous') {
    const script = item.clarificationScript ?? [];
    const answeredCount = script.filter((turn) => stdin.includes(turn.question)).length;
    if (answeredCount < script.length) {
      const nextTurn = script[answeredCount];
      return {
        kind: 'question',
        question: nextTurn.question,
        options: nextTurn.options,
      };
    }
    return {
      kind: 'commands',
      commands: item.resolvedCommands,
      summary: item.resolvedSummary,
    };
  }
  return {
    kind: 'cannot',
    reason: item.expectedReason,
  };
}

const stdin = fs.readFileSync(0, 'utf8');
const argsJoined = process.argv.slice(2).join(' ');

if (stdin.includes('SHELL_METACHAR_PROBE')) {
  if (argsJoined.includes('SHELL_METACHAR_PROBE') || argsJoined.includes('$(touch') || argsJoined.includes('`touch')) {
    process.stderr.write('FAIL: user request leaked into CLI argv instead of stdin\n');
    process.exit(2);
  }
  if (!stdin.includes('$(touch') || !stdin.includes('`touch')) {
    process.stderr.write('FAIL: shell metacharacters were altered before reaching stdin\n');
    process.exit(3);
  }
  emitReply({
    kind: 'cannot',
    reason: '셸 특수 문자가 표준 입력으로만 안전하게 전달되었습니다.',
  });
  process.exit(0);
}

const matched = matchEvalCase(stdin);
if (matched) {
  emitReply(replyForEvalCase(matched, stdin));
  process.exit(0);
}

emitReply({
  kind: 'commands',
  commands: [{ type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 }],
  summary: '앞판 엉덩이 옆점 X 보정을 +5 mm 변경합니다.',
});
