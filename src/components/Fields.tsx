import { useRef, useState } from 'react';

import type {
  Dimension,
  DisplayUnit,
  EvaluatedDocument,
  FormulaError,
  Id,
  PatternDocument,
  Variable,
} from '../model/document';
import { formatFormulaError, isImeComposing } from '../ui/formulaErrors';

interface FieldsProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  focusedVariableId?: Id | null;
  onUpdateDimension: (id: Id, patch: Partial<Pick<Dimension, 'name' | 'value'>>) => void;
  onAddDimension: (name: string, value: number) => void;
  onRemoveDimension: (id: Id) => void;
  onUpdateVariable: (id: Id, patch: Partial<Pick<Variable, 'name' | 'expression'>>) => void;
  onAddVariable: (name: string, expression: string) => void;
  onRemoveVariable: (id: Id) => void;
}

function toDisplayValue(mm: number, unit: DisplayUnit): string {
  const num = unit === 'cm' ? mm / 10 : mm;
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

function fromDisplayValue(raw: string, unit: DisplayUnit): number | null {
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed)) return null;
  return unit === 'cm' ? parsed * 10 : parsed;
}

function DimensionRow({
  dimension,
  unit,
  onUpdate,
  onRemove,
}: {
  dimension: Dimension;
  unit: DisplayUnit;
  onUpdate: (id: Id, patch: Partial<Pick<Dimension, 'name' | 'value'>>) => void;
  onRemove: (id: Id) => void;
}) {
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [valueDraft, setValueDraft] = useState<string | null>(null);
  const [valueError, setValueError] = useState<string | null>(null);
  const composingRef = useRef(false);

  const commitName = () => {
    if (nameDraft === null) return;
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== dimension.name) {
      onUpdate(dimension.id, { name: trimmed });
    }
    setNameDraft(null);
  };

  const commitValue = () => {
    if (valueDraft === null) return;
    const mm = fromDisplayValue(valueDraft, unit);
    if (mm === null) {
      setValueError('유효한 숫자를 입력하세요.');
      return;
    }
    setValueError(null);
    if (Math.abs(mm - dimension.value) > 1e-9) {
      onUpdate(dimension.id, { value: mm });
    }
    setValueDraft(null);
  };

  return (
    <li className="field-item field-item-card">
      <div className="field-row field-row-name">
        <input
          type="text"
          className="field-input field-name-full"
          aria-label={`치수 ${dimension.name} 이름`}
          value={nameDraft ?? dimension.name}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
              commitName();
            } else if (e.key === 'Escape') {
              setNameDraft(null);
            }
          }}
        />
        <button
          type="button"
          className="btn-icon"
          aria-label={`치수 ${dimension.name} 삭제`}
          onClick={() => onRemove(dimension.id)}
        >
          ×
        </button>
      </div>
      <div className="field-row field-row-value">
        <span className="field-sublabel">값</span>
        <input
          type="text"
          inputMode="decimal"
          className="field-input field-number-wide"
          aria-label={`치수 ${dimension.name} 값`}
          value={valueDraft ?? toDisplayValue(dimension.value, unit)}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onChange={(e) => {
            setValueDraft(e.target.value);
            setValueError(null);
          }}
          onBlur={commitValue}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
              commitValue();
            } else if (e.key === 'Escape') {
              setValueDraft(null);
              setValueError(null);
            }
          }}
        />
        <span className="field-unit">{unit}</span>
      </div>
      {valueError && (
        <p className="field-error" role="alert">
          {valueError}
        </p>
      )}
    </li>
  );
}

function VariableRow({
  variable,
  unit,
  resolvedValue,
  error,
  highlighted,
  onUpdate,
  onRemove,
}: {
  variable: Variable;
  unit: DisplayUnit;
  resolvedValue: number | undefined;
  error: FormulaError | undefined;
  highlighted: boolean;
  onUpdate: (id: Id, patch: Partial<Pick<Variable, 'name' | 'expression'>>) => void;
  onRemove: (id: Id) => void;
}) {
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [exprDraft, setExprDraft] = useState<string | null>(null);
  const composingRef = useRef(false);

  const commitName = () => {
    if (nameDraft === null) return;
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== variable.name) {
      onUpdate(variable.id, { name: trimmed });
    }
    setNameDraft(null);
  };

  const commitExpr = () => {
    if (exprDraft === null) return;
    if (exprDraft !== variable.expression) {
      onUpdate(variable.id, { expression: exprDraft });
    }
    setExprDraft(null);
  };

  return (
    <li className={`field-item field-item-card${error ? ' has-error' : ''}${highlighted ? ' is-highlighted' : ''}`}>
      <div className="field-row field-row-name">
        <input
          type="text"
          className="field-input field-name-full"
          aria-label={`변수 ${variable.name} 이름`}
          value={nameDraft ?? variable.name}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
              commitName();
            } else if (e.key === 'Escape') {
              setNameDraft(null);
            }
          }}
        />
        <button
          type="button"
          className="btn-icon"
          aria-label={`변수 ${variable.name} 삭제`}
          onClick={() => onRemove(variable.id)}
        >
          ×
        </button>
      </div>
      <div className="field-row field-row-value">
        <span className="field-sublabel">결과</span>
        <span className="field-result" aria-label={`변수 ${variable.name} 계산 결과`}>
          {resolvedValue !== undefined ? `${toDisplayValue(resolvedValue, unit)} ${unit}` : '오류'}
        </span>
      </div>
      <input
        type="text"
        className="field-input field-expr"
        aria-label={`변수 ${variable.name} 수식`}
        value={exprDraft ?? variable.expression}
        placeholder="예: (엉덩이둘레 + 전체여유량) / 4"
        onCompositionStart={() => { composingRef.current = true; }}
        onCompositionEnd={() => { composingRef.current = false; }}
        onChange={(e) => setExprDraft(e.target.value)}
        onBlur={commitExpr}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
            commitExpr();
          } else if (e.key === 'Escape') {
            setExprDraft(null);
          }
        }}
      />
      {error && (
        <p className="field-error" role="alert">
          {formatFormulaError(error)}
        </p>
      )}
    </li>
  );
}

export function Fields({
  document,
  evaluated,
  focusedVariableId = null,
  onUpdateDimension,
  onAddDimension,
  onRemoveDimension,
  onUpdateVariable,
  onAddVariable,
  onRemoveVariable,
}: FieldsProps) {
  const [newDimName, setNewDimName] = useState('');
  const [newDimValue, setNewDimValue] = useState('');
  const [newVarName, setNewVarName] = useState('');
  const [newVarExpr, setNewVarExpr] = useState('');
  const composingRef = useRef(false);

  const errorByVarId = new Map<Id, FormulaError>();
  for (const item of evaluated.errors) {
    if (item.field.kind === 'variable' && !('at' in item.error)) {
      errorByVarId.set(item.field.id, item.error as FormulaError);
    }
  }

  const handleAddDimension = () => {
    const name = newDimName.trim();
    const mm = fromDisplayValue(newDimValue, document.displayUnit);
    if (!name || mm === null) return;
    onAddDimension(name, mm);
    setNewDimName('');
    setNewDimValue('');
  };

  const handleAddVariable = () => {
    const name = newVarName.trim();
    const expr = newVarExpr.trim();
    if (!name || !expr) return;
    onAddVariable(name, expr);
    setNewVarName('');
    setNewVarExpr('');
  };

  return (
    <div className="fields-container">
      <section className="panel-section" aria-label="치수표">
        <h2>치수표 ({document.displayUnit})</h2>
        {document.dimensions.length === 0 ? (
          <p className="muted">등록된 치수가 없습니다.</p>
        ) : (
          <ul className="field-list">
            {document.dimensions.map((dimension) => (
              <DimensionRow
                key={dimension.id}
                dimension={dimension}
                unit={document.displayUnit}
                onUpdate={onUpdateDimension}
                onRemove={onRemoveDimension}
              />
            ))}
          </ul>
        )}
        <div className="field-add-stack">
          <input
            type="text"
            className="field-input field-name-full"
            placeholder="새 치수명 (예: 허리둘레)"
            aria-label="새 치수 이름"
            value={newDimName}
            onCompositionStart={() => { composingRef.current = true; }}
            onCompositionEnd={() => { composingRef.current = false; }}
            onChange={(e) => setNewDimName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
                handleAddDimension();
              }
            }}
          />
          <div className="field-add-row">
            <input
              type="text"
              inputMode="decimal"
              className="field-input field-number-wide"
              placeholder={`값 (${document.displayUnit})`}
              aria-label="새 치수 값"
              value={newDimValue}
              onCompositionStart={() => { composingRef.current = true; }}
              onCompositionEnd={() => { composingRef.current = false; }}
              onChange={(e) => setNewDimValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
                  handleAddDimension();
                }
              }}
            />
            <button type="button" className="btn" aria-label="치수 추가" onClick={handleAddDimension}>
              추가
            </button>
          </div>
        </div>
      </section>

      <section className="panel-section" aria-label="수식 변수표">
        <h2>수식 변수</h2>
        {document.variables.length === 0 ? (
          <p className="muted">등록된 수식 변수가 없습니다.</p>
        ) : (
          <ul className="field-list">
            {document.variables.map((variable) => (
              <VariableRow
                key={variable.id}
                variable={variable}
                unit={document.displayUnit}
                resolvedValue={evaluated.scope.get(variable.name)}
                error={errorByVarId.get(variable.id)}
                highlighted={focusedVariableId === variable.id}
                onUpdate={onUpdateVariable}
                onRemove={onRemoveVariable}
              />
            ))}
          </ul>
        )}
        <div className="field-add-stack">
          <div className="field-add-row">
            <input
              type="text"
              className="field-input field-name"
              placeholder="변수명"
              aria-label="새 변수 이름"
              value={newVarName}
              onCompositionStart={() => { composingRef.current = true; }}
              onCompositionEnd={() => { composingRef.current = false; }}
              onChange={(e) => setNewVarName(e.target.value)}
            />
            <button type="button" className="btn" aria-label="변수 추가" onClick={handleAddVariable}>
              추가
            </button>
          </div>
          <input
            type="text"
            className="field-input field-expr"
            placeholder="수식 예: (엉덩이둘레 + 전체여유량) / 4"
            aria-label="새 변수 수식"
            value={newVarExpr}
            onCompositionStart={() => { composingRef.current = true; }}
            onCompositionEnd={() => { composingRef.current = false; }}
            onChange={(e) => setNewVarExpr(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
                handleAddVariable();
              }
            }}
          />
        </div>
      </section>
    </div>
  );
}
