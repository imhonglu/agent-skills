---
name: zod
description: Zod 4 스키마와 입출력 계약을 설계합니다. 외부 입력 정규화, 경계별 스키마 파생, 교차 필드 검증과 오류 처리에 사용합니다. 일반 타입 문법, HTTP 라우팅, UI 상태나 다른 검증 라이브러리만 다루는 요청은 제외합니다.
metadata:
  tier: stack
  verified: "2026-12"
---

# Zod 4 스키마와 입출력 계약

- `import { z } from "zod"`를 기본으로 씁니다.
- 스키마는 `PascalCaseSchema`로 짓습니다. `Schema`를 뺀 이름으로 출력 타입을 `z.output`에서, 변환 전 입력 타입은 `Input`을 붙여 `z.input`에서 파생합니다. 같은 구조를 `interface`나 `type`으로 다시 선언하지 않습니다.
- 고유 형식 문자열은 전용 스키마로 정의합니다. 공백·대소문자 정규화와 형식·허용 도메인·리터럴 검사는 스키마에서만 수행합니다.
- 정적 스키마를 `.extend()`·`.pick()`·`.omit()`·`.partial()`·`.pipe()`로 조합합니다. 런타임 설정에 따라 제약이 달라질 때만 `create*Schema()` 팩토리를 씁니다.
- 공통 필드를 `BaseSchema`에 두고 생성·수정·공개 응답 스키마를 먼저 파생한 뒤 `.refine()`·`.superRefine()`으로 교차 필드 불변식을 검사합니다.
- 신뢰할 수 없는 외부 입력은 `safeParse`나 `await safeParseAsync`로 검증합니다. `parse`는 실패 즉시 중단할 부팅·설정에만 씁니다.
- JSON 파싱 결과와 달리 임의의 JS 객체에서는 `z.strictObject()`도 상속된 필수 속성을 수용하고 판별 유니온은 getter를 두 번 읽을 수 있습니다. 미등록 키를 거부하는 계약이면 먼저 키 목록을 검사합니다. 필요한 키마다 `Object.hasOwn`으로 자체 속성인지 확인하고 그 값만 한 번씩 읽어 평면 객체로 만든 뒤 검증합니다.
- `parse`·`safeParse` 호출만 전달하는 래퍼는 만들지 않습니다. `error.issues`의 `code`와 `path`로 분기합니다.
- **호환성·검증** — 공개 입출력 계약 변경 전 호환 범위를 확인합니다. 정상 입력·경계값·미등록 키 처리와 실패 시 `issues`를 검증하고 결과와 미검증 범위를 보고합니다.
