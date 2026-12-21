import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { DocumentError, PatternDocument } from '../model/document';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, FormulaErrorCode } from '../model/document';
import { evaluatePatternDocument } from '../ui/coreAdapter';
import { formatFormulaError } from '../ui/formulaErrors';
import { Fields } from './Fields';

function makeFormulaDoc(expression: string, extraVars: PatternDocument['variables'] = []): PatternDocument {
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    displayUnit: 'mm',
    meta: { title: '수식 테스트', practiceOnly: true, seamAllowanceIncluded: false },
    dimensions: [
      { id: 'd-hip', name: '엉덩이둘레', value: 960 },
      { id: 'd-ease', name: '전체여유량', value: 80 },
    ],
    variables: [
      { id: 'v-width', name: '엉덩이선폭', expression },
      ...extraVars,
    ],
    points: [],
    segments: [],
    pieces: [],
  };
}

describe('Task 02: Fields (dimensions, variables, inline errors, IME)', () => {
  it('formats_distinctKoreanMessages_forEveryFormulaErrorCode', () => {
    const codes = Object.values(FormulaErrorCode);
    const messages = codes.map((code) => formatFormulaError({ code, message: '', name: '변수A', position: 3 }));
    expect(new Set(messages).size).toBe(codes.length);
    expect(formatFormulaError({ code: FormulaErrorCode.DivisionByZero, message: '' })).toContain('0');
    expect(formatFormulaError({ code: FormulaErrorCode.UnknownName, message: '', name: '없는변수' })).toContain('없는변수');
    expect(formatFormulaError({ code: FormulaErrorCode.Cycle, message: '', name: '순환' })).toContain('순환');
  });

  it('evaluates_hipFormula960And80_to260mm', () => {
    const doc = makeFormulaDoc('(엉덩이둘레 + 전체여유량) / 4');
    const evaluated = evaluatePatternDocument(doc);

    render(
      <Fields
        document={doc}
        evaluated={evaluated}
        onUpdateDimension={vi.fn()}
        onAddDimension={vi.fn()}
        onRemoveDimension={vi.fn()}
        onUpdateVariable={vi.fn()}
        onAddVariable={vi.fn()}
        onRemoveVariable={vi.fn()}
      />,
    );

    expect(screen.getByText('260 mm')).toBeTruthy();
  });

  it('displays_inlineErrorMessages_forDivisionByZeroUnknownAndCycle', () => {
    const divZeroDoc = makeFormulaDoc('엉덩이둘레 / 0');
    const divZeroEval = evaluatePatternDocument(divZeroDoc);
    const { rerender } = render(
      <Fields
        document={divZeroDoc}
        evaluated={divZeroEval}
        onUpdateDimension={vi.fn()}
        onAddDimension={vi.fn()}
        onRemoveDimension={vi.fn()}
        onUpdateVariable={vi.fn()}
        onAddVariable={vi.fn()}
        onRemoveVariable={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('0으로 나눌 수 없습니다');

    const unknownDoc = makeFormulaDoc('알수없는치수 / 4');
    rerender(
      <Fields
        document={unknownDoc}
        evaluated={evaluatePatternDocument(unknownDoc)}
        onUpdateDimension={vi.fn()}
        onAddDimension={vi.fn()}
        onRemoveDimension={vi.fn()}
        onUpdateVariable={vi.fn()}
        onAddVariable={vi.fn()}
        onRemoveVariable={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('알 수 없는 이름');

    const cycleDoc = makeFormulaDoc('보조변수 + 1', [
      { id: 'v-b', name: '보조변수', expression: '엉덩이선폭 + 1' },
    ]);
    const cycleEval = evaluatePatternDocument(cycleDoc);
    const hasCycle = cycleEval.errors.some(
      (err: DocumentError) => err.error.code === FormulaErrorCode.Cycle,
    );
    expect(hasCycle).toBe(true);
    rerender(
      <Fields
        document={cycleDoc}
        evaluated={cycleEval}
        onUpdateDimension={vi.fn()}
        onAddDimension={vi.fn()}
        onRemoveDimension={vi.fn()}
        onUpdateVariable={vi.fn()}
        onAddVariable={vi.fn()}
        onRemoveVariable={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('alert').some((el) => el.textContent?.includes('순환 참조'))).toBe(true);
  });

  it('doesNotCommit_variableExpressionOnEnter_whileKoreanImeIsComposing', () => {
    const doc = makeFormulaDoc('(엉덩이둘레 + 전체여유량) / 4');
    const onUpdateVariable = vi.fn();

    render(
      <Fields
        document={doc}
        evaluated={evaluatePatternDocument(doc)}
        onUpdateDimension={vi.fn()}
        onAddDimension={vi.fn()}
        onRemoveDimension={vi.fn()}
        onUpdateVariable={onUpdateVariable}
        onAddVariable={vi.fn()}
        onRemoveVariable={vi.fn()}
      />,
    );

    const exprInput = screen.getByLabelText('변수 엉덩이선폭 수식');
    fireEvent.compositionStart(exprInput);
    fireEvent.change(exprInput, { target: { value: '엉덩이둘레 / 2' } });
    fireEvent.keyDown(exprInput, { key: 'Enter', isComposing: true });
    expect(onUpdateVariable).not.toHaveBeenCalled();

    fireEvent.compositionEnd(exprInput);
    fireEvent.keyDown(exprInput, { key: 'Enter', isComposing: false });
    expect(onUpdateVariable).toHaveBeenCalledWith('v-width', { expression: '엉덩이둘레 / 2' });
  });

  it('places_dimensionNameInput_onDedicatedFullWidthRow_separateFromValueInput', () => {
    const doc = makeFormulaDoc('(엉덩이둘레 + 전체여유량) / 4');
    render(
      <Fields
        document={doc}
        evaluated={evaluatePatternDocument(doc)}
        onUpdateDimension={vi.fn()}
        onAddDimension={vi.fn()}
        onRemoveDimension={vi.fn()}
        onUpdateVariable={vi.fn()}
        onAddVariable={vi.fn()}
        onRemoveVariable={vi.fn()}
      />,
    );

    const nameInput = screen.getByLabelText('치수 엉덩이둘레 이름');
    const valueInput = screen.getByLabelText('치수 엉덩이둘레 값');

    // Name input must NOT share the same flex row as the numeric value input (prevents truncation at 1024-1440px)
    expect(nameInput.parentElement).not.toBe(valueInput.parentElement);
    expect(nameInput.className).toContain('field-name-full');
  });
});
