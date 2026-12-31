import { useState, type ChangeEvent } from "react";

type ActionResult = { ok: true } | { ok: false; error: string };

export type StateImportResult =
  | { ok: true; warning?: string }
  | { ok: false; error: string }
  | { ok: false; needsConfirmation: true; warning: string };

interface StateTransferProps {
  canExport: boolean;
  onExport: () => ActionResult;
  onImport: (jsonText: string, options?: { confirmSkew?: boolean }) => StateImportResult;
}

export function StateTransfer({ canExport, onExport, onImport }: StateTransferProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{ content: string; warning: string } | null>(
    null,
  );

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

  function applyImport(content: string, confirmSkew = false) {
    const result = onImport(content, { confirmSkew });
    if (result.ok) {
      setPendingConfirm(null);
      setError(null);
      setMessage(
        result.warning
          ? `已导入并合并学习状态。${result.warning}`
          : "已导入学习状态并与当前记录合并",
      );
      return;
    }
    if ("needsConfirmation" in result) {
      setMessage(null);
      setError(null);
      setPendingConfirm({ content, warning: result.warning });
      return;
    }
    setPendingConfirm(null);
    setMessage(null);
    setError(result.error);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage(null);
    setPendingConfirm(null);
    try {
      const content = await file.text();
      applyImport(content);
    } catch {
      setMessage(null);
      setError("读取学习状态文件失败");
    }
  }

  return (
    <section className="state-transfer scene-plate" aria-labelledby="state-transfer-title">
      <h2 id="state-transfer-title" className="section-title">学习状态</h2>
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
      {pendingConfirm && (
        <div className="warning-banner" role="alert">
          <p>{pendingConfirm.warning}</p>
          <p className="warning-hint">
            请先校正设备时钟后重新导出；如确认要继续，请点击下方按钮导入。
          </p>
          <div className="state-transfer-actions">
            <button
              type="button"
              className="button primary small"
              onClick={() => applyImport(pendingConfirm.content, true)}
            >
              确认并继续导入
            </button>
            <button
              type="button"
              className="button ghost small"
              onClick={() => {
                setPendingConfirm(null);
                setError(null);
                setMessage(null);
              }}
            >
              取消
            </button>
          </div>
        </div>
      )}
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
    </section>
  );
}
