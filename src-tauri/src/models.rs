use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CliTool {
    pub name: String,
    pub version: String,
    pub source: PackageSource,
    pub install_path: Option<String>,
    pub description: Option<String>,
    pub homepage: Option<String>,
    pub outdated: Option<bool>,
    pub latest_version: Option<String>,
    pub size: Option<u64>,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum PackageSource {
    Homebrew,
    Npm,
    Pip,
    Cargo,
    System,
}

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("command failed: {0}")]
    Command(String),
    #[error(transparent)]
    Io(#[from] std::io::Error),
    #[error("parse error: {0}")]
    Parse(String),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::ser::Serializer,
    {
        serializer.serialize_str(self.to_string().as_ref())
    }
}
