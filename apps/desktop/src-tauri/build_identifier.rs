// Shared by build.rs and the crate's tests.

/// The app identifier of this build: the overlay's (`TAURI_CONFIG`, set by `tauri build
/// --config`) when it names one, otherwise tauri.conf.json's. Tauri merges them the same way.
pub fn identifier(conf: &str, overlay: Option<&str>) -> Result<String, String> {
    let read = |text: &str, what: &str| -> Result<Option<String>, String> {
        let v: serde_json::Value =
            serde_json::from_str(text).map_err(|e| format!("{what} is not JSON: {e}"))?;
        match v.get("identifier") {
            None => Ok(None),
            Some(serde_json::Value::String(s)) if !s.is_empty() => Ok(Some(s.clone())),
            Some(_) => Err(format!("{what}: identifier is not a name")),
        }
    };
    if let Some(id) = overlay
        .map(|o| read(o, "TAURI_CONFIG"))
        .transpose()?
        .flatten()
    {
        return Ok(id);
    }
    read(conf, "tauri.conf.json")?.ok_or_else(|| "tauri.conf.json has no identifier".into())
}
