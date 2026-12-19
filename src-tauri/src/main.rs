#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::time::Duration;
#[tauri::command]
async fn download(source: String, client: tauri::State<'_, reqwest::Client>) -> Result<String, String> {
    let url = reqwest::Url::parse(&source).map_err(|e| e.to_string())?;
    let allowed = match url.host_str() {
        Some("json.tarkov.dev") => true,
        Some("assets.tarkov.dev") => url.path().starts_with("/maps/svg/") && url.path().ends_with(".svg"),
        Some("raw.githubusercontent.com") => matches!(url.path(),
            "/the-hideout/tarkov-dev/main/src/data/maps.json" |
            "/szepiz/tarkov-quest-data/main/api/maps.json"),
        _ => false
    };
    if !allowed || url.scheme() != "https" || url.port().is_some() || !url.username().is_empty() || url.password().is_some() {
        return Err("Unsupported source".into());
    }
    let mut result = client.get(url).send().await.and_then(|r| r.error_for_status()).map_err(|e| e.to_string())?;
    let mut data = Vec::new();
    while let Some(chunk) = result.chunk().await.map_err(|e| e.to_string())? {
        if data.len() + chunk.len() > 64 * 1024 * 1024 { return Err("Download too large".into()); }
        data.extend_from_slice(&chunk);
    }
    String::from_utf8(data).map_err(|e| e.to_string())
}
fn main() {
    let client = reqwest::Client::builder().timeout(Duration::from_secs(50))
        .redirect(reqwest::redirect::Policy::none()).user_agent("EFT-Raid-Planner/0.1").build().expect("HTTP client");
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .manage(client)
        .invoke_handler(tauri::generate_handler![download])
        .run(tauri::generate_context!()).expect("EFT Raid Planner");
}
