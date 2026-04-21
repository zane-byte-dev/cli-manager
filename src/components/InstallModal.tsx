import { useState, useEffect, useRef } from "react";
import { useAppStore } from "../store/appStore";
import { CliTool, brewSearch, npmSearch, pipSearch, cargoSearch } from "../lib/api";

interface Props {
  onClose: () => void;
}

export function InstallModal({ onClose }: Props) {
  const { selectedSource, install, isOperating } = useAppStore();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CliTool[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const searchFn =
          selectedSource === "homebrew"
            ? brewSearch
            : selectedSource === "npm"
            ? npmSearch
            : selectedSource === "pip"
            ? pipSearch
            : cargoSearch;
        const res = await searchFn(query);
        setResults(res);
      } catch (e) {
        setSearchError(String(e));
      } finally {
        setSearching(false);
      }
    }, 400);
  }, [query, selectedSource]);

  const handleInstall = async (name: string) => {
    if (selectedSource === "system" || selectedSource === "all" || selectedSource === "monitor") return;
    await install(name, selectedSource);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3>Install Package</h3>
          <button className="modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <input
          className="search-input"
          type="search"
          placeholder={`Search ${selectedSource} packages…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />

        <div className="modal-results">
          {searching && <div className="modal-empty">Searching…</div>}
          {searchError && (
            <div className="modal-empty error">{searchError}</div>
          )}
          {!searching && results.length === 0 && query.trim() && (
            <div className="modal-empty">No results found.</div>
          )}
          {results.map((tool) => (
            <div key={tool.name} className="modal-result-row">
              <div className="modal-result-info">
                <span className="pkg-name">{tool.name}</span>
                {tool.version && (
                  <span className="pkg-version">{tool.version}</span>
                )}
                {tool.description && (
                  <span className="pkg-desc">{tool.description}</span>
                )}
              </div>
              <button
                className="toolbar-btn primary"
                disabled={isOperating}
                onClick={() => handleInstall(tool.name)}
              >
                Install
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
