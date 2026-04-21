import { useEffect, useRef } from "react";
import { useAppStore } from "../store/appStore";

export function CommandMonitor() {
  const {
    monitorInstalled,
    monitorEntries,
    monitorLoading,
    checkMonitorStatus,
    toggleMonitor,
    loadMonitorLog,
    clearMonitorLog,
  } = useAppStore();

  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    checkMonitorStatus();
    loadMonitorLog();
  }, []);

  // Poll for new entries when monitor is active
  useEffect(() => {
    if (monitorInstalled) {
      intervalRef.current = window.setInterval(() => {
        loadMonitorLog();
      }, 3000);
    }
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [monitorInstalled]);

  const formatTime = (ts: number) => {
    const d = new Date(ts * 1000);
    return d.toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const formatDuration = (sec: number) => {
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m${s}s`;
  };

  return (
    <div className="monitor-pane">
      <div className="monitor-toolbar">
        <span className="monitor-title">Command Monitor</span>
        <div className="monitor-actions">
          <button
            className={`monitor-toggle ${monitorInstalled ? "active" : ""}`}
            onClick={toggleMonitor}
            title={
              monitorInstalled
                ? "Stop monitoring (remove hook from .zshrc)"
                : "Start monitoring (add hook to .zshrc)"
            }
          >
            {monitorInstalled ? "● Monitoring" : "○ Enable"}
          </button>
          <button
            className="monitor-btn"
            onClick={() => loadMonitorLog()}
            disabled={monitorLoading}
          >
            ⟳
          </button>
          <button
            className="monitor-btn danger"
            onClick={clearMonitorLog}
            title="Clear all logs"
          >
            ✕ Clear
          </button>
        </div>
      </div>

      {!monitorInstalled && (
        <div className="monitor-hint">
          <p>
            Enable monitoring to track all commands executed in your zsh
            sessions.
          </p>
          <p className="monitor-hint-detail">
            A <code>preexec</code> hook will be added to your{" "}
            <code>~/.zshrc</code>. New terminal sessions will start logging
            commands.
          </p>
        </div>
      )}

      {monitorLoading && monitorEntries.length === 0 && (
        <div className="monitor-empty">Loading…</div>
      )}

      {!monitorLoading && monitorEntries.length === 0 && monitorInstalled && (
        <div className="monitor-empty">
          No commands recorded yet. Open a new terminal and run some commands.
        </div>
      )}

      {monitorEntries.length > 0 && (
        <div className="monitor-list">
          <div className="monitor-list-header">
            <span className="monitor-col-time">Time</span>
            <span className="monitor-col-cmd">Command</span>
            <span className="monitor-col-dur">Duration</span>
            <span className="monitor-col-exit">Exit</span>
          </div>
          <div className="monitor-list-scroll">
            {monitorEntries.map((entry, i) => (
              <div
                key={`${entry.timestamp}-${i}`}
                className={`monitor-row ${entry.exitCode !== 0 ? "error" : ""}`}
                title={`CWD: ${entry.cwd}`}
              >
                <span className="monitor-col-time">
                  {formatTime(entry.timestamp)}
                </span>
                <span className="monitor-col-cmd mono">{entry.command}</span>
                <span className="monitor-col-dur">
                  {formatDuration(entry.duration)}
                </span>
                <span
                  className={`monitor-col-exit ${entry.exitCode !== 0 ? "fail" : "ok"}`}
                >
                  {entry.exitCode}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
