import { useAppStore, ViewSource } from "../store/appStore";

const SOURCES: { key: ViewSource; label: string; icon: string }[] = [
  { key: "homebrew", label: "Homebrew", icon: "🍺" },
  { key: "npm", label: "npm", icon: "📦" },
  { key: "pip", label: "pip", icon: "🐍" },
  { key: "cargo", label: "Cargo", icon: "⚙️" },
];

const BREW_INSTALL = "https://brew.sh";
const NPM_INSTALL = "https://nodejs.org";
const PIP_INSTALL = "https://pip.pypa.io";
const CARGO_INSTALL = "https://rustup.rs";

const installLinks: Record<string, string> = {
  homebrew: BREW_INSTALL,
  npm: NPM_INSTALL,
  pip: PIP_INSTALL,
  cargo: CARGO_INSTALL,
};

export function Sidebar() {
  const { selectedSource, setSelectedSource, availability, loadTools, isLoading, favorites } =
    useAppStore();

  const handleRefresh = () => {
    loadTools();
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <span className="sidebar-title">CLI Manager</span>
      </div>

      <nav className="sidebar-nav">
        <div className="sidebar-section-label">Package Managers</div>
        {SOURCES.map(({ key, label, icon }) => {
          const available = availability[key as keyof typeof availability];
          return (
            <button
              key={key}
              className={[
                "sidebar-item",
                selectedSource === key ? "active" : "",
                !available ? "disabled" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => available && setSelectedSource(key)}
              title={
                !available
                  ? `${label} is not installed. Visit ${installLinks[key]}`
                  : label
              }
            >
              <span className="sidebar-item-icon">{icon}</span>
              <span className="sidebar-item-label">{label}</span>
              {!available && <span className="sidebar-item-badge">not installed</span>}
            </button>
          );
        })}

        <div className="sidebar-section-label" style={{ marginTop: 16 }}>
          System
        </div>
        <button
          className={[
            "sidebar-item",
            selectedSource === "system" ? "active" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={() => setSelectedSource("system")}
        >
          <span className="sidebar-item-icon">🖥</span>
          <span className="sidebar-item-label">All Executables</span>
        </button>

        <div className="sidebar-section-label" style={{ marginTop: 16 }}>
          Favorites
        </div>
        <button
          className={[
            "sidebar-item",
            selectedSource === "favorites" ? "active" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={() => setSelectedSource("favorites")}
        >
          <span className="sidebar-item-icon">⭐</span>
          <span className="sidebar-item-label">Favorites</span>
          {favorites.size > 0 && (
            <span className="sidebar-item-count">{favorites.size}</span>
          )}
        </button>
      </nav>

      <div className="sidebar-footer">
        <button
          className={[
            "sidebar-item",
            selectedSource === "monitor" ? "active" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={() => setSelectedSource("monitor")}
        >
          <span className="sidebar-item-icon">📊</span>
          <span className="sidebar-item-label">Monitor</span>
        </button>
        <button
          className="refresh-btn"
          onClick={handleRefresh}
          disabled={isLoading}
          title="Refresh list"
        >
          {isLoading ? "⟳ Loading…" : "⟳ Refresh"}
        </button>
      </div>
    </aside>
  );
}
