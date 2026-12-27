//! RUSTSEC-2026-0650: JSON nested inside a "raw value" key got past serde_json's depth limit
//! and overflowed the stack, which closed KataBox when such a file was opened. A file from
//! someone else must always end in an ordinary refusal. The parser only knows that key with
//! the `raw_value` feature, which Tauri turns on in the app and Cargo.toml turns on here.

use std::io::{Read, Write};

use crate::testutil::{paths, repo, temp_dir};
use crate::{App, AppErrorCode};

/// 400 layers of 120 brackets, each hidden in a string from the depth limit.
fn nested() -> String {
    let mut out = "1".to_string();
    for _ in 0..400 {
        let text = format!("{}{out}{}", "[".repeat(120), "]".repeat(120))
            .replace('\\', "\\u005c")
            .replace('"', "\\u0022");
        out = format!(r#"{{"$serde_json::private::RawValue":"{text}"}}"#);
    }
    out
}

#[tokio::test]
async fn deeply_nested_files_are_refused_not_fatal() {
    // Without the feature this test would pass on a vulnerable version too.
    let raw = r#"{"$serde_json::private::RawValue":"[1]"}"#;
    let v: serde_json::Value = serde_json::from_str(raw).unwrap();
    assert_eq!(v, serde_json::json!([1]), "raw_value is on, as in the app");

    let dir = temp_dir("nested-json");
    let app = App::open(&paths("nested-json")).await.unwrap();

    // An export.
    let file = dir.join("export.kbx.json");
    app.set_setting("theme", &serde_json::json!("@@"))
        .await
        .unwrap();
    app.export_to(&file).await.unwrap();
    let text = std::fs::read_to_string(&file).unwrap();
    assert!(text.contains("\"@@\""));
    std::fs::write(&file, text.replace("\"@@\"", &nested())).unwrap();
    let err = app.import_preview_from(&file).await.unwrap_err();
    assert_eq!(err.code, AppErrorCode::ImportInvalid, "{err:?}");

    // A pack: a good one, with one public test replaced.
    let manifest = dir.join("pack.toml");
    std::fs::write(&manifest, "id = \"nested\"\nname = \"Nested\"\nauthor = \"Test\"\nversion = \"1.0.0\"\nlicence = \"MIT\"\nmin_app = \"1.0.0-beta.1\"\n").unwrap();
    let good = dir.join("good.kbpack");
    let problem = repo().join("content/problems/budget-pair");
    kb_pack::kbpack::write_pack(&[problem], &manifest, &good).unwrap();
    let bad = dir.join("bad.kbpack");
    let mut from = zip::ZipArchive::new(std::fs::File::open(&good).unwrap()).unwrap();
    let mut to = zip::ZipWriter::new(std::fs::File::create(&bad).unwrap());
    let stored =
        zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
    for i in 0..from.len() {
        let mut e = from.by_index(i).unwrap();
        let name = e.name().unwrap().into_owned();
        let mut data = Vec::new();
        e.read_to_end(&mut data).unwrap();
        if name.ends_with("tests/public/1.json") {
            data = format!(
                r#"{{"input": {{"prices": {}, "budget": 1}}, "output": 1}}"#,
                nested()
            )
            .into_bytes();
        }
        to.start_file(name, stored).unwrap();
        to.write_all(&data).unwrap();
    }
    to.finish().unwrap();
    let err = app.import_pack_preview(&bad).await.unwrap_err();
    assert_eq!(err.code, AppErrorCode::PackRefused, "{err:?}");
    app.import_pack_preview(&good).await.unwrap();
    app.close().await;
}
