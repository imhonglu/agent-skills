# Codex CLI 평가 기록 집계

[집계 스크립트](../scripts/summarize-evaluation.ts)는 저장된 Codex CLI 기록을 읽어 실행별 집계 JSON을 표준 출력으로 냅니다.

## 입력 파일

- `evaluation.json`에 실행별 고유 `id`, 비교 버전(`variant`), 과제(`case`), 실행 디렉터리(`path`)를 기록합니다. 상대 경로의 기준은 이 파일이 있는 디렉터리입니다.
- 각 실행 디렉터리의 `events.jsonl`에는 Codex CLI의 JSON 이벤트를 한 줄에 하나씩 보존합니다.
- 같은 디렉터리의 `result.json`에는 경과 시간(초), 종료 코드(정수 또는 `null`), 시간 초과 여부를 기록합니다. 정상 종료 예시는 `{"elapsed_seconds": 12.5, "exit_code": 0, "timeout": false}`입니다.

아래 `evaluation.json`의 단가는 100만 토큰당 USD 예시 값입니다. 비용을 비교하려면 양쪽에 적용할 단가를 명시합니다.

```json
{
  "rates_per_million": { "input": 10, "cached_input": 1, "output": 50 },
  "runs": [
    { "id": "before-case-1", "variant": "before", "case": "case-1", "path": "runs/before-case-1" },
    { "id": "after-case-1", "variant": "after", "case": "case-1", "path": "runs/after-case-1" }
  ]
}
```

## 실행과 해석

스킬 디렉터리에서 Node.js 26+의 내장 타입 제거로 실행합니다. ESM 또는 `type` 미지정 환경에서 사용할 수 있으며, `"type": "commonjs"`를 명시한 환경은 지원 범위에서 제외합니다.

```sh
node scripts/summarize-evaluation.ts /absolute/path/evaluation.json
```

- `measurement_complete`가 `true`이면 `total_tokens`를 사용합니다. `false`이면 `observed_usage`를 부분 관측값으로 표시하고 `exit_code`와 `timeout`을 함께 보고합니다.
- `api_equivalent_usd`는 입력에서 캐시 입력을 뺀 뒤 각각의 단가를 적용한 환산액으로, 출력 비용도 포함합니다. 측정이 불완전하거나 단가가 없거나 별도 캐시 쓰기 토큰이 있으면 `null`입니다.
- 입력 형식 오류는 표준 오류 메시지와 종료 코드 1로 확인합니다. 트리거 선택과 작업 품질은 산출물과 실행 기록으로 별도 채점합니다.
