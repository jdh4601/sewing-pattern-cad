import type {
  Coordinate, EvaluatedDocument, FormulaError, PatternDocument, ResolvedAxis, ResolvedPoint, Result,
} from '../model/document';
import { calculate, collectNames, finite, parseFormula, type FormulaNode } from './formula';

function variables(document: PatternDocument) {
  const scope = new Map(document.dimensions.map(d => [d.name, d.value]));
  const failures = new Map<string, FormulaError>();
  const pending = new Map<string, { node: FormulaNode; dependencies: string[] }>();
  for (const { name, expression } of document.variables) {
    const parsed = parseFormula(expression);
    if (!parsed.ok) failures.set(name, parsed.error);
    else pending.set(name, { node: parsed.value, dependencies: collectNames(parsed.value).reverse() });
  }

  // Finish dependencies first. Only ancestors of the current variable are active.
  const active = new Set<string>();
  for (const root of pending.keys()) {
    const stack = [root];
    while (stack.length) {
      const name = stack.at(-1)!;
      active.add(name);
      const current = pending.get(name)!;
      const next = current.dependencies.pop();
      if (next !== undefined) {
        if (active.has(next)) failures.set(next, {
          code: 'cycle', name: next, message: '순환 참조가 있습니다. ' + next,
        });
        else if (pending.has(next)) stack.push(next);
        continue;
      }
      const result = calculate(current.node, scope, failures);
      if (!result.ok) failures.set(name, result.error);
      else scope.set(name, result.value);
      pending.delete(name);
      active.delete(name);
      stack.pop();
    }
  }
  return { scope, failures };
}

export function evaluateDocument(document: PatternDocument): EvaluatedDocument {
  const { scope, failures } = variables(document);
  const points = new Map<string, ResolvedPoint>();
  const errors: EvaluatedDocument['errors'] = [];
  for (const { id, name } of document.variables) {
    const error = failures.get(name);
    if (error) errors.push({ field: { kind: 'variable', id }, error });
  }

  function resolve(axis: Coordinate): Result<ResolvedAxis> {
    let base: number;
    let offset = 0;
    if (axis.kind === 'free') base = axis.value;
    else {
      const parsed = parseFormula(axis.expression);
      if (!parsed.ok) return parsed;
      const result = calculate(parsed.value, scope, failures);
      if (!result.ok) return result;
      base = result.value;
      offset = axis.offset;
    }
    const sum = finite(base + offset);
    return sum.ok ? { ok: true, value: { base, offset, value: sum.value } } : sum;
  }

  for (const point of document.points) {
    const { id } = point;
    const x = resolve(point.x);
    const y = resolve(point.y);
    if (!x.ok) errors.push({ field: { kind: 'point', id, axis: 'x' }, error: x.error });
    if (!y.ok) errors.push({ field: { kind: 'point', id, axis: 'y' }, error: y.error });
    if (x.ok && y.ok) points.set(id, { id, x: x.value, y: y.value });
  }
  return { scope, points, errors };
}
