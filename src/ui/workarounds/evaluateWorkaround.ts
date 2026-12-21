import type {
  Coordinate,
  DocumentError,
  EvaluatedDocument,
  FormulaError,
  PatternDocument,
  ResolvedAxis,
  ResolvedPoint,
  Result,
} from '../../model/document';
import { FormulaErrorCode } from '../../model/document';

type Token =
  | { kind: 'number'; value: number; position: number }
  | { kind: 'name'; value: string; position: number }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' | '(' | ')'; position: number };

const NAME_START = /^[\p{L}_]/u;
const NAME_PART = /^[\p{L}\p{N}_]/u;

function tokenize(source: string): Result<Token[]> {
  const tokens: Token[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index] ?? '';
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if ('+-*/()'.includes(char)) {
      tokens.push({ kind: 'op', value: char as '+' | '-' | '*' | '/' | '(' | ')', position: index });
      index += 1;
      continue;
    }
    if (/[0-9.]/.test(char)) {
      const start = index;
      while (index < source.length && /[0-9.]/.test(source[index] ?? '')) index += 1;
      const raw = source.slice(start, index);
      const value = Number(raw);
      if (raw === '.' || !Number.isFinite(value)) {
        return { ok: false, error: { code: FormulaErrorCode.Syntax, message: '숫자 형식이 올바르지 않습니다.', position: start } };
      }
      tokens.push({ kind: 'number', value, position: start });
      continue;
    }
    if (NAME_START.test(char)) {
      const start = index;
      while (index < source.length && NAME_PART.test(source[index] ?? '')) index += 1;
      tokens.push({ kind: 'name', value: source.slice(start, index), position: start });
      continue;
    }
    return {
      ok: false,
      error: { code: FormulaErrorCode.Syntax, message: `허용되지 않는 문자 "${char}"`, position: index },
    };
  }
  return { ok: true, value: tokens };
}

class FormulaEvaluator {
  private readonly tokens: Token[];
  private readonly scope: ReadonlyMap<string, number>;
  private index = 0;

  constructor(tokens: Token[], scope: ReadonlyMap<string, number>) {
    this.tokens = tokens;
    this.scope = scope;
  }

  evaluate(): Result<number> {
    if (this.tokens.length === 0) {
      return { ok: false, error: { code: FormulaErrorCode.Syntax, message: '수식이 비어 있습니다.', position: 0 } };
    }
    const result = this.parseAddSub();
    if (!result.ok) return result;
    if (this.index < this.tokens.length) {
      const extra = this.tokens[this.index];
      return {
        ok: false,
        error: { code: FormulaErrorCode.Syntax, message: '예상하지 못한 토큰입니다.', position: extra?.position ?? 0 },
      };
    }
    if (!Number.isFinite(result.value)) {
      return { ok: false, error: { code: FormulaErrorCode.NonFinite, message: '계산 결과가 유한하지 않습니다.' } };
    }
    return result;
  }

  private parseAddSub(): Result<number> {
    let left = this.parseMulDiv();
    if (!left.ok) return left;
    while (this.index < this.tokens.length) {
      const token = this.tokens[this.index];
      if (token?.kind !== 'op' || (token.value !== '+' && token.value !== '-')) break;
      this.index += 1;
      const right = this.parseMulDiv();
      if (!right.ok) return right;
      left = { ok: true, value: token.value === '+' ? left.value + right.value : left.value - right.value };
    }
    return left;
  }

  private parseMulDiv(): Result<number> {
    let left = this.parseUnary();
    if (!left.ok) return left;
    while (this.index < this.tokens.length) {
      const token = this.tokens[this.index];
      if (token?.kind !== 'op' || (token.value !== '*' && token.value !== '/')) break;
      this.index += 1;
      const right = this.parseUnary();
      if (!right.ok) return right;
      if (token.value === '/' && right.value === 0) {
        return { ok: false, error: { code: FormulaErrorCode.DivisionByZero, message: '0으로 나눌 수 없습니다.', position: token.position } };
      }
      left = { ok: true, value: token.value === '*' ? left.value * right.value : left.value / right.value };
    }
    return left;
  }

  private parseUnary(): Result<number> {
    const token = this.tokens[this.index];
    if (token?.kind === 'op' && token.value === '-') {
      this.index += 1;
      const inner = this.parseUnary();
      return inner.ok ? { ok: true, value: -inner.value } : inner;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Result<number> {
    const token = this.tokens[this.index];
    if (!token) {
      return { ok: false, error: { code: FormulaErrorCode.Syntax, message: '수식이 끝나지 않았습니다.' } };
    }
    if (token.kind === 'number') {
      this.index += 1;
      return { ok: true, value: token.value };
    }
    if (token.kind === 'name') {
      this.index += 1;
      const value = this.scope.get(token.value);
      if (value === undefined) {
        return {
          ok: false,
          error: { code: FormulaErrorCode.UnknownName, message: `알 수 없는 이름 "${token.value}"`, name: token.value, position: token.position },
        };
      }
      return { ok: true, value };
    }
    if (token.kind === 'op' && token.value === '(') {
      this.index += 1;
      const inner = this.parseAddSub();
      if (!inner.ok) return inner;
      const close = this.tokens[this.index];
      if (close?.kind !== 'op' || close.value !== ')') {
        return { ok: false, error: { code: FormulaErrorCode.Syntax, message: '닫는 괄호가 없습니다.', position: token.position } };
      }
      this.index += 1;
      return inner;
    }
    return { ok: false, error: { code: FormulaErrorCode.Syntax, message: '수식 구문이 올바르지 않습니다.', position: token.position } };
  }
}

export function evaluateFormulaWorkaround(
  source: string,
  scope: ReadonlyMap<string, number>,
): Result<number, FormulaError> {
  const tokenized = tokenize(source);
  if (!tokenized.ok) return tokenized;
  return new FormulaEvaluator(tokenized.value, scope).evaluate();
}

function collectReferencedNames(source: string): string[] {
  const tokenized = tokenize(source);
  if (!tokenized.ok) return [];
  return tokenized.value.filter((t): t is Extract<Token, { kind: 'name' }> => t.kind === 'name').map((t) => t.value);
}

function resolveAxis(
  coord: Coordinate,
  scope: ReadonlyMap<string, number>,
  errors: DocumentError[],
  pointId: string,
  axis: 'x' | 'y',
): ResolvedAxis {
  if (coord.kind === 'free') {
    return { base: coord.value, offset: 0, value: coord.value };
  }
  const result = evaluateFormulaWorkaround(coord.expression, scope);
  if (!result.ok) {
    errors.push({ field: { kind: 'point', id: pointId, axis }, error: result.error });
    return { base: 0, offset: coord.offset, value: coord.offset };
  }
  return { base: result.value, offset: coord.offset, value: result.value + coord.offset };
}

/**
 * Local UI fallback used only while src/core/evaluate.ts throws NotImplementedError.
 */
export function evaluateDocumentWorkaround(document: PatternDocument): EvaluatedDocument {
  const scope = new Map<string, number>();
  const errors: DocumentError[] = [];

  for (const dimension of document.dimensions) {
    if (Number.isFinite(dimension.value)) {
      scope.set(dimension.name, dimension.value);
    }
  }

  const varByName = new Map(document.variables.map((v) => [v.name, v]));
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const evalVar = (name: string): void => {
    const variable = varByName.get(name);
    if (!variable || visited.has(name)) return;
    if (visiting.has(name)) {
      errors.push({
        field: { kind: 'variable', id: variable.id },
        error: { code: FormulaErrorCode.Cycle, message: `순환 참조가 발생했습니다: ${name}`, name },
      });
      return;
    }
    visiting.add(name);
    const deps = collectReferencedNames(variable.expression);
    for (const dep of deps) {
      if (visiting.has(dep)) {
        errors.push({
          field: { kind: 'variable', id: variable.id },
          error: { code: FormulaErrorCode.Cycle, message: `순환 참조가 발생했습니다: ${dep}`, name: dep },
        });
        visiting.delete(name);
        visited.add(name);
        return;
      }
      if (varByName.has(dep) && !visited.has(dep)) {
        evalVar(dep);
      }
    }
    visiting.delete(name);
    visited.add(name);

    const result = evaluateFormulaWorkaround(variable.expression, scope);
    if (result.ok) {
      scope.set(variable.name, result.value);
    } else {
      errors.push({ field: { kind: 'variable', id: variable.id }, error: result.error });
    }
  };

  for (const variable of document.variables) {
    evalVar(variable.name);
  }

  const points = new Map<string, ResolvedPoint>();
  for (const point of document.points) {
    points.set(point.id, {
      id: point.id,
      x: resolveAxis(point.x, scope, errors, point.id, 'x'),
      y: resolveAxis(point.y, scope, errors, point.id, 'y'),
    });
  }

  return { scope, points, errors };
}
