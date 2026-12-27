pub mod commands;
pub mod db;
pub mod downloads;
pub mod musicbrainz;
#[cfg(test)]
mod test_rng;
pub mod wfmu;

use std::{
    collections::{HashMap, HashSet},
    sync::{Mutex, MutexGuard},
    time::Instant,
};
use tauri::Manager;

pub struct AppState {
    pub db: Mutex<db::Db>,
    pub fetcher: wfmu::Fetcher,
    /// Episode ids currently being written. Prevents two UI actions from sharing a .part file.
    pub active_downloads: Mutex<HashSet<i64>>,
    pub live_schedule_cache:
        tokio::sync::Mutex<HashMap<String, (Instant, Vec<wfmu::ParsedLiveProgram>)>>,
    /// Last MusicBrainz request, for its one-request-per-second limit.
    pub musicbrainz_gate: tokio::sync::Mutex<Option<Instant>>,
}

impl AppState {
    pub fn db(&self) -> Result<MutexGuard<'_, db::Db>, String> {
        self.db
            .lock()
            .map_err(|_| "database lock poisoned".to_string())
    }
}

/// Deletes the WebView2 HTTP disk cache on startup. Its contents are only ever streamed
/// WFMU audio and the app's own bundled assets; user prefs live in localStorage and the
/// library lives in `library.db`, both a sibling subtree left untouched here. Runs before
/// the Tauri builder creates the webview, while nothing holds the files open, and never
/// fails the launch.
#[cfg(windows)]
fn purge_webview_http_cache() {
    let Some(local) = std::env::var_os("LOCALAPPDATA") else {
        return;
    };
    // Keep the identifier in sync with `identifier` in tauri.conf.json.
    let profile = std::path::Path::new(&local)
        .join("org.archiplayer.app")
        .join("EBWebView")
        .join("Default");
    if !profile.is_dir() {
        return; // first run, or the data dir was relocated: nothing to clear
    }
    let cache = profile.join("Cache");
    if let Err(e) = std::fs::remove_dir_all(&cache) {
        if e.kind() != std::io::ErrorKind::NotFound {
            eprintln!("archiplayer: could not clear webview cache: {e}");
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    purge_webview_http_cache();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // Keyboard shortcuts that reach outside the window. Registration itself is
            // driven from the frontend, which owns the bindings; this only makes the
            // plugin available. Desktop only, like the plugin.
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_global_shortcut::Builder::new().build())?;
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let database = db::Db::open(&data_dir.join("library.db"))?;
            database.fail_interrupted_downloads()?;
            // Re-grant asset access to a persisted custom download folder. Tauri does not
            // persist the dialog's runtime scope grant across restarts, so without this,
            // downloads saved outside $APPDATA/downloads stop playing after a relaunch.
            if let Ok(Some(dir)) = database.get_setting("download_dir") {
                if !dir.trim().is_empty() {
                    let _ = app.asset_protocol_scope().allow_directory(&dir, true);
                }
            }
            app.manage(AppState {
                db: Mutex::new(database),
                fetcher: wfmu::Fetcher::new(),
                active_downloads: Mutex::new(HashSet::new()),
                live_schedule_cache: tokio::sync::Mutex::new(HashMap::new()),
                musicbrainz_gate: tokio::sync::Mutex::new(None),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_catalog,
            commands::get_show,
            commands::get_playlist,
            commands::get_live_status,
            commands::get_live_page,
            commands::resolve_audio,
            commands::get_episode,
            commands::save_moment,
            commands::name_moment,
            commands::toggle_favourite,
            commands::list_favourites,
            commands::search,
            commands::lookup_track_length,
            commands::set_track_end,
            commands::set_track_start,
            commands::set_track_range,
            commands::relink_live_favourites,
            commands::record_listen,
            commands::get_stats,
            commands::get_era_stats,
            commands::list_downloads,
            commands::delete_download,
            commands::export_csv,
            commands::get_download_dir,
            commands::set_download_dir,
            downloads::download_episode,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
