import { useEffect, useState, type FormEvent } from "react";
import {
  isValidExamDate,
  normalizeStudySettings,
  type ResolvedStudySettings,
} from "./settings.ts";

interface SettingsPanelProps {
  settings: ResolvedStudySettings;
  onSave: (settings: ResolvedStudySettings) => void;
}

export function SettingsPanel({ settings, onSave }: SettingsPanelProps) {
  const [examDate, setExamDate] = useState(settings.examDate ?? "");
  const [dailyCap, setDailyCap] = useState(String(settings.dailyCap));
  const [errorMarkingEnabled, setErrorMarkingEnabled] = useState(settings.errorMarkingEnabled);
  const [error, setError] = useState<string | null>(null);
  const [savedSignature, setSavedSignature] = useState<string | null>(null);
  const settingsSignature = JSON.stringify([
    settings.examDate,
    settings.dailyCap,
    settings.errorMarkingEnabled,
  ]);

  useEffect(() => {
    setExamDate(settings.examDate ?? "");
    setDailyCap(String(settings.dailyCap));
    setErrorMarkingEnabled(settings.errorMarkingEnabled);
    setError(null);
  }, [settings]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedExamDate = examDate.trim();
    if (trimmedExamDate !== "" && !isValidExamDate(trimmedExamDate)) {
      setSavedSignature(null);
      setError("考试日期格式不正确，应为 YYYY-MM-DD");
      return;
    }
    const parsedCap = Number(dailyCap);
    if (dailyCap.trim() === "" || !Number.isInteger(parsedCap) || parsedCap < 1) {
      setSavedSignature(null);
      setError("每日上限必须是正整数");
      return;
    }
    setError(null);
    const next = normalizeStudySettings({
      examDate: trimmedExamDate === "" ? null : trimmedExamDate,
      dailyCap: parsedCap,
      errorMarkingEnabled,
    });
    onSave(next);
    setSavedSignature(
      JSON.stringify([next.examDate, next.dailyCap, next.errorMarkingEnabled]),
    );
  }

  return (
    <details className="settings-panel">
      <summary className="settings-toggle">设置</summary>
      <form className="settings-form" onSubmit={handleSubmit}>
        <div className="settings-field">
          <label htmlFor="settings-exam-date">考试日期</label>
          <div className="settings-inline">
            <input
              id="settings-exam-date"
              type="date"
              value={examDate}
              onChange={(event) => setExamDate(event.target.value)}
            />
            <button
              type="button"
              className="button ghost small"
              onClick={() => setExamDate("")}
              disabled={examDate === ""}
            >
              清空
            </button>
          </div>
        </div>
        <div className="settings-field">
          <label htmlFor="settings-daily-cap">每日上限</label>
          <input
            id="settings-daily-cap"
            type="number"
            min={1}
            step={1}
            value={dailyCap}
            onChange={(event) => setDailyCap(event.target.value)}
          />
        </div>
        <label className="settings-checkbox">
          <input
            type="checkbox"
            checked={errorMarkingEnabled}
            onChange={(event) => setErrorMarkingEnabled(event.target.checked)}
          />
          启用错字标记
        </label>
        <div className="settings-actions">
          <button type="submit" className="button primary small">
            保存设置
          </button>
          {savedSignature === settingsSignature && (
            <span className="settings-saved" role="status">
              已保存
            </span>
          )}
        </div>
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
      </form>
    </details>
  );
}
