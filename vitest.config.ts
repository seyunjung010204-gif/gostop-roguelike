import { defineConfig } from 'vitest/config';
// 기본 테스트는 tests/만. 균형 시뮬레이션은 npm run balance
export default defineConfig({ test: { include: [process.env.BALANCE ? 'tools/balance.test.ts' : 'tests/**/*.test.ts'] } });
