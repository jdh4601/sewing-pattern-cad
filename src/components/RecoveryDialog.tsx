import type { PatternDocument } from '../model/document';
import type { RecoverySnapshot } from '../ui/coreAdapter';

interface RecoveryDialogProps {
  snapshot: RecoverySnapshot;
  onRestore: (document: PatternDocument) => void;
  onDiscard: () => void;
  onClose: () => void;
}

export function RecoveryDialog({
  snapshot,
  onRestore,
  onDiscard,
  onClose,
}: RecoveryDialogProps) {
  const formattedTime = (() => {
    const date = new Date(snapshot.savedAt);
    return Number.isNaN(date.getTime()) ? snapshot.savedAt : date.toLocaleString('ko-KR');
  })();

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="자동 복구본 발견">
        <h2>브라우저 자동 복구본이 있습니다</h2>
        <p>
          마지막 정상 편집본 <strong>{snapshot.document.meta.title}</strong> ({formattedTime})을
          복구할 수 있습니다.
        </p>
        <p className="muted">
          안내: 브라우저 자동 복구본은 사용자가 Mac에 직접 저장한 파일과 별개입니다. 작업이
          끝나면 반드시 파일로 저장해 보관하세요.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-primary"
            aria-label="복구본 열기"
            onClick={() => onRestore(snapshot.document)}
          >
            복구본 열기
          </button>
          <button
            type="button"
            className="btn"
            aria-label="복구본 삭제"
            onClick={onDiscard}
          >
            복구본 삭제
          </button>
          <button type="button" className="btn" aria-label="복구 대화상자 닫기" onClick={onClose}>
            나중에
          </button>
        </div>
      </div>
    </div>
  );
}
