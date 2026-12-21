# QA 결함 기록

| 작업 | 빌드 · 환경 | 재현 단계 | 예상 결과 | 실제 결과 | 코드 위치 · 상태 |
|---|---|---|---|---|---|
| 06, 15 · DXF 통합 테스트 | `main` `65f3842` · macOS · Vitest/jsdom | `npm run test -- src/components/Download.test.tsx`. 기본 100 mm 기준선 옵션을 켠 채 사각형 DXF를 내려받는다. | UI 테스트가 기준선 두 개의 길이와 별도 레이어를 검증하며 통과한다. | 기존 테스트는 임시 내보내기의 레이어 이름 `CHECK_100MM`을 요구한다. 통합 내보내기는 `CHECK` 레이어에 가로·세로 100 mm 선을 생성한다. 독립 DXF 인수 테스트는 통과했다. | `src/components/Download.test.tsx:30`, `src/core/dxf.ts:36` · UI 테스트 기대값 수정 필요 |

스텁 때문에 실행하지 못한 검사는 해당 태스크의 상태와
[계약 요청](../contract-requests/qa.md)에 기록한다.
