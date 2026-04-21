mod commands;
mod models;

use commands::{
    brew::{brew_info, brew_is_available, brew_list_installed, brew_outdated, brew_search},
    cargo_cmd::{cargo_is_available, cargo_list_installed, cargo_search},
    monitor::{
        monitor_clear_log, monitor_get_log, monitor_install, monitor_is_installed,
        monitor_uninstall,
    },
    npm::{npm_info, npm_is_available, npm_list_installed, npm_search},
    path_scan::scan_path_executables,
    pip::{pip_info, pip_is_available, pip_list_installed, pip_outdated, pip_search},
    shell::{get_cli_help, get_cli_version, get_login_shell_path, run_command_streaming},
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            // shell
            get_login_shell_path,
            get_cli_help,
            get_cli_version,
            run_command_streaming,
            // brew
            brew_is_available,
            brew_list_installed,
            brew_info,
            brew_search,
            brew_outdated,
            // npm
            npm_is_available,
            npm_list_installed,
            npm_info,
            npm_search,
            // pip
            pip_is_available,
            pip_list_installed,
            pip_info,
            pip_outdated,
            pip_search,
            // cargo
            cargo_is_available,
            cargo_list_installed,
            cargo_search,
            // path
            scan_path_executables,
            // monitor
            monitor_is_installed,
            monitor_install,
            monitor_uninstall,
            monitor_get_log,
            monitor_clear_log,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
