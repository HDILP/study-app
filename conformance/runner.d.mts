export interface ConformanceVector {
  readonly id: string;
  readonly kind: string;
  readonly description?: string;
  readonly suite: string;
  readonly file: string;
  readonly input?: unknown;
  readonly expect: unknown;
}

export interface ConformanceResult {
  readonly id: string;
  readonly kind: string;
  readonly suite: string;
  readonly description: string;
  readonly passed: boolean;
  readonly expected: unknown;
  readonly actual: unknown;
  readonly message: string | null;
}

export const CONFORMANCE_SCHEMA: string;
export const CONFORMANCE_VERSION: string;
export const REQUIRED_ADAPTER_EXPORTS: readonly string[];

export function validateAdapter(adapter: object): void;
export function loadVectors(vectorsDir?: string): ConformanceVector[];
export function runVector(adapter: object, testCase: ConformanceVector): Omit<ConformanceResult, "id" | "kind" | "suite" | "description">;
export function runVectors(adapter: object, vectors?: readonly ConformanceVector[]): ConformanceResult[];
