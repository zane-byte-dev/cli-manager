use crate::models::{AppError, CliTool, PackageSource};

/// 扫描 PATH 中所有目录的可执行文件，排除已知包管理器管理的工具
#[tauri::command]
pub async fn scan_path_executables(
    env_path: String,
    known_names: Vec<String>,
) -> Result<Vec<CliTool>, AppError> {
    let known: std::collections::HashSet<String> = known_names.into_iter().collect();
    let mut tools = Vec::new();
    let mut seen_names: std::collections::HashSet<String> = std::collections::HashSet::new();

    for dir in env_path.split(':') {
        if dir.is_empty() {
            continue;
        }
        let dir_path = std::path::Path::new(dir);
        let entries = match std::fs::read_dir(dir_path) {
            Ok(e) => e,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                continue;
            }
            // 检查可执行权限
            use std::os::unix::fs::PermissionsExt;
            let meta = match path.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            if meta.permissions().mode() & 0o111 == 0 {
                continue;
            }

            let name = match path.file_name().and_then(|n| n.to_str()) {
                Some(n) => n.to_string(),
                None => continue,
            };

            // 跳过已被包管理器识别的工具和重复项
            if known.contains(&name) || seen_names.contains(&name) {
                continue;
            }
            seen_names.insert(name.clone());

            let size = Some(meta.len());
            let full_path = path.to_string_lossy().to_string();

            tools.push(CliTool {
                name,
                version: String::new(),
                source: PackageSource::System,
                install_path: Some(full_path),
                description: None,
                homepage: None,
                outdated: None,
                latest_version: None,
                size,
            });
        }
    }

    // 按名称排序
    tools.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(tools)
}
