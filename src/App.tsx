import { useEffect } from "react";
import { Sidebar } from "./components/Sidebar";
import { PackageList } from "./components/PackageList";
import { PackageDetail } from "./components/PackageDetail";
import { CommandMonitor } from "./components/CommandMonitor";
import { useAppStore } from "./store/appStore";
import "./styles.css";

function App() {
  const { loadAvailability, loadTools, loadOutdated, selectedSource } = useAppStore();

  useEffect(() => {
    loadAvailability().then(() => {
      loadTools(selectedSource);
      loadOutdated();
    });

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "r") {
        e.preventDefault();
        loadTools();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isMonitorView = selectedSource === "monitor";

  return (
    <div className={isMonitorView ? "app-layout app-layout-monitor" : "app-layout"}>
      <Sidebar />
      {isMonitorView ? (
        <CommandMonitor />
      ) : (
        <>
          <PackageList />
          <PackageDetail />
        </>
      )}
    </div>
  );
}

export default App;
