// 내부 검증 유닛 테스트와 루트 E2E 테스트를 프로젝트로 분리해 실행합니다.
//
// 참고: https://vitest.dev/guide/projects
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["scripts/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "e2e",
          include: ["e2e/**/*.e2e.ts"],
        },
      },
    ],
  },
});
