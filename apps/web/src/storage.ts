import type { LearningState } from "@study-app/core";

const STORAGE_KEY = "study-app/session@1";

export interface StoredSession {
  packJson: string;
  state: LearningState;
}

function isLearningState(value: unknown): value is LearningState {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { schema?: unknown; reviews?: unknown };
  return candidate.schema === "study-app/state@1" && Array.isArray(candidate.reviews);
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { packJson?: unknown; state?: unknown };
    if (typeof parsed.packJson !== "string" || !isLearningState(parsed.state)) {
      return null;
    }
    return { packJson: parsed.packJson, state: parsed.state };
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // 存储不可用时保持内存中的会话可用。
  }
}
