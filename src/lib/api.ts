import { invoke, Channel } from "@tauri-apps/api/core";

export type PackageSource = "homebrew" | "npm" | "pip" | "cargo" | "system";

export interface CliTool {
  name: string;
  version: string;
  source: PackageSource;
  installPath?: string;
  description?: string;
  homepage?: string;
  outdated?: boolean;
  latestVersion?: string;
  size?: number;
}

export type StreamEventType =
  | { event: "stdout"; data: { line: string } }
  | { event: "stderr"; data: { line: string } }
  | { event: "done"; data: { exitCode: number } }
  | { event: "error"; data: { message: string } };

let cachedPath: string | null = null;

export async function getSystemPath(): Promise<string> {
  if (!cachedPath) {
    cachedPath = await invoke<string>("get_login_shell_path");
  }
  return cachedPath;
}

// ─── Availability ────────────────────────────────────────────────────────────

export async function brewIsAvailable(): Promise<boolean> {
  return invoke<boolean>("brew_is_available");
}
export async function npmIsAvailable(): Promise<boolean> {
  const path = await getSystemPath();
  return invoke<boolean>("npm_is_available", { envPath: path });
}
export async function pipIsAvailable(): Promise<boolean> {
  const path = await getSystemPath();
  return invoke<boolean>("pip_is_available", { envPath: path });
}
export async function cargoIsAvailable(): Promise<boolean> {
  return invoke<boolean>("cargo_is_available");
}

// ─── List installed ───────────────────────────────────────────────────────────

export async function brewListInstalled(): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("brew_list_installed", { envPath: path });
}
export async function npmListInstalled(): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("npm_list_installed", { envPath: path });
}
export async function pipListInstalled(): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("pip_list_installed", { envPath: path });
}
export async function cargoListInstalled(): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("cargo_list_installed", { envPath: path });
}

// ─── Info ─────────────────────────────────────────────────────────────────────

export async function brewInfo(name: string): Promise<CliTool> {
  const path = await getSystemPath();
  return invoke<CliTool>("brew_info", { name, envPath: path });
}
export async function npmInfo(name: string): Promise<CliTool> {
  const path = await getSystemPath();
  return invoke<CliTool>("npm_info", { name, envPath: path });
}
export async function pipInfo(name: string): Promise<CliTool> {
  const path = await getSystemPath();
  return invoke<CliTool>("pip_info", { name, envPath: path });
}

// ─── Help text & version ──────────────────────────────────────────────────────

export async function getCliHelp(name: string): Promise<string> {
  const path = await getSystemPath();
  return invoke<string>("get_cli_help", { name, envPath: path });
}

export async function getCliVersion(name: string): Promise<string> {
  const path = await getSystemPath();
  return invoke<string>("get_cli_version", { name, envPath: path });
}

// ─── Search ───────────────────────────────────────────────────────────────────

export async function brewSearch(query: string): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("brew_search", { query, envPath: path });
}
export async function npmSearch(query: string): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("npm_search", { query, envPath: path });
}
export async function pipSearch(query: string): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("pip_search", { query, envPath: path });
}
export async function cargoSearch(query: string): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("cargo_search", { query, envPath: path });
}

// ─── Outdated ─────────────────────────────────────────────────────────────────

export async function brewOutdated(): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("brew_outdated", { envPath: path });
}
export async function pipOutdated(): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("pip_outdated", { envPath: path });
}

// ─── PATH scan ────────────────────────────────────────────────────────────────

export async function scanPathExecutables(knownNames: string[]): Promise<CliTool[]> {
  const path = await getSystemPath();
  return invoke<CliTool[]>("scan_path_executables", {
    envPath: path,
    knownNames,
  });
}

// ─── Streaming commands ───────────────────────────────────────────────────────

function brewBin(): string {
  // front-end helper — brew executable path determined by backend
  return "brew";
}

export function brewInstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand(brewBin(), ["install", name], onEvent);
}
export function brewUninstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand(brewBin(), ["uninstall", name], onEvent);
}
export function brewUpgrade(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand(brewBin(), ["upgrade", name], onEvent);
}

export function npmInstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand("npm", ["install", "-g", name], onEvent);
}
export function npmUninstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand("npm", ["uninstall", "-g", name], onEvent);
}

export function pipInstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand("pip3", ["install", name], onEvent);
}
export function pipUninstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand("pip3", ["uninstall", "-y", name], onEvent);
}

export function cargoInstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand("cargo", ["install", name], onEvent);
}
export function cargoUninstall(
  name: string,
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  return streamingCommand("cargo", ["uninstall", name], onEvent);
}

async function streamingCommand(
  program: string,
  args: string[],
  onEvent: (e: StreamEventType) => void
): Promise<void> {
  const path = await getSystemPath();
  const channel = new Channel<StreamEventType>();
  channel.onmessage = onEvent;
  return invoke("run_command_streaming", {
    program,
    args,
    envPath: path,
    onEvent: channel,
  });
}

// ─── Monitor ──────────────────────────────────────────────────────────────────

export interface CommandLogEntry {
  timestamp: number;
  command: string;
  cwd: string;
  exitCode: number;
  duration: number;
}

export async function monitorIsInstalled(): Promise<boolean> {
  return invoke<boolean>("monitor_is_installed");
}

export async function monitorInstall(): Promise<void> {
  return invoke<void>("monitor_install");
}

export async function monitorUninstall(): Promise<void> {
  return invoke<void>("monitor_uninstall");
}

export async function monitorGetLog(limit?: number): Promise<CommandLogEntry[]> {
  return invoke<CommandLogEntry[]>("monitor_get_log", { limit: limit ?? null });
}

export async function monitorClearLog(): Promise<void> {
  return invoke<void>("monitor_clear_log");
}
