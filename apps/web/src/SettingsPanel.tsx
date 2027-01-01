import { useEffect, useState, type FormEvent } from "react";
import {
  validateSettingsForm,
  type ResolvedStudySettings,
} from "./settings";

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
    const result = validateSettingsForm({
      examDate,
      dailyCap,
      errorMarkingEnabled,
      plan: settings.plan,
    });
    if (!result.ok) {
      setSavedSignature(null);
      setError(result.error);
      return;
    }
    setError(null);
    onSave(result.settings);
    setSavedSignature(
      JSON.stringify([
        result.settings.examDate,
        result.settings.dailyCap,
        result.settings.errorMarkingEnabled,
      ]),
    );
  }

  return (
    <section className="settings-page" aria-labelledby="settings-title">
      <header className="page-heading">
        <h2 id="settings-title" className="page-title">
          设置
        </h2>
      </header>
      <form className="settings-form scene-plate" onSubmit={handleSubmit}>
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
    </section>
  );
}
