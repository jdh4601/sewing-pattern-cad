import { describe, expect, it } from 'vitest';

import { FormulaErrorCode, GeometryErrorCode } from '../model/document';
import { formatExportError } from './formulaErrors';

describe('formatExportError', () => {
  it('formats_geometryFormulaAndWidenedPdfFontExportErrors_inKorean', () => {
    expect(
      formatExportError({ code: GeometryErrorCode.OpenOutline, message: '열린 외곽선' }),
    ).toContain('열린 외곽선');
    expect(
      formatExportError({ code: FormulaErrorCode.DivisionByZero, message: '0 나눗셈' }),
    ).toContain('0으로 나눌 수 없습니다');
    expect(
      formatExportError({
        code: 'font-error',
        message: '한글 폰트를 불러올 수 없습니다.',
      }),
    ).toBe('한글 폰트를 불러올 수 없습니다.');
    expect(
      formatExportError({
        code: 'pdf-error',
        message: 'PDF 생성에 실패했습니다.',
      }),
    ).toBe('PDF 생성에 실패했습니다.');
  });
});
