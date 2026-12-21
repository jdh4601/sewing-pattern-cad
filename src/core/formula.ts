import type { FormulaError, Result } from '../model/document';

/**
 * Grammar (task 02): numbers with decimals, identifiers, parentheses,
 * unary minus, + - * /. Comparison operators from the C++ original are excluded.
 */
export type FormulaNode =
  | { type: 'number'; value: number }
  | { type: 'name'; name: string; position: number }
  | { type: 'negate'; operand: FormulaNode }
  | { type: 'binary'; operator: '+' | '-' | '*' | '/'; left: FormulaNode; right: FormulaNode };

const identifier = /[a-zA-Z_\p{Script=Hangul}][a-zA-Z_0-9\p{Script=Hangul}]*/uy;
const decimal = /(?:\d+(?:\.\d*)?|\.\d+)/y;

export function isIdentifier(source: string): boolean {
  identifier.lastIndex = 0;
  return identifier.exec(source)?.[0] === source;
}

export function finite(value: number): Result<number> {
  return Number.isFinite(value) ? { ok: true, value }
    : { ok: false, error: { code: 'non-finite', message: '계산 가능한 숫자 범위를 벗어났습니다.' } };
}

class Parser {
  private index = 0;
  private source: string;

  constructor(source: string) {
    this.source = source;
  }

  private peek() {
    while (/\s/.test(this.source[this.index] ?? '')) this.index++;
    return this.source[this.index];
  }

  private syntax(message = '수식을 확인하세요.'): Result<FormulaNode> {
    return { ok: false, error: { code: 'syntax', position: this.index, message } };
  }

  parse(): Result<FormulaNode> {
    const result = this.expression(0, 0);
    return result.ok && this.peek() !== undefined ? this.syntax() : result;
  }

  private expression(minimum: number, depth: number): Result<FormulaNode> {
    const start = this.atom(depth);
    if (!start.ok) return start;
    let left = start.value;
    for (;;) {
      const operator = this.peek();
      if (operator !== '+' && operator !== '-' && operator !== '*' && operator !== '/') break;
      const priority = operator === '+' || operator === '-' ? 1 : 2;
      if (priority < minimum) break;
      this.index++;
      const right = this.expression(priority + 1, depth);
      if (!right.ok) return right;
      left = { type: 'binary', operator, left, right: right.value };
    }
    return { ok: true, value: left };
  }

  private atom(depth: number): Result<FormulaNode> {
    const token = this.peek();
    if (depth > 256) return this.syntax('수식의 중첩이 너무 깊습니다.');
    if (token === '-') {
      this.index++;
      const operand = this.atom(depth + 1);
      return operand.ok ? { ok: true, value: { type: 'negate', operand: operand.value } } : operand;
    }
    if (token === '(') {
      this.index++;
      const result = this.expression(0, depth + 1);
      if (!result.ok) return result;
      if (this.peek() !== ')') return this.syntax('닫는 괄호가 필요합니다.');
      this.index++;
      return result;
    }
    const position = this.index;
    identifier.lastIndex = decimal.lastIndex = position;
    const name = identifier.exec(this.source)?.[0];
    if (name) {
      this.index += name.length;
      return { ok: true, value: { type: 'name', name, position } };
    }
    const literal = decimal.exec(this.source)?.[0];
    if (!literal) return this.syntax();
    this.index += literal.length;
    const number = finite(Number(literal));
    return number.ok ? { ok: true, value: { type: 'number', value: number.value } } : number;
  }
}

export function parseFormula(source: string): Result<FormulaNode> {
  return new Parser(source).parse();
}

// Iterative postorder keeps long flat sums off the JS call stack.
function postorder(root: FormulaNode): FormulaNode[] {
  const stack = [root];
  const result: FormulaNode[] = [];
  while (stack.length) {
    const node = stack.pop()!;
    result.push(node);
    if (node.type === 'binary') stack.push(node.left, node.right);
    if (node.type === 'negate') stack.push(node.operand);
  }
  return result.reverse();
}

export function collectNames(node: FormulaNode): string[] {
  const names = new Set<string>();
  for (const part of postorder(node)) if (part.type === 'name') names.add(part.name);
  return [...names];
}

export function calculate(
  root: FormulaNode, scope: ReadonlyMap<string, number>, errors?: ReadonlyMap<string, FormulaError>,
): Result<number> {
  const values: number[] = [];
  for (const node of postorder(root)) {
    if (node.type === 'number') values.push(node.value);
    if (node.type === 'negate') values.push(-values.pop()!);
    if (node.type === 'name') {
      const { name, position } = node;
      const value = scope.get(name);
      if (value === undefined) return { ok: false, error: errors?.get(name) ??
        { code: 'unknown-name', name, position, message: '알 수 없는 이름입니다. ' + name } };
      values.push(value);
    }
    if (node.type === 'binary') {
      const b = values.pop()!;
      const a = values.pop()!;
      if (node.operator === '/' && b === 0) {
        return { ok: false, error: { code: 'division-by-zero', message: '0으로 나눌 수 없습니다.' } };
      }
      switch (node.operator) {
        case '+': values.push(a + b); break;
        case '-': values.push(a - b); break;
        case '*': values.push(a * b); break;
        case '/': values.push(a / b); break;
      }
    }
    if (!Number.isFinite(values.at(-1))) return finite(NaN);
  }
  return finite(values[0]!);
}

export function evaluateFormula(
  source: string, scope: ReadonlyMap<string, number>,
): Result<number, FormulaError> {
  const parsed = parseFormula(source);
  return parsed.ok ? calculate(parsed.value, scope) : parsed;
}
