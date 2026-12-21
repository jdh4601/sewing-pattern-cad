import type { PatternDocument, Result } from '../../model/document';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION } from '../../model/document';

export interface FileError {
  code: 'invalid-json' | 'invalid-format' | 'unsupported-version' | 'invalid-schema' | 'storage-failed';
  message: string;
}

export interface RecoverySnapshot {
  document: PatternDocument;
  savedAt: string;
}

export interface RecoveryStorage {
  save: (snapshot: RecoverySnapshot) => Promise<Result<void, FileError>>;
  load: () => Promise<Result<RecoverySnapshot | null, FileError>>;
  clear: () => Promise<Result<void, FileError>>;
}

export function serializeDocumentWorkaround(document: PatternDocument): string {
  const ordered: PatternDocument = {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    displayUnit: document.displayUnit,
    meta: {
      title: document.meta.title,
      practiceOnly: document.meta.practiceOnly,
      seamAllowanceIncluded: document.meta.seamAllowanceIncluded,
    },
    dimensions: document.dimensions,
    variables: document.variables,
    points: document.points,
    segments: document.segments,
    pieces: document.pieces,
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseDocumentWorkaround(raw: string): Result<PatternDocument, FileError> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error: {
        code: 'invalid-json',
        message: '손상된 파일입니다: JSON 형식을 읽을 수 없습니다. 기존 작업은 유지됩니다.',
      },
    };
  }

  if (!isObject(parsed)) {
    return {
      ok: false,
      error: { code: 'invalid-format', message: '유효한 패턴 문서 형식이 아닙니다.' },
    };
  }

  if (parsed.format !== DOCUMENT_FORMAT) {
    return {
      ok: false,
      error: {
        code: 'invalid-format',
        message: 'pattern-cad 편집 원본(.pattern.json) 파일이 아닙니다.',
      },
    };
  }

  if (parsed.version !== DOCUMENT_VERSION) {
    return {
      ok: false,
      error: {
        code: 'unsupported-version',
        message: `지원하지 않는 파일 버전(${String(parsed.version)})입니다. 기존 작업은 보존되었습니다.`,
      },
    };
  }

  const arraysValid =
    Array.isArray(parsed.dimensions) &&
    Array.isArray(parsed.variables) &&
    Array.isArray(parsed.points) &&
    Array.isArray(parsed.segments) &&
    Array.isArray(parsed.pieces);
  const metaValid = isObject(parsed.meta) && typeof parsed.meta.title === 'string';
  const unitValid = parsed.displayUnit === 'mm' || parsed.displayUnit === 'cm';

  if (!arraysValid || !metaValid || !unitValid) {
    return {
      ok: false,
      error: {
        code: 'invalid-schema',
        message: '파일 구조가 올바르지 않습니다. 기존 작업은 유지됩니다.',
      },
    };
  }

  return { ok: true, value: parsed as unknown as PatternDocument };
}

const RECOVERY_STORAGE_KEY = 'pattern-cad:auto-recovery:v1';

export function createBrowserRecoveryStorage(): RecoveryStorage {
  return {
    async save(snapshot) {
      try {
        if (typeof window === 'undefined' || !window.localStorage) {
          return { ok: true, value: undefined };
        }
        const payload = JSON.stringify({
          savedAt: snapshot.savedAt,
          raw: serializeDocumentWorkaround(snapshot.document),
        });
        window.localStorage.setItem(RECOVERY_STORAGE_KEY, payload);
        return { ok: true, value: undefined };
      } catch {
        return {
          ok: false,
          error: {
            code: 'storage-failed',
            message: '브라우저 자동 복구 저장에 실패했습니다(저장 공간 부족 또는 개인정보 보호 모드). 파일 저장을 이용해 주세요.',
          },
        };
      }
    },
    async load() {
      try {
        if (typeof window === 'undefined' || !window.localStorage) {
          return { ok: true, value: null };
        }
        const stored = window.localStorage.getItem(RECOVERY_STORAGE_KEY);
        if (!stored) return { ok: true, value: null };
        const parsed = JSON.parse(stored) as unknown;
        if (!isObject(parsed) || typeof parsed.raw !== 'string' || typeof parsed.savedAt !== 'string') {
          return {
            ok: false,
            error: { code: 'invalid-schema', message: '자동 복구본이 손상되었습니다.' },
          };
        }
        const docResult = parseDocumentWorkaround(parsed.raw);
        if (!docResult.ok) return docResult;
        return { ok: true, value: { document: docResult.value, savedAt: parsed.savedAt } };
      } catch {
        return {
          ok: false,
          error: { code: 'storage-failed', message: '자동 복구본을 읽을 수 없습니다.' },
        };
      }
    },
    async clear() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(RECOVERY_STORAGE_KEY);
        }
        return { ok: true, value: undefined };
      } catch {
        return {
          ok: false,
          error: { code: 'storage-failed', message: '자동 복구본을 삭제할 수 없습니다.' },
        };
      }
    },
  };
}
