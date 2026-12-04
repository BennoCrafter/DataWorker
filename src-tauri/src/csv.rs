//! CSV import/export — reads the semicolon-delimited exports the old Bento produced (and writes
//! the same shape back out), with a conservative per-column type guess so an imported library
//! gets sensible input controls without ever mangling a value it isn't sure about.
//! Values stay plain strings exactly as imported; `type` never coerces them.

use crate::library::{now, new_id, slug_key, Field, FieldType, Record};
use chrono::{DateTime, Local, NaiveDate, TimeZone, Utc};
use regex::Regex;
use std::collections::{BTreeMap, HashSet};
use std::sync::LazyLock;

const DELIMITER: char = ';';

/// RFC4180-ish parse: quoted fields, doubled-quote escaping, CRLF or LF, optional trailing newline.
pub fn parse(text: &str) -> Vec<Vec<String>> {
    let clean = text.strip_prefix('\u{feff}').unwrap_or(text).replace("\r\n", "\n").replace('\r', "\n");
    let mut rows = vec![];
    let (mut row, mut field, mut in_quotes) = (vec![], String::new(), false);
    let mut chars = clean.chars().peekable();
    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(c);
            }
        } else if c == '"' {
            in_quotes = true;
        } else if c == DELIMITER {
            row.push(std::mem::take(&mut field));
        } else if c == '\n' {
            row.push(std::mem::take(&mut field));
            rows.push(std::mem::take(&mut row));
        } else {
            field.push(c);
        }
    }
    row.push(field);
    if row.len() > 1 || !row[0].is_empty() {
        rows.push(row);
    }
    rows
}

/// Every cell quoted, CRLF line ends, UTF-8 BOM so Excel picks the right encoding.
pub fn write(headers: &[String], rows: &[Vec<String>]) -> String {
    let mut out = String::from("\u{feff}");
    for cells in std::iter::once(headers).chain(rows.iter().map(Vec::as_slice)) {
        let line: Vec<String> = cells.iter().map(|v| format!("\"{}\"", v.replace('"', "\"\""))).collect();
        out += &line.join(";");
        out += "\r\n";
    }
    out
}

fn re(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap()
}

// dd.MM.yyyy or dd.MM.yy, optionally followed by HH:mm
static DATE_RE: LazyLock<Regex> = LazyLock::new(|| re(r"^([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{2,4})(?:\s+([0-9]{1,2}):([0-9]{2}))?$"));
static CURRENCY_RE: LazyLock<Regex> = LazyLock::new(|| re(r"^-?[0-9]+(?:\.[0-9]{3})*,[0-9]{2}\s?€$"));
static NUMBER_RE: LazyLock<Regex> = LazyLock::new(|| re(r"^-?[0-9]+(?:[.,][0-9]+)?$"));
static EMAIL_RE: LazyLock<Regex> = LazyLock::new(|| re(r"^[^\s@]+@[^\s@]+\.[^\s@]+$"));
const BOOLEAN_TOKENS: [&str; 9] = ["ja", "nein", "yes", "no", "x", "true", "false", "wahr", "falsch"];
const META_CREATED: [&str; 3] = ["erstellungsdatum", "created", "createdat"];
const META_UPDATED: [&str; 4] = ["änderungsdatum", "aenderungsdatum", "updated", "updatedat"];

/// Parses local "dd.MM.yyyy[ HH:mm]" into an ISO string, or None if it isn't a real date.
pub fn parse_german_datetime(value: &str) -> Option<String> {
    let c = DATE_RE.captures(value.trim())?;
    let num = |i: usize| c.get(i).map_or(Some(0), |m| m.as_str().parse::<u32>().ok());
    let y = &c[3];
    let year = y.parse::<i32>().ok()? + if y.len() == 2 { 2000 } else { 0 };
    let dt = NaiveDate::from_ymd_opt(year, num(2)?, num(1)?)?.and_hms_opt(num(4)?, num(5)?, 0)?;
    let local = Local.from_local_datetime(&dt).earliest()?;
    Some(local.with_timezone(&Utc).to_rfc3339_opts(chrono::SecondsFormat::Millis, true))
}

/// Formats an ISO timestamp back as local "dd.MM.yyyy HH:mm" for CSV export.
pub fn to_german_datetime(iso: &str) -> String {
    DateTime::parse_from_rfc3339(iso).map_or(String::new(), |d| d.with_timezone(&Local).format("%d.%m.%Y %H:%M").to_string())
}

pub fn guess_type(values: &[String]) -> FieldType {
    let non_empty: Vec<&str> = values.iter().map(|v| v.trim()).filter(|v| !v.is_empty()).collect();
    let all = |f: &dyn Fn(&str) -> bool| non_empty.iter().all(|v| f(v));
    if non_empty.is_empty() {
        FieldType::Text
    } else if all(&|v| CURRENCY_RE.is_match(v)) {
        FieldType::Currency
    } else if all(&|v| DATE_RE.is_match(v)) {
        FieldType::Date
    } else if all(&|v| NUMBER_RE.is_match(v)) {
        FieldType::Number
    } else if all(&|v| BOOLEAN_TOKENS.contains(&v.to_lowercase().as_str())) {
        FieldType::Boolean
    } else if all(&|v| v.starts_with("http://") || v.starts_with("https://")) {
        FieldType::Url
    } else if all(&|v| EMAIL_RE.is_match(v)) {
        FieldType::Email
    } else if non_empty.iter().any(|v| v.chars().count() > 80 || v.contains('\n')) {
        FieldType::Note
    } else {
        FieldType::Text
    }
}

/// Turns a Bento-style CSV export into a library's fields + records.
pub fn import(text: &str) -> (Vec<Field>, Vec<Record>) {
    let rows = parse(text);
    let Some((header, data)) = rows.split_first() else { return (vec![], vec![]) };
    let find = |set: &[&str]| header.iter().position(|h| set.contains(&h.trim().to_lowercase().as_str()));
    let (created_i, updated_i) = (find(&META_CREATED), find(&META_UPDATED));
    let indexes: Vec<usize> = (0..header.len()).filter(|&i| Some(i) != created_i && Some(i) != updated_i).collect();
    let cell = |row: &[String], i: usize| row.get(i).cloned().unwrap_or_default();

    let mut used = HashSet::new();
    let fields: Vec<Field> = indexes
        .iter()
        .map(|&i| {
            let label = match header[i].trim() { "" => format!("Field {}", i + 1), l => l.to_string() };
            let column: Vec<String> = data.iter().map(|r| cell(r, i)).collect();
            Field { key: slug_key(&label, &mut used), label, kind: guess_type(&column), options: None }
        })
        .collect();

    let now = now();
    let records = data
        .iter()
        .filter(|row| row.iter().any(|c| !c.trim().is_empty()))
        .map(|row| {
            let values: BTreeMap<String, String> = indexes.iter().zip(&fields).map(|(&i, f)| (f.key.clone(), cell(row, i).trim().to_string())).collect();
            let created_at = created_i.and_then(|i| parse_german_datetime(&cell(row, i))).unwrap_or_else(|| now.clone());
            let updated_at = updated_i.and_then(|i| parse_german_datetime(&cell(row, i))).unwrap_or_else(|| created_at.clone());
            Record { id: new_id(), values, created_at, updated_at }
        })
        .collect();
    (fields, records)
}

pub fn export(fields: &[Field], records: &[Record]) -> String {
    let headers: Vec<String> = ["Erstellungsdatum".to_string(), "Änderungsdatum".to_string()].into_iter().chain(fields.iter().map(|f| f.label.clone())).collect();
    let rows: Vec<Vec<String>> = records
        .iter()
        .map(|r| {
            [to_german_datetime(&r.created_at), to_german_datetime(&r.updated_at)]
                .into_iter()
                .chain(fields.iter().map(|f| r.values.get(&f.key).cloned().unwrap_or_default()))
                .collect()
        })
        .collect();
    write(&headers, &rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn roundtrip_tricky_cells() {
        let headers = s(&["A", "B;C", "D"]);
        let rows = vec![s(&["say \"hi\"", "a;b", "line1\nline2"]), s(&["", "ä€", "x"])];
        let text = write(&headers, &rows);
        assert!(text.starts_with('\u{feff}') && text.ends_with("\r\n"));
        assert_eq!(parse(&text), [vec![headers], rows].concat());
    }

    #[test]
    fn parses_unquoted_crlf_and_trailing_newline() {
        assert_eq!(parse("a;b\r\n1;2\r\n"), vec![s(&["a", "b"]), s(&["1", "2"])]);
        assert_eq!(parse("a;b\n1;"), vec![s(&["a", "b"]), s(&["1", ""])]);
        assert!(parse("").is_empty());
    }

    #[test]
    fn guesses_types_conservatively() {
        let g = |v: &[&str]| guess_type(&s(v));
        assert_eq!(g(&["1.234,50 €", "3,00€", ""]), FieldType::Currency);
        assert_eq!(g(&["01.02.2020", "3.4.21 12:30"]), FieldType::Date);
        assert_eq!(g(&["1", "2,5", "-3.7"]), FieldType::Number);
        assert_eq!(g(&["Ja", "nein", "X"]), FieldType::Boolean);
        assert_eq!(g(&["https://a.de", "http://b.com/x"]), FieldType::Url);
        assert_eq!(g(&["a@b.de", "x.y@z.com"]), FieldType::Email);
        assert_eq!(g(&["short", &"long ".repeat(20)]), FieldType::Note);
        assert_eq!(g(&["https://a.de", "nope"]), FieldType::Text);
        assert_eq!(g(&["a@b.de", "not mail"]), FieldType::Text);
        assert_eq!(g(&["", " "]), FieldType::Text);
    }

    #[test]
    fn german_dates() {
        assert!(parse_german_datetime("31.02.2020").is_none());
        let iso = parse_german_datetime("05.03.21 14:07").unwrap();
        assert_eq!(to_german_datetime(&iso), "05.03.2021 14:07");
    }

    #[test]
    fn import_export_roundtrip() {
        let text = "\u{feff}Erstellungsdatum;Titel;Preis\n01.01.2020 10:00;Dune;12,00 €\n;;\n";
        let (fields, records) = import(text);
        assert_eq!(fields.len(), 2);
        assert_eq!((fields[0].key.as_str(), fields[1].kind), ("titel", FieldType::Currency));
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].created_at, records[0].updated_at);
        let out = export(&fields, &records);
        assert!(out.contains("\"01.01.2020 10:00\";\"01.01.2020 10:00\";\"Dune\";\"12,00 €\""));
    }
}
