import React, { useEffect, useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import {
  defaultPasswordOptions,
  appendPasswordHistory,
  generatePassword,
  loadPasswordHistory,
  normalizePasswordOptions,
  passwordOptionsKey,
  validatePasswordOptions,
  type PasswordHistoryItem,
  type PasswordOptions,
} from "../services/passwordGenerator";

function formatCreatedAt(value: string): string {
  if (!value) return "Thời gian cũ không được lưu";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium" }).format(new Date(value));
}

export function PasswordGenerator({ standalone = false }: { standalone?: boolean }) {
  const [options, setOptions] = useState(defaultPasswordOptions);
  const [lengthText, setLengthText] = useState(String(defaultPasswordOptions.length));
  const [specialCountText, setSpecialCountText] = useState(String(defaultPasswordOptions.specialCount));
  const [password, setPassword] = useState("");
  const [recent, setRecent] = useState<PasswordHistoryItem[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    let mounted = true;
    void Promise.all([loadPasswordHistory(), chrome.storage.local.get(passwordOptionsKey)])
      .then(([savedRecent, savedOptions]) => {
        if (!mounted) return;
        setRecent(savedRecent);
        const restored = normalizePasswordOptions(savedOptions[passwordOptionsKey]);
        setOptions(restored);
        setLengthText(String(restored.length));
        setSpecialCountText(String(restored.specialCount));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  function update<K extends keyof PasswordOptions>(key: K, value: PasswordOptions[K]) {
    setOptions(current => ({ ...current, [key]: value }));
    setError("");
  }

  function currentOptions(): PasswordOptions {
    return { ...options, length: Number(lengthText), specialCount: Number(specialCountText) };
  }

  async function saveOptions() {
    try {
      const next = currentOptions();
      validatePasswordOptions(next);
      await chrome.storage.local.set({ [passwordOptionsKey]: next });
      setOptions(next);
      setLengthText(String(next.length));
      setSpecialCountText(String(next.specialCount));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể lưu tùy chọn.");
    }
  }

  function create() {
    try {
      const current = currentOptions();
      const next = generatePassword(current);
      const item = { password: next, createdAt: new Date().toISOString() };
      setOptions(current);
      setPassword(next);
      setRecent(items => [item, ...items]);
      setError("");
      setCopied("");
      void appendPasswordHistory(item).catch(() => {
        setError("Đã tạo mật khẩu nhưng không lưu được lịch sử lâu dài.");
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tạo mật khẩu.");
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
    } catch {
      setError("Không thể sao chép mật khẩu vào clipboard.");
    }
  }

  return (
    <section
      className={`password-generator${expanded ? " is-expanded" : ""}${standalone ? " password-generator-standalone" : ""}`}
      aria-labelledby="password-generator-title"
    >
      <div className="password-heading">
        <div className="password-heading-copy">
          <strong id="password-generator-title">Tạo mật khẩu</strong>
        </div>
        <div className="password-heading-actions">
          <button
            type="button"
            className="password-options-toggle"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Thu gọn" : "Tùy chọn"}
          </button>
          <button type="button" className="password-generate" onClick={create}>
            <RefreshCw size={14} /> {password ? "Tạo lại" : "Tạo ngay"}
          </button>
        </div>
      </div>
      {expanded && (
        <div className="password-options">
          <div className="password-checks">
            <label>
              <input type="checkbox" checked={options.numbers} onChange={event => update("numbers", event.target.checked)} /> Số
            </label>
            <label>
              <input type="checkbox" checked={options.lowercase} onChange={event => update("lowercase", event.target.checked)} />{" "}
              Chữ thường
            </label>
            <label>
              <input type="checkbox" checked={options.uppercase} onChange={event => update("uppercase", event.target.checked)} />{" "}
              Chữ hoa
            </label>
            <label>
              <input type="checkbox" checked={options.special} onChange={event => update("special", event.target.checked)} /> Ký
              tự đặc biệt
            </label>
          </div>
          <label className="password-length">
            Độ dài{" "}
            <input
              type="number"
              inputMode="numeric"
              min={4}
              max={128}
              step={1}
              value={lengthText}
              onChange={event => {
                setLengthText(event.target.value);
                setError("");
              }}
            />
          </label>
          {options.special && (
            <label className="password-special-count">
              Số ký tự đặc biệt{" "}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={128}
                step={1}
                value={specialCountText}
                onChange={event => {
                  setSpecialCountText(event.target.value);
                  setError("");
                }}
              />
            </label>
          )}
          <label className="password-extra">
            <span>
              <input
                type="checkbox"
                checked={options.excludeEnabled}
                onChange={event => update("excludeEnabled", event.target.checked)}
              />{" "}
              Loại trừ ký tự
            </span>
            {options.excludeEnabled && (
              <input
                aria-label="Ký tự loại trừ"
                value={options.excludeChars}
                onChange={event => update("excludeChars", event.target.value)}
                placeholder="Ví dụ: 0O1Il"
              />
            )}
          </label>
          <div className="password-save-row">
            <button type="button" className="password-save-options" onClick={() => void saveOptions()}>
              <Check size={13} /> Lưu tùy chọn
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="password-error" role="alert">
          {error}
        </p>
      )}
      {password && (
        <div className="password-result">
          <code aria-label="Mật khẩu vừa tạo">{password}</code>
          <button
            type="button"
            className="password-copy-main"
            title="Sao chép mật khẩu"
            aria-label="Sao chép mật khẩu"
            onClick={() => void copy(password)}
          >
            {copied === password ? (
              <>
                <Check size={16} /> Đã chép
              </>
            ) : (
              <>
                <Copy size={16} /> Sao chép
              </>
            )}
          </button>
        </div>
      )}
      {(
        <div className="password-recent">
          <strong>LỊCH SỬ TẠO MẬT KHẨU ({recent.length})</strong>
          {recent.length === 0 && <small className="password-history-empty">Chưa tạo mật khẩu trong phiên này.</small>}
          {recent.map((item, index) => (
            <div key={`${item.createdAt}-${index}`}>
              <span className="password-history-entry">
                <code>{item.password}</code>
                <small>{formatCreatedAt(item.createdAt)}</small>
              </span>
              <button
                type="button"
                title="Sao chép"
                aria-label={`Sao chép mật khẩu gần đây ${index + 1}`}
                onClick={() => void copy(item.password)}
              >
                {copied === item.password ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
