import { useState, useMemo, useCallback } from "react";
import { useAppStore } from "../store/appStore";
import { CliTool } from "../lib/api";
import { InstallModal } from "./InstallModal";

function formatSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PackageList() {
  const {
    tools,
    isLoading,
    error,
    selectedTool,
    setSelectedTool,
    searchQuery,
    setSearchQuery,
    outdatedNames,
    selectedSource,
    uninstall,
    upgrade,
    isOperating,
    toggleFavorite,
    isFavorite,
  } = useAppStore();

  const [showInstall, setShowInstall] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    tool: CliTool;
  } | null>(null);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return tools;
    const q = searchQuery.toLowerCase();
    return tools.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.description?.toLowerCase().includes(q) ?? false)
    );
  }, [tools, searchQuery]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, tool: CliTool) => {
      e.preventDefault();
      setContextMenu({ x: e.clientX, y: e.clientY, tool });
    },
    []
  );

  const closeContext = useCallback(() => setContextMenu(null), []);

  const canInstall =
    selectedSource !== "system" && selectedSource !== "all";

  return (
    <div className="pkg-list-pane" onClick={closeContext}>
      {/* Toolbar */}
      <div className="pkg-list-toolbar">
        <input
          className="search-input"
          type="search"
          placeholder="Filter…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {canInstall && (
          <button
            className="toolbar-btn primary"
            onClick={() => setShowInstall(true)}
            disabled={isOperating}
          >
            + Install
          </button>
        )}
      </div>

      {/* List */}
      <div className="pkg-list-scroll">
        {isLoading && (
          <div className="pkg-list-empty">Loading…</div>
        )}
        {!isLoading && error && (
          <div className="pkg-list-empty error">{error}</div>
        )}
        {!isLoading && !error && filtered.length === 0 && (
          <div className="pkg-list-empty">No tools found.</div>
        )}
        {!isLoading &&
          filtered.map((tool) => {
            const isOutdated = outdatedNames.has(tool.name);
            const isSelected = selectedTool?.name === tool.name;
            return (
              <div
                key={`${tool.source}-${tool.name}`}
                className={[
                  "pkg-row",
                  isSelected ? "selected" : "",
                  isOutdated ? "outdated" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => setSelectedTool(tool)}
                onContextMenu={(e) => handleContextMenu(e, tool)}
              >
                <div className="pkg-row-main">
                  <span className="pkg-name">{tool.name}</span>
                  {isOutdated && (
                    <span className="pkg-update-badge" title="Update available">
                      ↑
                    </span>
                  )}
                  <button
                    className={`fav-btn${isFavorite(tool) ? " fav-active" : ""}`}
                    title={isFavorite(tool) ? "Remove from favorites" : "Add to favorites"}
                    onClick={(e) => { e.stopPropagation(); toggleFavorite(tool); }}
                  >
                    {isFavorite(tool) ? "★" : "☆"}
                  </button>
                </div>
                <div className="pkg-row-meta">
                  <span className="pkg-version">{tool.version}</span>
                  {tool.size != null && (
                    <span className="pkg-size">{formatSize(tool.size)}</span>
                  )}
                </div>
                {tool.description && (
                  <div className="pkg-desc">{tool.description}</div>
                )}
              </div>
            );
          })}
      </div>

      {/* Count */}
      <div className="pkg-list-footer">
        {filtered.length} / {tools.length} tools
      </div>

      {/* Context menu */}
      {contextMenu && (
        <div
          className="context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {outdatedNames.has(contextMenu.tool.name) && (
            <button
              onClick={() => {
                upgrade(contextMenu.tool.name, contextMenu.tool.source);
                closeContext();
              }}
            >
              ↑ Upgrade
            </button>
          )}
          <button
            onClick={() => {
              toggleFavorite(contextMenu.tool);
              closeContext();
            }}
          >
            {isFavorite(contextMenu.tool) ? "★ Remove from Favorites" : "☆ Add to Favorites"}
          </button>
          <button
            className="danger"
            onClick={() => {
              uninstall(contextMenu.tool.name, contextMenu.tool.source);
              closeContext();
            }}
          >
            🗑 Uninstall
          </button>
        </div>
      )}

      {showInstall && (
        <InstallModal onClose={() => setShowInstall(false)} />
      )}
    </div>
  );
}
