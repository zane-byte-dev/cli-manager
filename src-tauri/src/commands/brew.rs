use crate::commands::shell::run_command_sync;
use crate::models::{AppError, CliTool, PackageSource};

fn brew_executable() -> Option<String> {
    for path in ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"] {
        if std::path::Path::new(path).exists() {
            return Some(path.to_string());
        }
    }
    None
}

#[tauri::command]
pub async fn brew_is_available() -> bool {
    brew_executable().is_some()
}

#[tauri::command]
pub async fn brew_list_installed(env_path: String) -> Result<Vec<CliTool>, AppError> {
    let brew = brew_executable()
        .ok_or_else(|| AppError::Command("brew not found".to_string()))?;

    // brew list --versions 输出: "name version1 version2..."
    let out = run_command_sync(&brew, &["list", "--versions"], &env_path)?;

    let tools = out
        .stdout
        .lines()
        .filter_map(|line| {
            let mut parts = line.splitn(2, ' ');
            let name = parts.next()?.trim().to_string();
            if name.is_empty() {
                return None;
            }
            // 取最后一个版本（brew 可安装多个版本）
            let version = parts
                .next()
                .unwrap_or("")
                .split_whitespace()
                .last()
                .unwrap_or("")
                .to_string();
            Some(CliTool {
                name,
                version,
                source: PackageSource::Homebrew,
                install_path: None,
                description: None,
                homepage: None,
                outdated: None,
                latest_version: None,
                size: None,
            })
        })
        .collect();

    Ok(tools)
}

#[tauri::command]
pub async fn brew_info(name: String, env_path: String) -> Result<CliTool, AppError> {
    let brew = brew_executable()
        .ok_or_else(|| AppError::Command("brew not found".to_string()))?;

    let out = run_command_sync(&brew, &["info", "--json=v2", &name], &env_path)?;

    if out.exit_code != 0 {
        return Err(AppError::Command(out.stderr));
    }

    let json: serde_json::Value =
        serde_json::from_str(&out.stdout).map_err(|e| AppError::Parse(e.to_string()))?;

    // 处理 formula 和 cask
    let formula = json["formulae"].as_array().and_then(|a| a.first());
    let cask = json["casks"].as_array().and_then(|a| a.first());

    if let Some(f) = formula {
        let version = f["installed"]
            .as_array()
            .and_then(|a| a.first())
            .and_then(|v| v["version"].as_str())
            .unwrap_or("")
            .to_string();

        let install_path = {
            let prefix = if std::path::Path::new("/opt/homebrew").exists() {
                "/opt/homebrew"
            } else {
                "/usr/local"
            };
            Some(format!("{}/Cellar/{}", prefix, name))
        };

        return Ok(CliTool {
            name: f["name"].as_str().unwrap_or(&name).to_string(),
            version,
            source: PackageSource::Homebrew,
            install_path,
            description: f["desc"].as_str().map(String::from),
            homepage: f["homepage"].as_str().map(String::from),
            outdated: None,
            latest_version: f["versions"]["stable"].as_str().map(String::from),
            size: None,
        });
    }

    if let Some(c) = cask {
        let version = c["installed"].as_str().unwrap_or("").to_string();
        return Ok(CliTool {
            name: c["token"].as_str().unwrap_or(&name).to_string(),
            version,
            source: PackageSource::Homebrew,
            install_path: None,
            description: c["desc"].as_str().map(String::from),
            homepage: c["homepage"].as_str().map(String::from),
            outdated: None,
            latest_version: c["version"].as_str().map(String::from),
            size: None,
        });
    }

    Err(AppError::Parse(format!("no info found for {}", name)))
}

#[tauri::command]
pub async fn brew_search(query: String, env_path: String) -> Result<Vec<CliTool>, AppError> {
    let brew = brew_executable()
        .ok_or_else(|| AppError::Command("brew not found".to_string()))?;

    let out = run_command_sync(&brew, &["search", "--formula", &query], &env_path)?;

    let tools = out
        .stdout
        .lines()
        .map(|line| line.trim().to_string())
        .filter(|s| !s.is_empty() && !s.starts_with('='))
        .map(|name| CliTool {
            name,
            version: String::new(),
            source: PackageSource::Homebrew,
            install_path: None,
            description: None,
            homepage: None,
            outdated: None,
            latest_version: None,
            size: None,
        })
        .collect();

    Ok(tools)
}

#[tauri::command]
pub async fn brew_outdated(env_path: String) -> Result<Vec<CliTool>, AppError> {
    let brew = brew_executable()
        .ok_or_else(|| AppError::Command("brew not found".to_string()))?;

    let out = run_command_sync(&brew, &["outdated", "--json=v2"], &env_path)?;

    if out.exit_code != 0 {
        return Err(AppError::Command(out.stderr));
    }

    let json: serde_json::Value =
        serde_json::from_str(&out.stdout).map_err(|e| AppError::Parse(e.to_string()))?;

    let mut tools = Vec::new();

    if let Some(formulae) = json["formulae"].as_array() {
        for f in formulae {
            let name = f["name"].as_str().unwrap_or("").to_string();
            let current = f["installed_versions"]
                .as_array()
                .and_then(|a| a.last())
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let latest = f["current_version"].as_str().unwrap_or("").to_string();
            tools.push(CliTool {
                name,
                version: current,
                source: PackageSource::Homebrew,
                install_path: None,
                description: None,
                homepage: None,
                outdated: Some(true),
                latest_version: Some(latest),
                size: None,
            });
        }
    }

    Ok(tools)
}
