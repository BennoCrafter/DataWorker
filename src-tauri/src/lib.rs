//! Tauri commands — the backend half of the contract in src/lib/native.ts.
mod backup;
mod csv;
mod library;
mod menu;

use library::{Field, Library, LibraryPatch, LibrarySummary, Record, Res, Store};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::Path;
use tauri::{AppHandle, Manager, State};

type Values = BTreeMap<String, String>;

#[tauri::command]
fn app_info(app: AppHandle, store: State<Store>) -> Value {
    json!({ "version": app.package_info().version.to_string(), "dataDir": store.root() })
}

#[tauri::command] fn list_libraries(store: State<Store>) -> Res<Vec<LibrarySummary>> { store.list() }
#[tauri::command] fn get_library(store: State<Store>, id: String) -> Res<Library> { store.get(&id) }
#[tauri::command] fn create_library(store: State<Store>, name: String, icon: String, fields: Vec<Field>) -> Res<Library> { store.create(&name, &icon, fields, vec![]) }
#[tauri::command] fn update_library(store: State<Store>, id: String, patch: LibraryPatch) -> Res<Library> { store.update(&id, patch) }
#[tauri::command] fn delete_library(store: State<Store>, id: String) -> Res<()> { store.delete(&id) }
#[tauri::command] fn restore_library(store: State<Store>, id: String) -> Res<LibrarySummary> { store.restore(&id) }
#[tauri::command] fn create_record(store: State<Store>, library_id: String, values: Values) -> Res<Record> { store.create_record(&library_id, values) }
#[tauri::command] fn update_record(store: State<Store>, library_id: String, record_id: String, values: Values) -> Res<Record> { store.update_record(&library_id, &record_id, values) }
#[tauri::command] fn delete_record(store: State<Store>, library_id: String, record_id: String) -> Res<Record> { store.delete_record(&library_id, &record_id) }
#[tauri::command] fn restore_record(store: State<Store>, library_id: String, record: Record, index: usize) -> Res<()> { store.restore_record(&library_id, record, index) }
#[tauri::command] fn add_attachment(store: State<Store>, library_id: String, source_path: String) -> Res<String> { store.add_attachment(&library_id, Path::new(&source_path)) }

#[tauri::command]
fn import_csv(store: State<Store>, path: String) -> Res<Library> {
    let path = Path::new(&path);
    // lossy like the old importer: a stray non-UTF-8 byte shouldn't block the whole import
    let text = String::from_utf8_lossy(&std::fs::read(path).map_err(|e| e.to_string())?).into_owned();
    let name = path.file_stem().map_or("Import".into(), |s| s.to_string_lossy().into_owned());
    let (fields, records) = csv::import(&text);
    store.create(&name, "layout-grid", fields, records)
}

#[tauri::command]
fn export_csv(store: State<Store>, library_id: String, path: String) -> Res<()> {
    let library = store.get(&library_id)?;
    std::fs::write(path, csv::export(&library.fields, &library.records)).map_err(|e| e.to_string())
}

#[tauri::command] fn backup_now(store: State<Store>, keep: usize) -> Res<String> { backup::create(&store, keep) }
#[tauri::command] fn backup_if_due(store: State<Store>, interval_days: u64, keep: usize) -> Res<Option<String>> { backup::if_due(&store, interval_days, keep) }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            app.manage(Store::new(app.path().app_data_dir()?));
            app.set_menu(menu::build(app.handle())?)?;
            app.on_menu_event(menu::handle);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info, list_libraries, get_library, create_library, update_library, delete_library, restore_library,
            create_record, update_record, delete_record, restore_record, add_attachment, import_csv, export_csv,
            backup_now, backup_if_due
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
