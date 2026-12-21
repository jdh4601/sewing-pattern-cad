import type { DisplayUnit, Result } from '../model/document';

export function formatLength(mm: number, unit: DisplayUnit, decimals = 3): string {
  const value = unit === 'cm' ? mm / 10 : mm;
  return String(Number(value.toFixed(Math.min(15, Math.max(0, decimals)))));
}

export function parseLength(text: string, unit: DisplayUnit): Result<number> {
  const input = text.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(input)) {
    return { ok: false, error: { code: 'syntax', message: '길이를 숫자로 입력하세요.' } };
  }
  const value = Number(input) * (unit === 'cm' ? 10 : 1);
  return Number.isFinite(value) ? { ok: true, value }
    : { ok: false, error: { code: 'non-finite', message: '길이 범위를 벗어났습니다.' } };
}
