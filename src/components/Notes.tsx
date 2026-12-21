import type { Annotation, Id } from '../model/document';
import { AnnotationStatus } from '../model/document';

interface NotesProps {
  annotations: readonly Annotation[];
  onJumpToNote: (annotation: Annotation) => void;
  onRerunNote: (annotation: Annotation) => void;
  onToggleStatus: (annotationId: Id) => void;
  onRemoveNote: (annotationId: Id) => void;
}

function formatNoteTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString('ko-KR');
}

export function Notes({
  annotations,
  onJumpToNote,
  onRerunNote,
  onToggleStatus,
  onRemoveNote,
}: NotesProps) {
  const openCount = annotations.filter((n) => n.status === AnnotationStatus.Open).length;
  const resolvedCount = annotations.length - openCount;

  return (
    <section className="panel-section" aria-label="메모 목록">
      <div className="pieces-header">
        <h2>메모</h2>
        <span className="badge">
          열림 {openCount} · 해결 {resolvedCount}
        </span>
      </div>

      {annotations.length === 0 ? (
        <p className="muted">
          ‘영역 지정’ 도구로 도면에 노란 동그라미를 그린 뒤 ‘메모로 남기기’를 누르면 여기에
          저장됩니다.
        </p>
      ) : (
        <ul className="notes-list">
          {annotations.map((note) => {
            const isOpen = note.status === AnnotationStatus.Open;
            return (
              <li
                key={note.id}
                className={`note-card${isOpen ? ' is-open' : ' is-resolved'}`}
              >
                <div className="note-card-head">
                  <span className={`badge ${isOpen ? 'badge-practice' : 'badge-ok'}`}>
                    {isOpen ? '열림' : '해결'}
                  </span>
                  <span className="note-meta">
                    대상 {note.targetIds.length}개 · {formatNoteTime(note.createdAt)}
                  </span>
                </div>
                <p className="note-text">{note.text}</p>
                <div className="note-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label="메모 위치로 이동"
                    onClick={() => onJumpToNote(note)}
                  >
                    위치 이동
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label="메모 다시 실행"
                    onClick={() => onRerunNote(note)}
                  >
                    다시 실행
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={isOpen ? '메모 해결 처리' : '메모 다시 열기'}
                    onClick={() => onToggleStatus(note.id)}
                  >
                    {isOpen ? '해결' : '다시 열기'}
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label="메모 삭제"
                    onClick={() => onRemoveNote(note.id)}
                  >
                    ×
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
