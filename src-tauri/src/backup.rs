//! Automatic backups: every few days all libraries (with their attachments) are zipped into
//! <dataDir>/backups/, keeping only the newest few.
use crate::library::{Res, Store};
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};
use zip::write::SimpleFileOptions;

const PREFIX: &str = "DataWorker-";

fn err(e: impl ToString) -> String {
    e.to_string()
}

pub fn dir(store: &Store) -> PathBuf {
    store.root().join("backups")
}

/// Oldest first: the timestamp in the name sorts chronologically.
fn existing(dir: &Path) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|e| e == "zip") && p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(PREFIX)))
        .collect();
    files.sort();
    files
}

/// Zips the libraries folder now, then deletes all but the newest `keep` backups. Returns the new file's path.
pub fn create(store: &Store, keep: usize) -> Res<String> {
    let dir = dir(store);
    fs::create_dir_all(&dir).map_err(err)?;
    let name = format!("{PREFIX}{}.zip", chrono::Local::now().format("%Y-%m-%d_%H-%M-%S"));
    let target = dir.join(&name);
    let tmp = dir.join(format!(".{name}.tmp"));
    {
        // no edits while we copy, so the backup is one consistent snapshot
        let _guard = store.guard();
        let mut zip = zip::ZipWriter::new(File::create(&tmp).map_err(err)?);
        add_dir(&mut zip, &store.root().join("libraries"), "libraries").map_err(err)?;
        zip.finish().map_err(err)?.sync_all().map_err(err)?;
    }
    fs::rename(&tmp, &target).map_err(err)?;
    prune(&dir, keep.max(1));
    Ok(target.to_string_lossy().into_owned())
}

fn add_dir(zip: &mut zip::ZipWriter<File>, dir: &Path, prefix: &str) -> io::Result<()> {
    let Ok(entries) = fs::read_dir(dir) else { return Ok(()) }; // no libraries yet
    for entry in entries {
        let entry = entry?;
        let path = entry.path();
        let name = format!("{prefix}/{}", entry.file_name().to_string_lossy());
        if entry.file_type()?.is_dir() {
            add_dir(zip, &path, &name)?;
        } else if !name.ends_with(".tmp") {
            zip.start_file(name, SimpleFileOptions::default())?;
            zip.write_all(&fs::read(&path)?)?;
        }
    }
    Ok(())
}

fn prune(dir: &Path, keep: usize) {
    let files = existing(dir);
    for old in files.iter().take(files.len().saturating_sub(keep)) {
        let _ = fs::remove_file(old);
    }
}

/// Makes a backup when the newest one is older than `interval_days` (or there is none). Returns its path if one was made.
pub fn if_due(store: &Store, interval_days: u64, keep: usize) -> Res<Option<String>> {
    let newest = existing(&dir(store)).last().and_then(|p| p.metadata().ok()?.modified().ok());
    let due = newest.is_none_or(|t| SystemTime::now().duration_since(t).unwrap_or_default() >= Duration::from_secs(interval_days.max(1) * 86_400));
    if due { create(store, keep).map(Some) } else { Ok(None) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zips_libraries_and_keeps_newest() {
        let root = std::env::temp_dir().join(format!("dw-backup-{}", crate::library::new_id()));
        fs::create_dir_all(root.join("libraries/a/attachments")).unwrap();
        fs::write(root.join("libraries/a/library.json"), "{}").unwrap();
        fs::write(root.join("libraries/a/attachments/x.png"), [1, 2, 3]).unwrap();
        let store = Store::new(root.clone());

        let first = create(&store, 2).unwrap();
        let names: Vec<String> = zip::ZipArchive::new(File::open(&first).unwrap()).unwrap().file_names().map(String::from).collect();
        assert!(names.contains(&"libraries/a/library.json".into()) && names.contains(&"libraries/a/attachments/x.png".into()));

        assert!(if_due(&store, 7, 2).unwrap().is_none(), "fresh backup: not due");
        for i in 0..3 { fs::write(dir(&store).join(format!("{PREFIX}2000-01-0{i}_00-00-00.zip")), "").unwrap(); }
        prune(&dir(&store), 2);
        let left = existing(&dir(&store));
        assert_eq!(left.len(), 2);
        assert!(left.iter().any(|p| p == Path::new(&first)), "newest survives");
        fs::remove_dir_all(root).unwrap();
    }
}
