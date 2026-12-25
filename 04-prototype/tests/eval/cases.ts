import { build, type EvalCase, type SetName } from './build.ts';
import { DEV } from './cases-dev.ts';
import { TEST } from './cases-test.ts';
import { FRESH } from './cases-fresh.ts';
export const CASES: Record<SetName, EvalCase[]> = { dev: DEV.map((s, i) => build('dev', s, i)), test: TEST.map((s, i) => build('test', s, i)), fresh: FRESH.map((s, i) => build('fresh', s, i)) };
