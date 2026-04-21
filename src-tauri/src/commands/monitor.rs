use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

use crate::models::AppError;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CommandLogEntry {
    pub timestamp: i64,
    pub command: String,
    pub cwd: String,
    pub exit_code: i32,
    pub duration: i64,
}

fn cli_manager_dir() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("/tmp"))
        .join(".cli-manager")
}

fn log_file_path() -> PathBuf {
    cli_manager_dir().join("command_log.jsonl")
}

const HOOK_START: &str = "# >>> CLI Manager Monitor Hook >>>";
const HOOK_END: &str = "# <<< CLI Manager Monitor Hook <<<";

fn zshrc_path() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("~"))
        .join(".zshrc")
}

fn generate_hook_script() -> String {
    let log_dir = cli_manager_dir().display().to_string();
    let log_file = log_file_path().display().to_string();
    format!(
        r#"{HOOK_START}
# Installed by CLI Manager — records command invocations for monitoring
__clim_dir="{log_dir}"
__clim_log="{log_file}"
[[ -d "$__clim_dir" ]] || mkdir -p "$__clim_dir"

__clim_preexec() {{
  __clim_cmd="$1"
  __clim_start=$EPOCHSECONDS
}}

__clim_precmd() {{
  local ec=$?
  if [[ -n "$__clim_cmd" ]]; then
    local now=$EPOCHSECONDS
    local dur=$(( now - __clim_start ))
    # JSON-escape the command: replace \ with \\, " with \", and control chars
    local safe_cmd
    safe_cmd=$(printf '%s' "$__clim_cmd" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr '\n' ' ')
    local safe_cwd
    safe_cwd=$(printf '%s' "$PWD" | sed 's/\\/\\\\/g; s/"/\\"/g')
    printf '{{"timestamp":%d,"command":"%s","cwd":"%s","exitCode":%d,"duration":%d}}\n' \
      "$__clim_start" "$safe_cmd" "$safe_cwd" "$ec" "$dur" >> "$__clim_log"
    __clim_cmd=""
  fi
}}

autoload -Uz add-zsh-hook
add-zsh-hook preexec __clim_preexec
add-zsh-hook precmd __clim_precmd
{HOOK_END}"#
    )
}

/// Check if the monitor hook is installed in .zshrc
#[tauri::command]
pub async fn monitor_is_installed() -> Result<bool, AppError> {
    let rc = zshrc_path();
    if !rc.exists() {
        return Ok(false);
    }
    let content = fs::read_to_string(&rc)?;
    Ok(content.contains(HOOK_START))
}

/// Install the preexec hook into .zshrc
#[tauri::command]
pub async fn monitor_install() -> Result<(), AppError> {
    // Ensure log directory exists
    let dir = cli_manager_dir();
    if !dir.exists() {
        fs::create_dir_all(&dir)?;
    }

    let rc = zshrc_path();
    let mut content = if rc.exists() {
        fs::read_to_string(&rc)?
    } else {
        String::new()
    };

    // Already installed?
    if content.contains(HOOK_START) {
        return Ok(());
    }

    // Append hook
    if !content.ends_with('\n') && !content.is_empty() {
        content.push('\n');
    }
    content.push('\n');
    content.push_str(&generate_hook_script());
    content.push('\n');
    fs::write(&rc, content)?;

    Ok(())
}

/// Remove the hook from .zshrc
#[tauri::command]
pub async fn monitor_uninstall() -> Result<(), AppError> {
    let rc = zshrc_path();
    if !rc.exists() {
        return Ok(());
    }
    let content = fs::read_to_string(&rc)?;
    if !content.contains(HOOK_START) {
        return Ok(());
    }

    // Remove everything between HOOK_START and HOOK_END (inclusive)
    let mut result = String::new();
    let mut inside_hook = false;
    for line in content.lines() {
        if line.contains(HOOK_START) {
            inside_hook = true;
            continue;
        }
        if line.contains(HOOK_END) {
            inside_hook = false;
            continue;
        }
        if !inside_hook {
            result.push_str(line);
            result.push('\n');
        }
    }

    // Trim trailing blank lines added by us
    let trimmed = result.trim_end_matches('\n').to_string() + "\n";
    fs::write(&rc, trimmed)?;

    Ok(())
}

/// Read all log entries (with optional limit for recent N entries)
#[tauri::command]
pub async fn monitor_get_log(limit: Option<usize>) -> Result<Vec<CommandLogEntry>, AppError> {
    let path = log_file_path();
    if !path.exists() {
        return Ok(vec![]);
    }

    let content = fs::read_to_string(&path)?;
    let mut entries: Vec<CommandLogEntry> = content
        .lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect();

    // Sort by timestamp descending (newest first)
    entries.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));

    if let Some(n) = limit {
        entries.truncate(n);
    }

    Ok(entries)
}

/// Clear the log file
#[tauri::command]
pub async fn monitor_clear_log() -> Result<(), AppError> {
    let path = log_file_path();
    if path.exists() {
        fs::write(&path, "")?;
    }
    Ok(())
}
