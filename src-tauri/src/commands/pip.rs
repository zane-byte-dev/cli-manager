use crate::commands::shell::run_command_sync;
use crate::models::{AppError, CliTool, PackageSource};

fn pip_bin(env_path: &str) -> Result<String, AppError> {
    for dir in env_path.split(':') {
        for name in ["pip3", "pip"] {
            let p = format!("{}/{}", dir, name);
            if std::path::Path::new(&p).exists() {
                return Ok(p);
            }
        }
    }
    Err(AppError::Command("pip3 not found in PATH".to_string()))
}

#[tauri::command]
pub async fn pip_is_available(env_path: String) -> bool {
    pip_bin(&env_path).is_ok()
}

#[tauri::command]
pub async fn pip_list_installed(env_path: String) -> Result<Vec<CliTool>, AppError> {
    let pip = pip_bin(&env_path)?;
    let out = run_command_sync(&pip, &["list", "--format=json"], &env_path)?;

    let json: serde_json::Value =
        serde_json::from_str(&out.stdout).map_err(|e| AppError::Parse(e.to_string()))?;

    let tools = json
        .as_array()
        .map(|arr| {
            arr.iter()
                .map(|item| CliTool {
                    name: item["name"].as_str().unwrap_or("").to_string(),
                    version: item["version"].as_str().unwrap_or("").to_string(),
                    source: PackageSource::Pip,
                    install_path: None,
                    description: None,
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

#[tauri::command]
pub async fn pip_info(name: String, env_path: String) -> Result<CliTool, AppError> {
    let pip = pip_bin(&env_path)?;
    let out = run_command_sync(&pip, &["show", &name], &env_path)?;

    if out.exit_code != 0 {
        return Err(AppError::Command(format!("pip show failed for {}", name)));
    }

    // pip show 输出格式: "Key: Value\n..."
    let mut tool = CliTool {
        name: name.clone(),
        version: String::new(),
        source: PackageSource::Pip,
        install_path: None,
        description: None,
        homepage: None,
        outdated: None,
        latest_version: None,
        size: None,
    };

    for line in out.stdout.lines() {
        if let Some((key, value)) = line.split_once(": ") {
            match key.trim() {
                "Name" => tool.name = value.trim().to_string(),
                "Version" => tool.version = value.trim().to_string(),
                "Summary" => tool.description = Some(value.trim().to_string()),
                "Home-page" => {
                    if value.trim() != "UNKNOWN" {
                        tool.homepage = Some(value.trim().to_string())
                    }
                }
                "Location" => tool.install_path = Some(value.trim().to_string()),
                _ => {}
            }
        }
    }

    Ok(tool)
}

#[tauri::command]
pub async fn pip_outdated(env_path: String) -> Result<Vec<CliTool>, AppError> {
    let pip = pip_bin(&env_path)?;
    let out = run_command_sync(&pip, &["list", "--outdated", "--format=json"], &env_path)?;

    let json: serde_json::Value =
        serde_json::from_str(&out.stdout).map_err(|e| AppError::Parse(e.to_string()))?;

    let tools = json
        .as_array()
        .map(|arr| {
            arr.iter()
                .map(|item| CliTool {
                    name: item["name"].as_str().unwrap_or("").to_string(),
                    version: item["version"].as_str().unwrap_or("").to_string(),
                    source: PackageSource::Pip,
                    install_path: None,
                    description: None,
                    homepage: None,
                    outdated: Some(true),
                    latest_version: item["latest_version"].as_str().map(String::from),
                    size: None,
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(tools)
}

#[tauri::command]
pub async fn pip_search(query: String, env_path: String) -> Result<Vec<CliTool>, AppError> {
    let pip = pip_bin(&env_path)?;
    // pip search 已被 PyPI 禁用，改用 index versions 检查单个包是否存在
    let out = run_command_sync(&pip, &["index", "versions", &query], &env_path)?;

    if out.exit_code != 0 {
        return Ok(vec![]);
    }

    // 输出格式: "query (X.Y.Z)\nAvailable versions: ..."
    let name = query.clone();
    let version = out
        .stdout
        .lines()
        .next()
        .and_then(|line| {
            // "name (version)"
            let start = line.find('(')?;
            let end = line.find(')')?;
            Some(line[start + 1..end].to_string())
        })
        .unwrap_or_default();

    if version.is_empty() {
        return Ok(vec![]);
    }

    Ok(vec![CliTool {
        name,
        version,
        source: PackageSource::Pip,
        install_path: None,
        description: None,
        homepage: None,
        outdated: None,
        latest_version: None,
        size: None,
    }])
}
