use std::fs::{self, File};
use std::io::{BufWriter, Cursor, Write};
use std::path::Path;

use calamine::{Data, ExcelDateTime, Reader, Sheets, open_workbook_auto};
use chardetng::{EncodingDetector, Iso2022JpDetection, Utf8Detection};
use csv::{ReaderBuilder, WriterBuilder};
use encoding_rs::UTF_8;
use rust_xlsxwriter::{Format, Workbook, Worksheet};

use crate::engine::Progress;
use crate::engine::error::{Failure, Result};
use crate::engine::formats;
use crate::engine::job::Job;

const SAMPLED_LINES: usize = 10;

fn delimiter(id: &str) -> u8 {
    if id == "tsv" { b'\t' } else { b',' }
}

fn decoded(bytes: &[u8]) -> String {
    let encoding = if std::str::from_utf8(bytes).is_ok() {
        UTF_8
    } else {
        let mut detector = EncodingDetector::new(Iso2022JpDetection::Deny);
        detector.feed(bytes, true);
        detector.guess(None, Utf8Detection::Deny)
    };
    encoding.decode(bytes).0.into_owned()
}

/// The separator that splits the first lines alike, since spreadsheets write
/// semicolons where the comma marks decimals.
fn separator(text: &str) -> u8 {
    const CANDIDATES: [u8; 3] = *b",\t;";
    let mut counts = vec![[0_usize; 3]];
    let mut quoted = false;
    for byte in text.bytes() {
        match byte {
            b'"' => quoted = !quoted,
            b'\n' if !quoted => {
                if counts.len() == SAMPLED_LINES {
                    break;
                }
                counts.push([0; 3]);
            }
            _ if !quoted => {
                if let Some(at) = CANDIDATES.iter().position(|candidate| *candidate == byte) {
                    counts.last_mut().expect("a line")[at] += 1;
                }
            }
            _ => {}
        }
    }
    if text.ends_with('\n') && counts.len() > 1 && counts.last() == Some(&[0; 3]) {
        counts.pop();
    }
    let best = (0..CANDIDATES.len())
        .max_by_key(|&at| {
            let first = counts[0][at];
            let alike = first > 0 && counts.iter().all(|line| line[at] == first);
            (alike, counts.iter().map(|line| line[at]).sum::<usize>())
        })
        .expect("candidates");
    if counts.iter().all(|line| line[best] == 0) {
        b','
    } else {
        CANDIDATES[best]
    }
}

fn delimited(path: &Path, id: &str) -> Result<csv::Reader<Cursor<String>>> {
    let text = decoded(&fs::read(path)?);
    let delimiter = match id {
        "csv" => separator(&text),
        _ => delimiter(id),
    };
    Ok(ReaderBuilder::new()
        .delimiter(delimiter)
        .has_headers(false)
        .flexible(true)
        .from_reader(Cursor::new(text)))
}

const EXACT_DIGITS: usize = 15;
const GENERAL_DIGITS: usize = 11;
const DAYS_IN_CALENDAR: f64 = 2_958_466.0;
const MILLISECONDS_IN_DAY: f64 = 86_400_000.0;

fn clock_text(hours: u64, minutes: u64, seconds: u64, milliseconds: u64) -> String {
    let clock = format!("{hours:02}:{minutes:02}:{seconds:02}");
    if milliseconds == 0 {
        clock
    } else {
        format!("{clock}.{milliseconds:03}")
    }
}

fn duration_text(days: f64) -> String {
    let total = (days.abs() * MILLISECONDS_IN_DAY).round() as u64;
    let seconds = total / 1000;
    let clock = clock_text(
        seconds / 3600,
        seconds / 60 % 60,
        seconds % 60,
        total % 1000,
    );
    if days < 0.0 && total > 0 {
        format!("-{clock}")
    } else {
        clock
    }
}

fn date_text(moment: &ExcelDateTime) -> String {
    let value = moment.as_f64();
    if moment.is_duration() {
        return duration_text(value);
    }
    if !(0.0..DAYS_IN_CALENDAR).contains(&value) {
        return value.to_string();
    }
    let (year, month, day, hour, minute, second, millisecond) = moment.to_ymd_hms_milli();
    let clock = clock_text(
        hour.into(),
        minute.into(),
        second.into(),
        millisecond.into(),
    );
    if value < 1.0 {
        clock
    } else if (hour, minute, second, millisecond) == (0, 0, 0, 0) {
        format!("{year:04}-{month:02}-{day:02}")
    } else {
        format!("{year:04}-{month:02}-{day:02} {clock}")
    }
}

fn cell_text(cell: &Data) -> String {
    match cell {
        Data::Empty => String::new(),
        Data::Float(value) if value.fract() == 0.0 && value.abs() < 1e15 => format!("{value:.0}"),
        Data::DateTime(moment) => date_text(moment),
        other => other.to_string(),
    }
}

fn write_rows<'a>(path: &Path, id: &str, rows: impl Iterator<Item = &'a [Data]>) -> Result<()> {
    let mut out = WriterBuilder::new()
        .delimiter(delimiter(id))
        .flexible(true)
        .from_writer(BufWriter::new(File::create(path)?));
    for row in rows {
        out.write_record(row.iter().map(cell_text))
            .map_err(Failure::damaged)?;
    }
    out.flush()?;
    Ok(())
}

fn from_workbook(job: &Job, progress: &Progress) -> Result<()> {
    let mut book: Sheets<_> = open_workbook_auto(&job.inputs[0]).map_err(Failure::damaged)?;
    let names = book.sheet_names();
    if job.format == "xlsx" {
        return Err(Failure::unsupported("", "xlsx"));
    }
    let extension = formats::extension_for(&job.format);
    if let [name] = names.as_slice() {
        let range = book.worksheet_range(name).map_err(Failure::damaged)?;
        return write_rows(&job.temp, &job.format, range.rows());
    }
    fs::create_dir_all(&job.temp)?;
    for (index, name) in names.iter().enumerate() {
        let range = book.worksheet_range(name).map_err(Failure::damaged)?;
        let safe = name.replace('/', "-");
        write_rows(
            &job.temp.join(format!("{safe}.{extension}")),
            &job.format,
            range.rows(),
        )?;
        progress.report((index + 1) as f32 / names.len() as f32);
    }
    Ok(())
}

struct Numbers {
    formats: [Format; EXACT_DIGITS + 1],
}

impl Numbers {
    fn new() -> Self {
        Self {
            formats: std::array::from_fn(|decimals| {
                let format = Format::new();
                match decimals {
                    0 => format.set_num_format("0"),
                    decimals => format.set_num_format(format!("0.{}", "0".repeat(decimals))),
                }
            }),
        }
    }

    fn write(&self, sheet: &mut Worksheet, row: u32, column: u16, text: &str) -> Result<()> {
        let digits = text.bytes().filter(u8::is_ascii_digit).count();
        let decimals = text
            .split_once('.')
            .map_or(0, |(_, decimals)| decimals.len());
        let number = text.parse::<f64>().ok().filter(|number| {
            number.is_finite() && digits <= EXACT_DIGITS && format!("{number:.decimals$}") == text
        });
        match number {
            Some(number) if digits <= GENERAL_DIGITS && number.to_string() == text => {
                sheet.write_number(row, column, number)
            }
            Some(number) => {
                sheet.write_number_with_format(row, column, number, &self.formats[decimals])
            }
            None => sheet.write_string(row, column, text),
        }
        .map(drop)
        .map_err(Failure::damaged)
    }
}

fn from_delimited(job: &Job, source: &str) -> Result<()> {
    let mut reader = delimited(&job.inputs[0], source)?;
    if job.format == "xlsx" {
        let mut book = Workbook::new();
        let sheet = book
            .add_worksheet_with_constant_memory()
            .map_err(Failure::damaged)?;
        let numbers = Numbers::new();
        for (row, record) in reader.records().enumerate() {
            let record = record.map_err(Failure::damaged)?;
            for (column, value) in record.iter().enumerate() {
                numbers.write(sheet, row as u32, column as u16, value)?;
            }
        }
        return book.save(&job.temp).map_err(Failure::damaged);
    }
    let mut out = WriterBuilder::new()
        .delimiter(delimiter(&job.format))
        .flexible(true)
        .from_writer(BufWriter::new(File::create(&job.temp)?));
    for record in reader.records() {
        out.write_record(&record.map_err(Failure::damaged)?)
            .map_err(Failure::damaged)?;
    }
    let mut inner = out
        .into_inner()
        .map_err(|error| Failure::damaged(error.to_string()))?;
    inner.flush()?;
    Ok(())
}

pub fn convert(job: &Job, source: &str, progress: &Progress) -> Result<()> {
    match source {
        "csv" | "tsv" => from_delimited(job, source),
        _ => from_workbook(job, progress),
    }
}
