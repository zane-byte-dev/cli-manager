use serde::Serialize;
use std::io::{BufRead, BufReader, Read};
use std::process::{Command, Stdio};
use std::time::Duration;
use tauri::ipc::Channel;

use crate::models::AppError;

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase", tag = "event", content = "data")]
pub enum StreamEvent {
    Stdout { line: String },
    Stderr { line: String },
    Done { exit_code: i32 },
    #[allow(dead_code)]
    Error { message: String },
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandOutput {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
}

/// App 启动时调用一次，通过 login shell 获取用户完整 PATH
/// 使用 -l -i 同时加载 .zprofile 和 .zshrc，确保 curl 安装的工具路径也被包含
#[tauri::command]
pub async fn get_login_shell_path() -> Result<String, AppError> {
    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string());
    let output = Command::new(&shell)
        .args(["-l", "-i", "-c", "echo $PATH"])
        .stderr(Stdio::null()) // 抑制交互式 shell 可能产生的提示符输出
        .output()?;

    let path = String::from_utf8_lossy(&output.stdout).trim().to_string();

    // 确保包含常用路径（涵盖 curl 安装工具的常见位置）
    let extras = [
        "/opt/homebrew/bin",
        "/opt/homebrew/sbin",
        "/usr/local/bin",
        "/usr/local/sbin",
        "/usr/bin",
        "/bin",
        "/usr/sbin",
        "/sbin",
    ];

    let mut parts: Vec<String> = path.split(':').map(String::from).collect();
    for extra in extras {
        if !parts.iter().any(|p| p == extra) {
            parts.push(extra.to_string());
        }
    }

    // 追加 ~/.cargo/bin 和 ~/.local/bin（curl 安装工具常用位置）
    if let Ok(home) = std::env::var("HOME") {
        for extra_home in ["/.cargo/bin", "/.local/bin"] {
            let p = format!("{}{}", home, extra_home);
            if !parts.iter().any(|x| x == &p) {
                parts.push(p);
            }
        }
    }

    Ok(parts.join(":"))
}

/// 尝试获取 CLI 工具的版本字符串（依次尝试 --version / version / -V）
#[tauri::command]
pub async fn get_cli_version(name: String, env_path: String) -> Result<String, AppError> {
    let program = env_path
        .split(':')
        .map(|dir| format!("{}/{}", dir, name))
        .find(|p| std::path::Path::new(p).exists())
        .unwrap_or_else(|| name.clone());

    for args in [&["--version"][..], &["version"][..], &["-V"][..]] {
        if let Ok(out) = run_command_sync(&program, args, &env_path) {
            let line = if !out.stdout.trim().is_empty() {
                out.stdout.lines().next().unwrap_or("").trim().to_string()
            } else if !out.stderr.trim().is_empty() {
                out.stderr.lines().next().unwrap_or("").trim().to_string()
            } else {
                String::new()
            };
            if !line.is_empty() {
                return Ok(line);
            }
        }
    }
    Ok(String::new())
}

/// 运行命令，返回完整输出（用于快速命令）
pub fn run_command_sync(
    program: &str,
    args: &[&str],
    env_path: &str,
) -> Result<CommandOutput, AppError> {
    let output = Command::new(program)
        .args(args)
        .env("PATH", env_path)
        .output()?;

    Ok(CommandOutput {
        stdout: String::from_utf8_lossy(&output.stdout).to_string(),
        stderr: String::from_utf8_lossy(&output.stderr).to_string(),
        exit_code: output.status.code().unwrap_or(-1),
    })
}

/// 带超时的同步命令执行（防止某些 CLI 工具 hang 住）
fn run_command_with_timeout(
    program: &str,
    args: &[&str],
    env_path: &str,
    timeout: Duration,
) -> Result<CommandOutput, AppError> {
    let mut child = Command::new(program)
        .args(args)
        .env("PATH", env_path)
        .stdin(Stdio::null()) // 防止程序等待 stdin 输入
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()?;

    let start = std::time::Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                let stdout = child.stdout.take().map(|s| {
                    let mut buf = String::new();
                    BufReader::new(s).read_to_string(&mut buf).ok();
                    buf
                }).unwrap_or_default();
                let stderr = child.stderr.take().map(|s| {
                    let mut buf = String::new();
                    BufReader::new(s).read_to_string(&mut buf).ok();
                    buf
                }).unwrap_or_default();
                return Ok(CommandOutput {
                    stdout,
                    stderr,
                    exit_code: status.code().unwrap_or(-1),
                });
            }
            Ok(None) => {
                if start.elapsed() > timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(AppError::Command(format!(
                        "{} {} timed out after {}s",
                        program,
                        args.join(" "),
                        timeout.as_secs()
                    )));
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(e) => return Err(AppError::Command(e.to_string())),
        }
    }
}

/// 获取 CLI 工具的 --help 输出
#[tauri::command]
pub async fn get_cli_help(name: String, env_path: String) -> Result<String, AppError> {
    // 尝试找到可执行文件的完整路径
    let program = env_path
        .split(':')
        .map(|dir| format!("{}/{}", dir, name))
        .find(|p| std::path::Path::new(p).exists())
        .unwrap_or_else(|| name.clone());

    let timeout = Duration::from_secs(5);

    // 先尝试 --help，失败再尝试 -h
    let output = run_command_with_timeout(&program, &["--help"], &env_path, timeout);
    match output {
        Ok(ref out) if out.exit_code == 0 && !out.stdout.trim().is_empty() => {
            return Ok(out.stdout.clone());
        }
        Ok(ref out) if !out.stderr.trim().is_empty() => {
            // 有些工具把 help 输出到 stderr
            return Ok(out.stderr.clone());
        }
        _ => {}
    }

    let output2 = run_command_with_timeout(&program, &["-h"], &env_path, timeout);
    match output2 {
        Ok(ref out) if !out.stdout.trim().is_empty() => Ok(out.stdout.clone()),
        Ok(ref out) if !out.stderr.trim().is_empty() => Ok(out.stderr.clone()),
        _ => Ok(String::new()),
    }
}

/// 流式执行命令，通过 Channel 把 stdout/stderr 逐行推送到前端（用于 install/uninstall 等长命令）
#[tauri::command]
pub async fn run_command_streaming(
    program: String,
    args: Vec<String>,
    env_path: String,
    on_event: Channel<StreamEvent>,
) -> Result<(), AppError> {
    let mut child = Command::new(&program)
        .args(&args)
        .env("PATH", &env_path)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()?;

    let stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();

    let on_event_stdout = on_event.clone();
    let on_event_stderr = on_event.clone();

    let stdout_thread = std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().flatten() {
            let _ = on_event_stdout.send(StreamEvent::Stdout { line });
        }
    });

    let stderr_thread = std::thread::spawn(move || {
        for line in BufReader::new(stderr).lines().flatten() {
            let _ = on_event_stderr.send(StreamEvent::Stderr { line });
        }
    });

    stdout_thread.join().ok();
    stderr_thread.join().ok();

    let status = child.wait()?;
    let exit_code = status.code().unwrap_or(-1);
    let _ = on_event.send(StreamEvent::Done { exit_code });

    Ok(())
}
