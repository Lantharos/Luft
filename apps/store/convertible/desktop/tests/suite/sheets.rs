use std::fs;
use std::io::Write;

use crate::common::{job, run};
use calamine::{Data, Reader};
use tempfile::tempdir;
use zip::write::SimpleFileOptions;

#[test]
fn sheets_round_trip_through_excel() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("data.csv");
    fs::write(&source, "name,count\n\"Doe, Jo\",3\nAna,4.5\n").unwrap();
    let excel = run(&job(&[&source], folder.path(), "data.xlsx", "xlsx")).unwrap();
    let back = run(&job(&[&excel], folder.path(), "back.tsv", "tsv")).unwrap();
    assert_eq!(
        fs::read_to_string(back).unwrap(),
        "name\tcount\nDoe, Jo\t3\nAna\t4.5\n"
    );
}

#[test]
fn dates_in_a_workbook_become_dates_in_text() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("days.xlsx");
    let mut book = rust_xlsxwriter::Workbook::new();
    let sheet = book.add_worksheet();
    for (column, (value, format)) in [
        (46_380.0, "yyyy-mm-dd"),
        (46_380.604_166_666_664, "yyyy-mm-dd hh:mm"),
        (0.25, "hh:mm:ss"),
        (1.5, "[h]:mm:ss"),
    ]
    .into_iter()
    .enumerate()
    {
        let format = rust_xlsxwriter::Format::new().set_num_format(format);
        sheet
            .write_number_with_format(0, column as u16, value, &format)
            .unwrap();
    }
    book.save(&source).unwrap();
    let text = run(&job(&[&source], folder.path(), "days.csv", "csv")).unwrap();
    assert_eq!(
        fs::read_to_string(text).unwrap(),
        "2026-12-24,2026-12-24 14:30:00,06:00:00,36:00:00\n"
    );
}

#[test]
fn only_plain_numbers_become_numbers_in_excel() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("people.csv");
    let kept = [
        "+385911234567",
        "01069",
        "12345678901234567890",
        "4111111111111111",
        "1e5",
        "inf",
        "nan",
        ".5",
    ];
    fs::write(&source, format!("{},-12,4.5,12.50\n", kept.join(","))).unwrap();
    let excel = run(&job(&[&source], folder.path(), "people.xlsx", "xlsx")).unwrap();
    let row = first_sheet(&excel).remove(0);
    for (cell, text) in row.iter().zip(kept) {
        assert_eq!(*cell, Data::String(text.to_owned()));
    }
    assert_eq!(
        row[kept.len()..],
        [Data::Float(-12.0), Data::Float(4.5), Data::Float(12.5)]
    );
}

fn first_sheet(path: &std::path::Path) -> Vec<Vec<Data>> {
    let mut book = calamine::open_workbook_auto(path).unwrap();
    let cells = book.worksheet_range_at(0).unwrap().unwrap();
    cells.rows().map(<[Data]>::to_vec).collect()
}

#[test]
fn german_spreadsheets_keep_their_columns_letters_and_decimals() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("preise.csv");
    fs::write(
        &source,
        b"M\xfcller;12,50;1,5;1.234\r\nStra\xdfe;3,20;2,5;800\r\n",
    )
    .unwrap();
    let excel = run(&job(&[&source], folder.path(), "preise.xlsx", "xlsx")).unwrap();
    let text = |text: &str| Data::String(text.to_owned());
    assert_eq!(
        first_sheet(&excel),
        [
            [
                text("Müller"),
                Data::Float(12.5),
                Data::Float(1.5),
                text("1.234")
            ],
            [
                text("Straße"),
                Data::Float(3.2),
                Data::Float(2.5),
                Data::Float(800.0)
            ],
        ]
    );
}

#[test]
fn a_byte_order_mark_never_ends_up_in_a_cell() {
    let folder = tempdir().unwrap();
    let text = "\u{feff}Größe;Preis\n1;2\n";
    let wide: Vec<u8> = text.encode_utf16().flat_map(u16::to_le_bytes).collect();
    for (name, content) in [("utf8", text.as_bytes().to_vec()), ("utf16", wide)] {
        let source = folder.path().join(format!("{name}.csv"));
        fs::write(&source, content).unwrap();
        let tsv = run(&job(
            &[&source],
            folder.path(),
            &format!("{name}.tsv"),
            "tsv",
        ))
        .unwrap();
        assert_eq!(
            fs::read_to_string(tsv).unwrap(),
            "Größe\tPreis\n1\t2\n",
            "{name}"
        );
    }
}

#[test]
fn dates_in_an_open_document_sheet_become_dates_in_text() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("days.ods");
    let mut writer = zip::ZipWriter::new(fs::File::create(&source).unwrap());
    for (name, content) in [
        ("mimetype", "application/vnd.oasis.opendocument.spreadsheet"),
        ("META-INF/manifest.xml", "<manifest:manifest/>"),
        (
            "content.xml",
            r#"<?xml version="1.0"?><office:document-content xmlns:office="o" xmlns:table="t" xmlns:text="x"><office:body><office:spreadsheet><table:table table:name="Days"><table:table-row><table:table-cell office:value-type="date" office:date-value="2026-12-24"><text:p>24.12.26</text:p></table:table-cell><table:table-cell office:value-type="date" office:date-value="2026-12-24T14:30:00"><text:p>24.12.26</text:p></table:table-cell><table:table-cell office:value-type="time" office:time-value="PT06H15M00S"><text:p>06:15</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>"#,
        ),
    ] {
        writer
            .start_file(name, SimpleFileOptions::default())
            .unwrap();
        writer.write_all(content.as_bytes()).unwrap();
    }
    writer.finish().unwrap();
    let text = run(&job(&[&source], folder.path(), "days.csv", "csv")).unwrap();
    assert_eq!(
        fs::read_to_string(text).unwrap(),
        "2026-12-24,2026-12-24 14:30:00,06:15:00\n"
    );
}

#[test]
fn numbers_alone_still_show_which_separator_a_file_uses() {
    let folder = tempdir().unwrap();
    for (name, content, columns) in [
        ("commas", "1,2,3\n4,5,6\n", 3),
        ("decimals", "1,5;2,5;3,5\n4,5;5,5;6,5\n", 3),
        ("notes", "1,2,see a;b\n3,4,see c;d\n", 3),
        ("tabs", "1,5\t2\n3,5\t4\n", 2),
    ] {
        let source = folder.path().join(format!("{name}.csv"));
        fs::write(&source, content).unwrap();
        let excel = run(&job(
            &[&source],
            folder.path(),
            &format!("{name}.xlsx"),
            "xlsx",
        ))
        .unwrap();
        for row in first_sheet(&excel) {
            assert_eq!(row.len(), columns, "{name}: {row:?}");
        }
    }
}
