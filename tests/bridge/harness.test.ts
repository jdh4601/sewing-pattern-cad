// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseBridgeStartup } from './bridgeHarness';

describe('parseBridgeStartup', () => {
  it.each([
    ['JSON line', '{"url":"http://127.0.0.1:54321","token":"abc1234567890def"}', 54321, 'abc1234567890def'],
    ['Korean terminal banner', '브리지 주소: http://127.0.0.1:8787\n일회용 토큰: tok_9876543210xyz\n', 8787, 'tok_9876543210xyz'],
    ['English labeled output', 'Listening on http://127.0.0.1:41234\nToken: deadbeefcafebabe0123\n', 41234, 'deadbeefcafebabe0123'],
    ['Bearer header hint', 'Bridge ready at http://localhost:50001 (Authorization: Bearer secretTokenValue99)', 50001, 'secretTokenValue99'],
  ])('parses %s', (_label, output, expectedPort, expectedToken) => {
    expect(parseBridgeStartup(output)).toEqual({
      url: `http://127.0.0.1:${expectedPort}`,
      port: expectedPort,
      token: expectedToken,
    });
  });

  it('returns null when port or token is missing', () => {
    expect(parseBridgeStartup('starting...')).toBeNull();
    expect(parseBridgeStartup('http://127.0.0.1:8787\n')).toBeNull();
  });
});
