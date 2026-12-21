import { describe, expect, it } from 'vitest';
import { evaluateDocument } from '../../src/core/evaluate';
import { collectNames, evaluateFormula, parseFormula } from '../../src/core/formula';
import { createSquareDocument } from '../../src/model/samples';

const scope = new Map([['엉덩이둘레', 960], ['전체여유량', 80], ['size_2', 12.5]]);

describe('formula grammar', () => {
  it.each([
    ['(엉덩이둘레 + 전체여유량) / 4', 260],
    ['1.25 + 2.5 * 4', 11.25],
    ['-(size_2 - 2.5) / 4', -2.5],
    ['24 / 4 / 3 - 5 + 2', -1],
  ])('evaluates %s to %s', (source, value) => {
    expect(evaluateFormula(source, scope)).toEqual({ ok: true, value });
  });

  it('lists dependencies once, in first-appearance order', () => {
    const result = parseFormula('전체여유량 + size_2 * 엉덩이둘레 - 전체여유량');
    if (!result.ok) throw new Error(result.error.message);
    expect(collectNames(result.value)).toEqual(['전체여유량', 'size_2', '엉덩이둘레']);
  });

  it.each(['<', '>', '=', '<=', '>=', '==', '!='])('rejects comparison operator %s at its position', (operator) => {
    expect(parseFormula(`1 ${operator} 2`)).toMatchObject({
      ok: false, error: { code: 'syntax', position: 2 },
    });
  });

  it('locates unexpected syntax in the original source', () => {
    expect(parseFormula('3 + )')).toMatchObject({
      ok: false, error: { code: 'syntax', position: 4 },
    });
  });

  it('identifies an undefined Hangul name and its source position', () => {
    expect(evaluateFormula('1 + 모르는치수', scope)).toMatchObject({
      ok: false, error: { code: 'unknown-name', name: '모르는치수', position: 4 },
    });
  });

  it('distinguishes a computed zero divisor from non-finite arithmetic', () => {
    expect(evaluateFormula('12 / (size_2 - 12.5)', scope)).toMatchObject({
      ok: false, error: { code: 'division-by-zero' },
    });
    const finiteOperand = '9'.repeat(200);
    expect(evaluateFormula(`${finiteOperand} * ${finiteOperand}`, scope)).toMatchObject({
      ok: false, error: { code: 'non-finite' },
    });
  });

  it('reports a cycle in the affected variables while evaluating independent values', () => {
    const document = createSquareDocument();
    document.variables = [
      { id: 'width', name: '폭', expression: '높이 + 1' },
      { id: 'height', name: '높이', expression: '폭 + 2' },
      { id: 'independent', name: '독립값', expression: '2 * 3' },
    ];
    const evaluation = evaluateDocument(document);
    const cycles = evaluation.errors.filter(({ error }) => error.code === 'cycle');
    expect(cycles.length).toBeGreaterThan(0);
    for (const { field, error } of cycles) {
      expect(field).toMatchObject({ kind: 'variable', id: expect.stringMatching(/^(width|height)$/) });
      expect(error).toMatchObject({ name: expect.stringMatching(/^(폭|높이)$/) });
    }
    expect(evaluation.scope.has('폭')).toBe(false);
    expect(evaluation.scope.has('높이')).toBe(false);
    expect(evaluation.scope.get('독립값')).toBe(6);
  });
});
