//! The data model: libraries of user-defined fields holding records. One folder per library
//! under <dataDir>/libraries/<id>/ with a plain library.json (easy to back up or inspect by hand)
//! and an attachments/ folder. Deleted libraries move to <dataDir>/trash/<id>/ so they can be restored.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub type Res<T> = Result<T, String>;

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum FieldType {
    Text, Note, Number, Currency, Date, Boolean, Choice, Attachment, Rating, Url, Phone, Email,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ChoiceOption {
    pub label: String,
    pub color: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Field {
    #[serde(default)]
    pub key: String,
    pub label: String,
    #[serde(rename = "type")]
    pub kind: FieldType,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub options: Option<Vec<ChoiceOption>>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Record {
    pub id: String,
    pub values: BTreeMap<String, String>,
    pub created_at: String,
    pub updated_at: String,
}

fn empty_object() -> Value {
    Value::Object(Default::default())
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub fields: Vec<Field>,
    pub records: Vec<Record>,
    // UI-owned; stored verbatim, missing in files written by older versions
    #[serde(default = "empty_object")]
    pub layout: Value,
    #[serde(default)]
    pub views: Vec<Value>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LibrarySummary {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub fields: Vec<Field>,
    pub record_count: usize,
    pub created_at: String,
    pub updated_at: String,
}

impl From<Library> for LibrarySummary {
    fn from(l: Library) -> Self {
        Self { record_count: l.records.len(), id: l.id, name: l.name, icon: l.icon, fields: l.fields, created_at: l.created_at, updated_at: l.updated_at }
    }
}

#[derive(Deserialize, Default, Debug)]
pub struct LibraryPatch {
    pub name: Option<String>,
    pub icon: Option<String>,
    pub fields: Option<Vec<Field>>,
    pub layout: Option<Value>,
    pub views: Option<Vec<Value>>,
}

pub fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

pub fn check_id(id: &str) -> Res<()> {
    if !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') {
        Ok(())
    } else {
        Err(format!("invalid id: {id:?}"))
    }
}

pub fn slug_key(label: &str, used: &mut HashSet<String>) -> String {
    let mut base = String::new();
    for c in label.trim().to_lowercase().chars() {
        if c.is_ascii_lowercase() || c.is_ascii_digit() {
            base.push(c);
        } else if !base.ends_with('_') {
            base.push('_');
        }
    }
    let base = match base.trim_matches('_') {
        "" => "field".to_string(),
        b => b.to_string(),
    };
    let (mut key, mut n) = (base.clone(), 2);
    while used.contains(&key) {
        key = format!("{base}_{n}");
        n += 1;
    }
    used.insert(key.clone());
    key
}

/// Gives every field without a key one slugged from its label, unique among all keys.
pub fn fill_keys(fields: &mut [Field]) {
    let mut used: HashSet<String> = fields.iter().map(|f| f.key.clone()).filter(|k| !k.is_empty()).collect();
    for f in fields.iter_mut().filter(|f| f.key.is_empty()) {
        f.key = slug_key(&f.label, &mut used);
    }
}

const FILE: &str = "library.json";

pub struct Store {
    root: PathBuf,
    // serialises read-modify-write so two quick edits can't drop one another
    lock: Mutex<()>,
}

impl Store {
    pub fn new(root: PathBuf) -> Self {
        Self { root, lock: Mutex::new(()) }
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub(crate) fn guard(&self) -> std::sync::MutexGuard<'_, ()> {
        self.lock.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn lib_dir(&self, id: &str) -> Res<PathBuf> {
        check_id(id)?;
        Ok(self.root.join("libraries").join(id))
    }

    fn trash_dir(&self, id: &str) -> Res<PathBuf> {
        check_id(id)?;
        Ok(self.root.join("trash").join(id))
    }

    fn read(&self, id: &str) -> Res<Library> {
        let text = fs::read_to_string(self.lib_dir(id)?.join(FILE)).map_err(|e| match e.kind() {
            ErrorKind::NotFound => "library not found".to_string(),
            _ => err(e),
        })?;
        serde_json::from_str(&text).map_err(err)
    }

    // tmp file + fsync + rename, so a crash mid-write leaves the old file intact
    fn write(&self, library: &Library) -> Res<()> {
        let dir = self.lib_dir(&library.id)?;
        fs::create_dir_all(&dir).map_err(err)?;
        let mut buf = Vec::new();
        let mut ser = serde_json::Serializer::with_formatter(&mut buf, serde_json::ser::PrettyFormatter::with_indent(b"\t"));
        library.serialize(&mut ser).map_err(err)?;
        buf.push(b'\n');
        let tmp = dir.join(format!("{FILE}.tmp"));
        let mut file = fs::File::create(&tmp).map_err(err)?;
        file.write_all(&buf).and_then(|_| file.sync_all()).map_err(err)?;
        fs::rename(&tmp, dir.join(FILE)).map_err(err)
    }

    fn modify<T>(&self, id: &str, f: impl FnOnce(&mut Library, &str) -> Res<T>) -> Res<T> {
        let _g = self.guard();
        let mut library = self.read(id)?;
        let now = now();
        let out = f(&mut library, &now)?;
        library.updated_at = now;
        self.write(&library)?;
        Ok(out)
    }

    pub fn list(&self) -> Res<Vec<LibrarySummary>> {
        let _g = self.guard();
        let entries = match fs::read_dir(self.root.join("libraries")) {
            Ok(entries) => entries,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(vec![]),
            Err(e) => return Err(err(e)),
        };
        let mut out: Vec<LibrarySummary> = entries
            .flatten()
            .filter_map(|e| e.file_name().into_string().ok())
            .filter(|id| check_id(id).is_ok())
            // one unreadable file shouldn't hide every other library
            .filter_map(|id| self.read(&id).inspect_err(|e| eprintln!("skipping library {id}: {e}")).ok())
            .map(LibrarySummary::from)
            .collect();
        out.sort_by_key(|l| l.name.to_lowercase());
        Ok(out)
    }

    pub fn get(&self, id: &str) -> Res<Library> {
        let _g = self.guard();
        self.read(id)
    }

    pub fn create(&self, name: &str, icon: &str, mut fields: Vec<Field>, records: Vec<Record>) -> Res<Library> {
        fill_keys(&mut fields);
        let now = now();
        let library = Library {
            id: new_id(),
            name: match name.trim() { "" => "Untitled".into(), n => n.into() },
            icon: icon.into(),
            fields,
            records,
            layout: empty_object(),
            views: vec![],
            created_at: now.clone(),
            updated_at: now,
        };
        let _g = self.guard();
        self.write(&library)?;
        Ok(library)
    }

    pub fn update(&self, id: &str, patch: LibraryPatch) -> Res<Library> {
        self.modify(id, |lib, _| {
            if let Some(name) = patch.name.filter(|n| !n.trim().is_empty()) {
                lib.name = name.trim().into();
            }
            if let Some(icon) = patch.icon {
                lib.icon = icon;
            }
            if let Some(mut fields) = patch.fields {
                fill_keys(&mut fields);
                let kept: HashSet<&str> = fields.iter().map(|f| f.key.as_str()).collect();
                // drop values of removed fields so the file doesn't accumulate orphaned data
                for r in &mut lib.records {
                    r.values.retain(|k, _| kept.contains(k.as_str()));
                }
                lib.fields = fields;
            }
            if let Some(layout) = patch.layout {
                lib.layout = layout;
            }
            if let Some(views) = patch.views {
                lib.views = views;
            }
            Ok(())
        })?;
        self.get(id)
    }

    pub fn delete(&self, id: &str) -> Res<()> {
        let _g = self.guard();
        let (from, to) = (self.lib_dir(id)?, self.trash_dir(id)?);
        if !from.exists() {
            return Err("library not found".into());
        }
        if to.exists() {
            fs::remove_dir_all(&to).map_err(err)?;
        }
        fs::create_dir_all(self.root.join("trash")).map_err(err)?;
        fs::rename(from, to).map_err(err)
    }

    pub fn restore(&self, id: &str) -> Res<LibrarySummary> {
        let _g = self.guard();
        let (from, to) = (self.trash_dir(id)?, self.lib_dir(id)?);
        if to.exists() {
            return Err("library already exists".into());
        }
        fs::create_dir_all(self.root.join("libraries")).map_err(err)?;
        fs::rename(from, to).map_err(err)?;
        self.read(id).map(Into::into)
    }

    pub fn create_record(&self, library_id: &str, values: BTreeMap<String, String>) -> Res<Record> {
        self.modify(library_id, |lib, now| {
            let record = Record { id: new_id(), values, created_at: now.into(), updated_at: now.into() };
            lib.records.push(record.clone());
            Ok(record)
        })
    }

    pub fn update_record(&self, library_id: &str, record_id: &str, values: BTreeMap<String, String>) -> Res<Record> {
        self.modify(library_id, |lib, now| {
            let r = lib.records.iter_mut().find(|r| r.id == record_id).ok_or("record not found")?;
            r.values.extend(values);
            r.updated_at = now.into();
            Ok(r.clone())
        })
    }

    pub fn delete_record(&self, library_id: &str, record_id: &str) -> Res<Record> {
        self.modify(library_id, |lib, _| {
            let i = lib.records.iter().position(|r| r.id == record_id).ok_or("record not found")?;
            Ok(lib.records.remove(i))
        })
    }

    pub fn restore_record(&self, library_id: &str, record: Record, index: usize) -> Res<()> {
        self.modify(library_id, |lib, _| {
            if lib.records.iter().any(|r| r.id == record.id) {
                return Err("record already exists".into());
            }
            lib.records.insert(index.min(lib.records.len()), record);
            Ok(())
        })
    }

    pub fn add_attachment(&self, library_id: &str, source: &Path) -> Res<String> {
        let dir = self.lib_dir(library_id)?;
        if !dir.join(FILE).exists() {
            return Err("library not found".into());
        }
        // only a plain extension survives, so the stored name can never contain a path
        let ext = source
            .extension()
            .and_then(|e| e.to_str())
            .filter(|e| e.bytes().all(|b| b.is_ascii_alphanumeric()))
            .map(|e| format!(".{}", e.to_lowercase()))
            .unwrap_or_default();
        let name = format!("{}{ext}", new_id());
        let dir = dir.join("attachments");
        fs::create_dir_all(&dir).map_err(err)?;
        fs::copy(source, dir.join(&name)).map_err(err)?;
        Ok(name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs_keys_uniquely() {
        let mut used = HashSet::new();
        assert_eq!(slug_key("  Titel / Autor ", &mut used), "titel_autor");
        assert_eq!(slug_key("Titel-Autor", &mut used), "titel_autor_2");
        assert_eq!(slug_key("Größe", &mut used), "gr_e");
        assert_eq!(slug_key("!!!", &mut used), "field");
        assert_eq!(slug_key("", &mut used), "field_2");
    }

    #[test]
    fn fill_keys_keeps_existing() {
        let f = |key: &str, label: &str| Field { key: key.into(), label: label.into(), kind: FieldType::Text, options: None };
        let mut fields = vec![f("name", "X"), f("", "Name"), f("", "Name")];
        fill_keys(&mut fields);
        let keys: Vec<_> = fields.iter().map(|f| f.key.as_str()).collect();
        assert_eq!(keys, ["name", "name_2", "name_3"]);
    }

    #[test]
    fn validates_ids() {
        for ok in ["abc", "A-1_b", "0cf0059"] {
            assert!(check_id(ok).is_ok(), "{ok}");
        }
        for bad in ["", "..", "a/b", "a\\b", "a.b", "a b", "ä"] {
            assert!(check_id(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn store_roundtrip_and_trash() {
        let root = std::env::temp_dir().join(format!("dw-test-{}", new_id()));
        let store = Store::new(root.clone());
        let fields = vec![Field { key: String::new(), label: "Title".into(), kind: FieldType::Text, options: None }];
        let lib = store.create("Books", "book", fields, vec![]).unwrap();
        assert_eq!(lib.fields[0].key, "title");
        let r = store.create_record(&lib.id, [("title".into(), "Dune".into())].into()).unwrap();
        store.update(&lib.id, LibraryPatch { fields: Some(vec![]), ..Default::default() }).unwrap();
        assert!(store.get(&lib.id).unwrap().records[0].values.is_empty());
        let removed = store.delete_record(&lib.id, &r.id).unwrap();
        store.restore_record(&lib.id, removed, 5).unwrap();
        store.delete(&lib.id).unwrap();
        assert!(store.list().unwrap().is_empty());
        assert_eq!(store.restore(&lib.id).unwrap().record_count, 1);
        // older files without layout/views still load
        let text = fs::read_to_string(root.join("libraries").join(&lib.id).join(FILE)).unwrap();
        assert!(text.starts_with("{\n\t\"id\"") && text.ends_with("}\n"));
        let mut v: Value = serde_json::from_str(&text).unwrap();
        v.as_object_mut().unwrap().retain(|k, _| k != "layout" && k != "views");
        let old: Library = serde_json::from_value(v).unwrap();
        assert!(old.layout.is_object() && old.views.is_empty());
        fs::remove_dir_all(root).unwrap();
    }
}
