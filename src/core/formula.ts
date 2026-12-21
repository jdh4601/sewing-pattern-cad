import type { FormulaError, Result } from '../model/document';
import { NotImplementedError } from './notImplemented';

/**
 * Grammar (task 02): numbers with decimals, identifiers, parentheses,
 * unary minus, + - * /. Comparison operators from the C++ original are excluded.
 */
export type FormulaNode =
  | { type: 'number'; value: number }
  | { type: 'name'; name: string; position: number }
  | { type: 'negate'; operand: FormulaNode }
  | { type: 'binary'; operator: '+' | '-' | '*' | '/'; left: FormulaNode; right: FormulaNode };

export function parseFormula(source: string): Result<FormulaNode> {
  void source;
  throw new NotImplementedError('parseFormula');
}

/** Names referenced by a parsed formula, in first-appearance order. */
export function collectNames(node: FormulaNode): string[] {
  void node;
  throw new NotImplementedError('collectNames');
}

export function evaluateFormula(
  source: string,
  scope: ReadonlyMap<string, number>,
): Result<number, FormulaError> {
  void source;
  void scope;
  throw new NotImplementedError('evaluateFormula');
}
