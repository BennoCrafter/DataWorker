//! Native menu bar. Custom items are forwarded to the UI as a `menu` event whose payload is the
//! item id (the MenuCommand values in src/lib/native.ts); Help opens the README directly.

use tauri::menu::{IsMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Runtime};
use tauri_plugin_opener::OpenerExt;

const COMMANDS: [&str; 7] = ["new-library", "new-record", "import-csv", "export-csv", "settings", "check-updates", "find"];
const HELP_URL: &str = "https://github.com/BennoCrafter/DataWorker#readme";

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let item = |id: &str, label: &str, accel: Option<&str>| MenuItem::with_id(app, id, label, true, accel);
    let sep = || PredefinedMenuItem::separator(app);
    let settings = item("settings", "Settings…", Some("CmdOrCtrl+,"))?;
    let updates = item("check-updates", "Check for Updates…", None)?;

    let mut file: Vec<Box<dyn IsMenuItem<R>>> = vec![
        Box::new(item("new-library", "New Library…", Some("CmdOrCtrl+Shift+N"))?),
        Box::new(item("new-record", "New Record", Some("CmdOrCtrl+N"))?),
        Box::new(sep()?),
        Box::new(item("import-csv", "Import CSV…", Some("CmdOrCtrl+I"))?),
        Box::new(item("export-csv", "Export CSV…", Some("CmdOrCtrl+Shift+E"))?),
    ];
    let mut help: Vec<Box<dyn IsMenuItem<R>>> = vec![Box::new(item("help", "DataWorker Help", None)?)];
    let mut menus: Vec<Submenu<R>> = vec![];

    if cfg!(target_os = "macos") {
        menus.push(Submenu::with_items(app, "DataWorker", true, &[
            &PredefinedMenuItem::about(app, Some("About DataWorker"), None)?,
            &sep()?,
            &settings,
            &updates,
            &sep()?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &sep()?,
            &PredefinedMenuItem::quit(app, None)?,
        ])?);
    } else {
        file.push(Box::new(sep()?));
        file.push(Box::new(settings));
        file.push(Box::new(updates));
        file.push(Box::new(sep()?));
        file.push(Box::new(PredefinedMenuItem::quit(app, None)?));
        help.push(Box::new(PredefinedMenuItem::about(app, Some("About DataWorker"), None)?));
    }

    menus.push(Submenu::with_items(app, "File", true, &refs(&file))?);
    menus.push(Submenu::with_items(app, "Edit", true, &[
        &PredefinedMenuItem::undo(app, None)?,
        &PredefinedMenuItem::redo(app, None)?,
        &sep()?,
        &PredefinedMenuItem::cut(app, None)?,
        &PredefinedMenuItem::copy(app, None)?,
        &PredefinedMenuItem::paste(app, None)?,
        &PredefinedMenuItem::select_all(app, None)?,
        &sep()?,
        &item("find", "Find", Some("CmdOrCtrl+F"))?,
    ])?);
    // fullscreen/zoom are macOS-only predefined items
    if cfg!(target_os = "macos") {
        menus.push(Submenu::with_items(app, "View", true, &[&PredefinedMenuItem::fullscreen(app, None)?])?);
        menus.push(Submenu::with_items(app, "Window", true, &[&PredefinedMenuItem::minimize(app, None)?, &PredefinedMenuItem::maximize(app, None)?])?);
    } else {
        menus.push(Submenu::with_items(app, "Window", true, &[&PredefinedMenuItem::minimize(app, None)?])?);
    }
    menus.push(Submenu::with_items(app, "Help", true, &refs(&help))?);

    let menu_refs: Vec<&dyn IsMenuItem<R>> = menus.iter().map(|m| m as &dyn IsMenuItem<R>).collect();
    Menu::with_items(app, &menu_refs)
}

fn refs<R: Runtime>(items: &[Box<dyn IsMenuItem<R>>]) -> Vec<&dyn IsMenuItem<R>> {
    items.iter().map(|b| b.as_ref()).collect()
}

pub fn handle<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    let id = event.id().as_ref();
    if id == "help" {
        if let Err(e) = app.opener().open_url(HELP_URL, None::<&str>) {
            eprintln!("opening help failed: {e}");
        }
    } else if COMMANDS.contains(&id) {
        let _ = app.emit("menu", id);
    }
}
