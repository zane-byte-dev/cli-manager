use crate::commands::shell::run_command_sync;
use crate::models::{AppError, CliTool, PackageSource};

fn npm_bin(env_path: &str) -> Result<String, AppError> {
    // 尝试从 PATH 找 npm
    for dir in env_path.split(':') {
        let p = format!("{}/npm", dir);
        if std::path::Path::new(&p).exists() {
            return Ok(p);
        }
    }
    Err(AppError::Command("npm not found in PATH".to_string()))
}

#[tauri::command]
pub async fn npm_is_available(env_path: String) -> bool {
    npm_bin(&env_path).is_ok()
}

#[tauri::command]
pub async fn npm_list_installed(env_path: String) -> Result<Vec<CliTool>, AppError> {
    let npm = npm_bin(&env_path)?;
    let out = run_command_sync(&npm, &["list", "-g", "--depth=0", "--json"], &env_path)?;

    let json: serde_json::Value =
        serde_json::from_str(&out.stdout).map_err(|e| AppError::Parse(e.to_string()))?;

    let tools = json["dependencies"]
        .as_object()
        .map(|deps| {
            deps.iter()
                .filter(|(name, _)| *name != "npm")
                .map(|(name, info)| {
                    let version = info["version"].as_str().unwrap_or("").to_string();
                    CliTool {
                        name: name.clone(),
                        version,
                        source: PackageSource::Npm,
                        install_path: None,
                        description: None,
                        homepage: None,
                        outdated: None,
                        latest_version: None,
                        size: None,
                    }
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(tools)
}

#[tauri::command]
pub async fn npm_info(name: String, env_path: String) -> Result<CliTool, AppError> {
    let npm = npm_bin(&env_path)?;
    let out = run_command_sync(&npm, &["info", &name, "--json"], &env_path)?;

    if out.exit_code != 0 || out.stdout.trim().is_empty() {
        return Err(AppError::Command(format!("npm info failed for {}", name)));
    }

    let json: serde_json::Value =
        serde_json::from_str(&out.stdout).map_err(|e| AppError::Parse(e.to_string()))?;

    Ok(CliTool {
        name: json["name"].as_str().unwrap_or(&name).to_string(),
        version: json["version"].as_str().unwrap_or("").to_string(),
        source: PackageSource::Npm,
        install_path: None,
        description: json["description"].as_str().map(String::from),
        homepage: json["homepage"].as_str().map(String::from),
        outdated: None,
        latest_version: None,
        size: None,
    })
}

#[tauri::command]
pub async fn npm_search(query: String, env_path: String) -> Result<Vec<CliTool>, AppError> {
    let npm = npm_bin(&env_path)?;
    let out = run_command_sync(&npm, &["search", &query, "--json"], &env_path)?;

    let json: serde_json::Value =
        serde_json::from_str(&out.stdout).map_err(|e| AppError::Parse(e.to_string()))?;

    let tools = json
        .as_array()
        .map(|arr| {
            arr.iter()
                .take(30)
                .map(|item| CliTool {
                    name: item["name"].as_str().unwrap_or("").to_string(),
                    version: item["version"].as_str().unwrap_or("").to_string(),
                    source: PackageSource::Npm,
                    install_path: None,
                    description: item["description"].as_str().map(String::from),
                    homepage: None,
                    outdated: None,
                    latest_version: None,
                    size: None,
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(tools)
}
