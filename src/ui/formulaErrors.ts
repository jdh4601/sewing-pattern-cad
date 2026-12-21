import type { FormulaError, GeometryError } from '../model/document';
import { FormulaErrorCode, GeometryErrorCode } from '../model/document';

export function formatFormulaError(error: FormulaError): string {
  switch (error.code) {
    case FormulaErrorCode.Syntax: {
      const pos = error.position !== undefined ? ` (${error.position + 1}번째 글자)` : '';
      return `수식 구문 오류${pos}: 괄호나 연산자를 확인하세요.`;
    }
    case FormulaErrorCode.UnknownName: {
      const nameText = error.name ? ` "${error.name}"` : '';
      return `알 수 없는 이름${nameText}: 치수표나 변수 목록에 정의되어 있지 않습니다.`;
    }
    case FormulaErrorCode.Cycle: {
      const nameText = error.name ? ` ("${error.name}")` : '';
      return `순환 참조 오류${nameText}: 변수가 서로를 참조할 수 없습니다.`;
    }
    case FormulaErrorCode.DivisionByZero:
      return '0으로 나눌 수 없습니다: 나누는 값을 확인하세요.';
    case FormulaErrorCode.NonFinite:
      return '유한한 숫자가 아닙니다: 계산 결과가 범위를 벗어났습니다.';
  }
}

export function formatGeometryError(error: GeometryError): string {
  switch (error.code) {
    case GeometryErrorCode.DuplicatePoint:
      return '연속 중복점 오류: 같은 좌표의 점이 연속으로 배치되었습니다.';
    case GeometryErrorCode.OpenOutline:
      return '열린 외곽선 오류: 조각의 외곽선이 닫혀 있지 않습니다.';
    case GeometryErrorCode.SelfIntersection:
      return '자기 교차 오류: 외곽선이 스스로 교차합니다.';
    case GeometryErrorCode.MissingReference:
      return '참조 누락 오류: 존재하지 않는 점이나 선을 참조합니다.';
  }
}

export function isFormulaError(error: { code: string }): error is FormulaError {
  return (
    error.code === FormulaErrorCode.Syntax ||
    error.code === FormulaErrorCode.UnknownName ||
    error.code === FormulaErrorCode.Cycle ||
    error.code === FormulaErrorCode.DivisionByZero ||
    error.code === FormulaErrorCode.NonFinite
  );
}

export function isGeometryError(error: { code: string }): error is GeometryError {
  return (
    error.code === GeometryErrorCode.DuplicatePoint ||
    error.code === GeometryErrorCode.OpenOutline ||
    error.code === GeometryErrorCode.SelfIntersection ||
    error.code === GeometryErrorCode.MissingReference
  );
}

export function formatAnyDocumentError(error: FormulaError | GeometryError): string {
  if (isFormulaError(error)) {
    return formatFormulaError(error);
  }
  return formatGeometryError(error);
}

export function formatExportError(
  error: FormulaError | GeometryError | { code: string; message: string },
): string {
  if (isFormulaError(error)) {
    return formatFormulaError(error);
  }
  if (isGeometryError(error)) {
    return formatGeometryError(error);
  }
  return error.message || '내보내기 중 오류가 발생했습니다.';
}

export function isImeComposing(event: React.KeyboardEvent<HTMLInputElement>, composingRef: boolean): boolean {
  return composingRef || event.nativeEvent.isComposing || event.keyCode === 229;
}
