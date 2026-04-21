import { create } from "zustand";
import {
  CliTool,
  PackageSource,
  StreamEventType,
  CommandLogEntry,
  brewIsAvailable,
  npmIsAvailable,
  pipIsAvailable,
  cargoIsAvailable,
  brewListInstalled,
  npmListInstalled,
  pipListInstalled,
  cargoListInstalled,
  brewOutdated,
  pipOutdated,
  scanPathExecutables,
  brewInstall,
  brewUninstall,
  brewUpgrade,
  npmInstall,
  npmUninstall,
  pipInstall,
  pipUninstall,
  cargoInstall,
  cargoUninstall,
  brewInfo,
  npmInfo,
  pipInfo,
  getCliHelp,
  getCliVersion,
  monitorIsInstalled,
  monitorInstall,
  monitorUninstall,
  monitorGetLog,
  monitorClearLog,
} from "../lib/api";

export type ViewSource = PackageSource | "all" | "monitor" | "favorites";

export interface Availability {
  homebrew: boolean;
  npm: boolean;
  pip: boolean;
  cargo: boolean;
}

export interface LogLine {
  type: "stdout" | "stderr" | "info";
  text: string;
}

export interface DetailCache {
  detail: CliTool;
  helpText?: string;
}

interface AppState {
  // Availability
  availability: Availability;
  loadAvailability: () => Promise<void>;

  // Navigation
  selectedSource: ViewSource;
  setSelectedSource: (s: ViewSource) => void;

  // Tools list
  tools: CliTool[];
  isLoading: boolean;
  error: string | null;
  loadTools: (source?: ViewSource) => Promise<void>;

  // Selection
  selectedTool: CliTool | null;
  setSelectedTool: (t: CliTool | null) => void;

  // Detail cache
  detailCache: Map<string, DetailCache>;
  getDetailCached: (tool: CliTool) => DetailCache | undefined;
  fetchDetail: (tool: CliTool) => Promise<void>;
  preloadDetails: (tools: CliTool[]) => void;

  // Search
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Outdated
  outdatedNames: Set<string>;
  loadOutdated: () => Promise<void>;

  // Operation log
  logLines: LogLine[];
  isOperating: boolean;
  operationName: string;
  appendLog: (line: LogLine) => void;
  clearLog: () => void;

  // Actions
  install: (name: string, source: PackageSource) => Promise<boolean>;
  uninstall: (name: string, source: PackageSource) => Promise<boolean>;
  upgrade: (name: string, source: PackageSource) => Promise<boolean>;

  // Favorites
  favorites: Set<string>;
  toggleFavorite: (tool: CliTool) => void;
  isFavorite: (tool: CliTool) => boolean;

  // Monitor
  monitorInstalled: boolean;
  monitorEntries: CommandLogEntry[];
  monitorLoading: boolean;
  checkMonitorStatus: () => Promise<void>;
  toggleMonitor: () => Promise<void>;
  loadMonitorLog: (limit?: number) => Promise<void>;
  clearMonitorLog: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  availability: { homebrew: false, npm: false, pip: false, cargo: false },

  async loadAvailability() {
    const [homebrew, npm, pip, cargo] = await Promise.all([
      brewIsAvailable().catch(() => false),
      npmIsAvailable().catch(() => false),
      pipIsAvailable().catch(() => false),
      cargoIsAvailable().catch(() => false),
    ]);
    set({ availability: { homebrew, npm, pip, cargo } });
  },

  selectedSource: "homebrew",
  setSelectedSource(s) {
    set({ selectedSource: s, selectedTool: null, searchQuery: "" });
    get().loadTools(s);
  },

  favorites: (() => {
    try {
      const stored = localStorage.getItem("cli-manager-favorites");
      return stored ? new Set<string>(JSON.parse(stored)) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  })(),

  toggleFavorite(tool) {
    const key = `${tool.source}:${tool.name}`;
    const favorites = new Set(get().favorites);
    if (favorites.has(key)) {
      favorites.delete(key);
    } else {
      favorites.add(key);
    }
    localStorage.setItem("cli-manager-favorites", JSON.stringify([...favorites]));
    set({ favorites });
    // 如果当前在收藏视图，刷新列表
    if (get().selectedSource === "favorites") {
      get().loadTools("favorites");
    }
  },

  isFavorite(tool) {
    return get().favorites.has(`${tool.source}:${tool.name}`);
  },

  tools: [],
  isLoading: false,
  error: null,

  async loadTools(source) {
    const src = source ?? get().selectedSource;
    set({ isLoading: true, error: null });
    try {
      let tools: CliTool[] = [];
      if (src === "homebrew") {
        tools = await brewListInstalled();
      } else if (src === "npm") {
        tools = await npmListInstalled();
      } else if (src === "pip") {
        tools = await pipListInstalled();
      } else if (src === "cargo") {
        tools = await cargoListInstalled();
      } else if (src === "system") {
        // 从所有包管理器获取已知名称，避免重复显示被管理的工具
        const { availability } = get();
        const managed = await Promise.allSettled([
          availability.homebrew ? brewListInstalled() : Promise.resolve([]),
          availability.npm ? npmListInstalled() : Promise.resolve([]),
          availability.pip ? pipListInstalled() : Promise.resolve([]),
          availability.cargo ? cargoListInstalled() : Promise.resolve([]),
        ]);
        const knownNames = managed.flatMap((r) =>
          r.status === "fulfilled" ? r.value.map((t) => t.name) : []
        );
        tools = await scanPathExecutables(knownNames);
      } else if (src === "all") {
        const [brew, npm, pip, cargo] = await Promise.allSettled([
          brewListInstalled(),
          npmListInstalled(),
          pipListInstalled(),
          cargoListInstalled(),
        ]);
        tools = [
          ...(brew.status === "fulfilled" ? brew.value : []),
          ...(npm.status === "fulfilled" ? npm.value : []),
          ...(pip.status === "fulfilled" ? pip.value : []),
          ...(cargo.status === "fulfilled" ? cargo.value : []),
        ];
      } else if (src === "favorites") {
        const { favorites } = get();
        if (favorites.size === 0) {
          tools = [];
        } else {
          // 判断收藏中是否含有 system 类型
          const hasSysFav = [...favorites].some((k) => k.startsWith("system:"));
          const [brew, npm, pip, cargo, sys] = await Promise.allSettled([
            brewListInstalled(),
            npmListInstalled(),
            pipListInstalled(),
            cargoListInstalled(),
            hasSysFav ? scanPathExecutables([]) : Promise.resolve([]),
          ]);
          const all = [
            ...(brew.status === "fulfilled" ? brew.value : []),
            ...(npm.status === "fulfilled" ? npm.value : []),
            ...(pip.status === "fulfilled" ? pip.value : []),
            ...(cargo.status === "fulfilled" ? cargo.value : []),
            ...(sys.status === "fulfilled" ? sys.value : []),
          ];
          tools = all.filter((t) => favorites.has(`${t.source}:${t.name}`));
        }
      }
      set({ tools, isLoading: false });
      // Preload details for visible tools
      get().preloadDetails(tools);
    } catch (e) {
      set({ error: String(e), isLoading: false });
    }
  },

  selectedTool: null,
  setSelectedTool(t) {
    set({ selectedTool: t });
    // Auto-fetch detail when selecting a tool
    if (t) get().fetchDetail(t);
  },

  // Detail cache
  detailCache: new Map(),

  getDetailCached(tool) {
    return get().detailCache.get(`${tool.source}:${tool.name}`);
  },

  _fetchingKeys: new Set<string>(),

  async fetchDetail(tool) {
    const key = `${tool.source}:${tool.name}`;
    const cache = get().detailCache;

    // If already fully cached or currently fetching, skip
    if (cache.has(key) && cache.get(key)!.helpText !== undefined) return;
    if ((get() as any)._fetchingKeys.has(key)) return;
    (get() as any)._fetchingKeys.add(key);

    // Fetch rich detail for brew/npm/pip；对 system 工具尝试获取版本
    let detail = tool;
    if (
      tool.source === "homebrew" ||
      tool.source === "npm" ||
      tool.source === "pip"
    ) {
      const fetcher =
        tool.source === "homebrew"
          ? brewInfo
          : tool.source === "npm"
          ? npmInfo
          : pipInfo;
      try {
        detail = await fetcher(tool.name);
      } catch {
        // keep existing info
      }
    } else if (tool.source === "system" && !tool.version) {
      try {
        const version = await getCliVersion(tool.name);
        if (version) detail = { ...tool, version };
      } catch {
        // version not available
      }
    }

    // Update cache with detail (helpText not yet loaded) — always read latest cache
    const cache2 = new Map(get().detailCache);
    cache2.set(key, { detail, helpText: cache2.get(key)?.helpText });
    set({ detailCache: cache2 });

    // Fetch help text in background
    try {
      const helpText = await getCliHelp(tool.name);
      const latestCache = new Map(get().detailCache);
      const existing = latestCache.get(key);
      latestCache.set(key, {
        detail: existing?.detail ?? detail,
        helpText: helpText || "",
      });
      set({ detailCache: latestCache });
    } catch {
      // help not available
      const latestCache = new Map(get().detailCache);
      const existing = latestCache.get(key);
      latestCache.set(key, {
        detail: existing?.detail ?? detail,
        helpText: "",
      });
      set({ detailCache: latestCache });
    } finally {
      (get() as any)._fetchingKeys.delete(key);
    }
  },

  preloadDetails(tools) {
    // Preload first N tools that aren't cached yet (staggered)
    const cache = get().detailCache;
    const uncached = tools
      .filter((t) => !cache.has(`${t.source}:${t.name}`))
      .slice(0, 10);
    uncached.forEach((t, i) => {
      setTimeout(() => get().fetchDetail(t), i * 200);
    });
  },

  searchQuery: "",
  setSearchQuery(q) {
    set({ searchQuery: q });
  },

  outdatedNames: new Set(),
  async loadOutdated() {
    const { availability } = get();
    const results = await Promise.allSettled([
      availability.homebrew ? brewOutdated() : Promise.resolve([]),
      availability.pip ? pipOutdated() : Promise.resolve([]),
    ]);
    const names = new Set<string>();
    results.forEach((r) => {
      if (r.status === "fulfilled") r.value.forEach((t) => names.add(t.name));
    });
    set({ outdatedNames: names });
  },

  logLines: [],
  isOperating: false,
  operationName: "",
  appendLog(line) {
    set((s) => ({ logLines: [...s.logLines, line] }));
  },
  clearLog() {
    set({ logLines: [] });
  },

  async install(name, source) {
    return runOperation(get, set, `Installing ${name}`, name, source, "install");
  },
  async uninstall(name, source) {
    return runOperation(get, set, `Uninstalling ${name}`, name, source, "uninstall");
  },
  async upgrade(name, source) {
    return runOperation(get, set, `Upgrading ${name}`, name, source, "upgrade");
  },

  // Monitor
  monitorInstalled: false,
  monitorEntries: [],
  monitorLoading: false,

  async checkMonitorStatus() {
    const installed = await monitorIsInstalled().catch(() => false);
    set({ monitorInstalled: installed });
  },

  async toggleMonitor() {
    const { monitorInstalled } = get();
    if (monitorInstalled) {
      await monitorUninstall();
    } else {
      await monitorInstall();
    }
    await get().checkMonitorStatus();
  },

  async loadMonitorLog(limit) {
    set({ monitorLoading: true });
    try {
      const entries = await monitorGetLog(limit ?? 500);
      set({ monitorEntries: entries, monitorLoading: false });
    } catch {
      set({ monitorLoading: false });
    }
  },

  async clearMonitorLog() {
    await monitorClearLog();
    set({ monitorEntries: [] });
  },
}));

type ActionType = "install" | "uninstall" | "upgrade";

async function runOperation(
  get: () => AppState,
  set: (partial: Partial<AppState>) => void,
  operationName: string,
  name: string,
  source: PackageSource,
  action: ActionType
): Promise<boolean> {
  set({ isOperating: true, operationName, logLines: [] });
  const { appendLog, loadTools, selectedSource } = get();

  const onEvent = (e: StreamEventType) => {
    if (e.event === "stdout") appendLog({ type: "stdout", text: e.data.line });
    if (e.event === "stderr") appendLog({ type: "stderr", text: e.data.line });
  };

  let success = false;
  try {
    const fn_ = getActionFn(source, action);
    await fn_(name, onEvent);
    appendLog({ type: "info", text: `✓ ${operationName} completed.` });
    success = true;
    // Refresh list
    await loadTools(selectedSource);
  } catch (e) {
    appendLog({ type: "stderr", text: `✗ Error: ${e}` });
  } finally {
    set({ isOperating: false });
  }
  return success;
}

function getActionFn(
  source: PackageSource,
  action: ActionType
): (name: string, onEvent: (e: StreamEventType) => void) => Promise<void> {
  const map: Record<PackageSource, Record<ActionType, (n: string, cb: (e: StreamEventType) => void) => Promise<void>>> = {
    homebrew: { install: brewInstall, uninstall: brewUninstall, upgrade: brewUpgrade },
    npm: { install: npmInstall, uninstall: npmUninstall, upgrade: npmInstall },
    pip: { install: pipInstall, uninstall: pipUninstall, upgrade: pipInstall },
    cargo: { install: cargoInstall, uninstall: cargoUninstall, upgrade: cargoInstall },
    system: {
      install: async () => {},
      uninstall: async () => {},
      upgrade: async () => {},
    },
  };
  return map[source][action];
}
