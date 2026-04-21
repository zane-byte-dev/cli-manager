use crate::commands::shell::run_command_sync;
use crate::models::{AppError, CliTool, PackageSource};

fn cargo_bin() -> Option<String> {
    let home = std::env::var("HOME").ok()?;
    let p = format!("{}/.cargo/bin/cargo", home);
    if std::path::Path::new(&p).exists() {
        return Some(p);
    }
    // 也检查 PATH 中的 cargo
    if std::path::Path::new("/usr/local/bin/cargo").exists() {
        return Some("/usr/local/bin/cargo".to_string());
    }
    None
}

#[tauri::command]
pub async fn cargo_is_available() -> bool {
    cargo_bin().is_some()
}

#[tauri::command]
pub async fn cargo_list_installed(env_path: String) -> Result<Vec<CliTool>, AppError> {
    let cargo = cargo_bin()
        .ok_or_else(|| AppError::Command("cargo not found".to_string()))?;

    let out = run_command_sync(&cargo, &["install", "--list"], &env_path)?;

    // 格式:
    // bat v0.24.0:
    //     bat
    // ripgrep v14.0.3:
    //     rg
    let mut tools = Vec::new();
    for line in out.stdout.lines() {
        if line.starts_with(' ') || line.starts_with('\t') {
            continue; // 跳过二进制名行
        }
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        // "name vX.Y.Z:"
        if let Some(stripped) = line.strip_suffix(':') {
            let parts: Vec<&str> = stripped.splitn(2, ' ').collect();
            let name = parts[0].to_string();
            let version = parts
                .get(1)
                .map(|v| v.trim_start_matches('v').to_string())
                .unwrap_or_default();
            tools.push(CliTool {
                name,
                version,
                source: PackageSource::Cargo,
                install_path: None,
                description: None,
                homepage: None,
                outdated: None,
                latest_version: None,
                size: None,
            });
        }
    }

    Ok(tools)
}

#[tauri::command]
pub async fn cargo_search(query: String, env_path: String) -> Result<Vec<CliTool>, AppError> {
    let cargo = cargo_bin()
        .ok_or_else(|| AppError::Command("cargo not found".to_string()))?;

    let out = run_command_sync(
        &cargo,
        &["search", &query, "--limit", "20"],
        &env_path,
    )?;

    // 格式: `name = "version"    # description`
    let tools = out
        .stdout
        .lines()
        .filter(|line| !line.starts_with("..."))
        .filter_map(|line| {
            let (name_part, desc_part) = line.split_once('#').unwrap_or((line, ""));
            let mut kv = name_part.splitn(2, '=');
            let name = kv.next()?.trim().to_string();
            let version = kv
                .next()
                .map(|v| v.trim().trim_matches('"').to_string())
                .unwrap_or_default();
            if name.is_empty() {
                return None;
            }
            Some(CliTool {
                name,
                version,
                source: PackageSource::Cargo,
                install_path: None,
                description: Some(desc_part.trim().to_string()),
                homepage: None,
                outdated: None,
                latest_version: None,
                size: None,
            })
        })
        .collect();

    Ok(tools)
}
