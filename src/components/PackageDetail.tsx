import { useEffect, useState, useMemo } from "react";
import { useAppStore } from "../store/appStore";
import { CliTool } from "../lib/api";
import { OperationLog } from "./OperationLog";

function formatSize(bytes?: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PackageDetail() {
  const {
    selectedTool,
    outdatedNames,
    uninstall,
    upgrade,
    isOperating,
    logLines,
    detailCache,
    getDetailCached,
  } = useAppStore();

  const [helpExpanded, setHelpExpanded] = useState(false);

  // Reset help expanded state when tool changes
  useEffect(() => {
    setHelpExpanded(false);
  }, [selectedTool?.name, selectedTool?.source]);

  // Get cached detail (auto-fetched on selection)
  const cached = useMemo(() => {
    if (!selectedTool) return undefined;
    return getDetailCached(selectedTool);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTool?.name, selectedTool?.source, detailCache]);

  const detail: CliTool | null = cached?.detail ?? selectedTool;
  const helpText = cached?.helpText;
  const loadingDetail = selectedTool != null && !cached;

  if (isOperating || logLines.length > 0) {
    return (
      <div className="detail-pane">
        <OperationLog />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="detail-pane empty">
        <span>Select a tool to view details</span>
      </div>
    );
  }

  const isOutdated = outdatedNames.has(detail.name);
  const sourceLabel: Record<string, string> = {
    homebrew: "Homebrew",
    npm: "npm",
    pip: "pip",
    cargo: "Cargo",
    system: "System",
  };

  return (
    <div className="detail-pane">
      <div className="detail-header">
        <div className="detail-title-row">
          <h2 className="detail-name">{detail.name}</h2>
          <span className="detail-source-tag">{sourceLabel[detail.source]}</span>
          {isOutdated && (
            <span className="detail-outdated-badge">update available</span>
          )}
        </div>
        <div className="detail-version">
          v{detail.version}
          {isOutdated && detail.latestVersion && (
            <span className="detail-latest"> → v{detail.latestVersion}</span>
          )}
          {loadingDetail && (
            <span className="detail-loading"> (loading…)</span>
          )}
        </div>
      </div>

      {detail.description && (
        <p className="detail-desc">{detail.description}</p>
      )}

      <div className="detail-meta">
        {detail.installPath && (
          <DetailRow label="Path" value={detail.installPath} mono />
        )}
        {detail.size != null && (
          <DetailRow label="Size" value={formatSize(detail.size)} />
        )}
        {detail.homepage && (
          <DetailRow
            label="Homepage"
            value={
              <a
                href={detail.homepage}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  e.preventDefault();
                  import("@tauri-apps/plugin-opener").then((m) =>
                    m.openUrl(detail.homepage!)
                  );
                }}
              >
                {detail.homepage}
              </a>
            }
          />
        )}
      </div>

      {/* Help / Usage section */}
      {helpText === undefined && cached && (
        <div className="detail-help-loading">Loading help…</div>
      )}
      {helpText != null && helpText.length > 0 && (
        <div className="detail-help-section">
          <button
            className="detail-help-toggle"
            onClick={() => setHelpExpanded(!helpExpanded)}
          >
            <span className="detail-help-toggle-icon">
              {helpExpanded ? "▼" : "▶"}
            </span>
            Usage / Help
          </button>
          {helpExpanded && (
            <pre className="detail-help-content">{helpText}</pre>
          )}
        </div>
      )}

      {detail.source !== "system" && (
        <div className="detail-actions">
          {isOutdated && (
            <button
              className="action-btn primary"
              disabled={isOperating}
              onClick={() => upgrade(detail.name, detail.source)}
            >
              ↑ Upgrade to {detail.latestVersion ?? "latest"}
            </button>
          )}
          <button
            className="action-btn danger"
            disabled={isOperating}
            onClick={() => uninstall(detail.name, detail.source)}
          >
            🗑 Uninstall
          </button>
        </div>
      )}
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="detail-row">
      <span className="detail-row-label">{label}</span>
      <span className={`detail-row-value ${mono ? "mono" : ""}`}>{value}</span>
    </div>
  );
}
