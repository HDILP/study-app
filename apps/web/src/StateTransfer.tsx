import { useState, type ChangeEvent } from "react";

type ActionResult = { ok: true } | { ok: false; error: string };

interface StateTransferProps {
  canExport: boolean;
  onExport: () => ActionResult;
  onImport: (jsonText: string) => ActionResult;
}

export function StateTransfer({ canExport, onExport, onImport }: StateTransferProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleExport() {
    const result = onExport();
    if (result.ok) {
      setError(null);
      setMessage("已导出 learning-state.json");
    } else {
      setMessage(null);
      setError(result.error);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage(null);
    try {
      const content = await file.text();
      const result = onImport(content);
      if (result.ok) {
        setError(null);
        setMessage("已导入学习状态");
      } else {
        setError(result.error);
      }
    } catch {
      setMessage(null);
      setError("读取学习状态文件失败");
    }
  }

  return (
    <div className="state-transfer">
      <div className="state-transfer-actions">
        <button
          type="button"
          className="button secondary small"
          disabled={!canExport}
          title={canExport ? undefined : "请先导入内容包"}
          onClick={handleExport}
        >
          导出学习状态
        </button>
        <label htmlFor="state-file" className="button ghost small as-label">
          导入学习状态
        </label>
        <input
          id="state-file"
          className="visually-hidden"
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
        />
      </div>
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="status-banner" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
