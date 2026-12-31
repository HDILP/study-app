import { useState, type ChangeEvent } from "react";

export type ImportResult = { ok: true } | { ok: false; error: string };

interface ImportPanelProps {
  onImport: (jsonText: string) => ImportResult;
  onCancel?: () => void;
}

export function ImportPanel({ onImport, onCancel }: ImportPanelProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(jsonText: string) {
    const result = onImport(jsonText);
    if (!result.ok) {
      setError(result.error);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const content = await file.text();
      setText(content);
      submit(content);
    } catch {
      setError("读取内容包文件失败");
    }
  }

  return (
    <section className="import-page" aria-labelledby="import-title">
      <header className="page-heading">
        <h2 id="import-title" className="page-title">
          内容包
        </h2>
      </header>

      <div className="import-card scene-plate">
        <div className="file-picker">
          <label htmlFor="pack-file" className="button secondary as-label">
            选择 JSON 文件
          </label>
          <input
            id="pack-file"
            className="visually-hidden"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
          />
        </div>

        <div className="divider"><span>或粘贴 JSON</span></div>

        <label className="field-label" htmlFor="pack-json">运行时 JSON</label>
        <textarea
          id="pack-json"
          className="json-input"
          rows={10}
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          placeholder={'{\n  "schema": "study-app/pack@1",\n  "id": "minimal",\n  "name": "最小内容包",\n  "version": "1.0.0",\n  "license": "CC0-1.0",\n  "books": { "bx1": { "subject": "chinese", "name": "统编版必修上册" } },\n  "units": { "bx1/u1": { "name": "第一单元" } },\n  "works": [ ... ]\n}'}
        />

        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="button" className="button primary" disabled={text.trim() === ""} onClick={() => submit(text)}>
            导入内容包
          </button>
          {onCancel && (
            <button type="button" className="button ghost" onClick={onCancel}>
              取消
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
