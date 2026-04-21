import { useEffect, useRef } from "react";
import { useAppStore } from "../store/appStore";

export function OperationLog() {
  const { logLines, isOperating, operationName, clearLog } = useAppStore();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logLines.length]);

  return (
    <div className="op-log">
      <div className="op-log-header">
        <span className="op-log-title">
          {isOperating ? `⟳ ${operationName}` : `✓ Done: ${operationName}`}
        </span>
        {!isOperating && (
          <button className="op-log-close" onClick={clearLog}>
            ✕ Close
          </button>
        )}
      </div>
      <div className="op-log-body">
        {logLines.map((line, i) => (
          <div
            key={i}
            className={`op-log-line ${line.type}`}
          >
            {line.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
