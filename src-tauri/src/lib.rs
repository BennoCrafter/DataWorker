// Command stubs matching src/lib/native.ts — implemented by the backend agent.
use serde_json::Value;

type Res<T> = Result<T, String>;
fn todo<T>() -> Res<T> { Err("not implemented".into()) }

#[tauri::command] fn app_info() -> Res<Value> { todo() }
#[tauri::command] fn list_libraries() -> Res<Value> { todo() }
#[tauri::command] fn get_library(id: String) -> Res<Value> { let _ = id; todo() }
#[tauri::command] fn create_library(name: String, icon: String, fields: Value) -> Res<Value> { let _ = (name, icon, fields); todo() }
#[tauri::command] fn update_library(id: String, patch: Value) -> Res<Value> { let _ = (id, patch); todo() }
#[tauri::command] fn delete_library(id: String) -> Res<()> { let _ = id; todo() }
#[tauri::command] fn restore_library(id: String) -> Res<Value> { let _ = id; todo() }
#[tauri::command] fn create_record(library_id: String, values: Value) -> Res<Value> { let _ = (library_id, values); todo() }
#[tauri::command] fn update_record(library_id: String, record_id: String, values: Value) -> Res<Value> { let _ = (library_id, record_id, values); todo() }
#[tauri::command] fn delete_record(library_id: String, record_id: String) -> Res<Value> { let _ = (library_id, record_id); todo() }
#[tauri::command] fn restore_record(library_id: String, record: Value, index: usize) -> Res<()> { let _ = (library_id, record, index); todo() }
#[tauri::command] fn add_attachment(library_id: String, source_path: String) -> Res<String> { let _ = (library_id, source_path); todo() }
#[tauri::command] fn import_csv(path: String) -> Res<Value> { let _ = path; todo() }
#[tauri::command] fn export_csv(library_id: String, path: String) -> Res<()> { let _ = (library_id, path); todo() }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            app_info, list_libraries, get_library, create_library, update_library, delete_library, restore_library,
            create_record, update_record, delete_record, restore_record, add_attachment, import_csv, export_csv
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
