use std::borrow::Cow;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, BufWriter, Read, Write};
use std::path::Path;

use calamine::{Data, ExcelDateTime, Reader, Sheets, open_workbook_auto};
use chardetng::{EncodingDetector, Iso2022JpDetection, Utf8Detection};
use csv::{ReaderBuilder, WriterBuilder};
use encoding_rs::Encoding;
use encoding_rs_io::{DecodeReaderBytes, DecodeReaderBytesBuilder};
use rust_xlsxwriter::{Format, Workbook, Worksheet};

use crate::engine::Progress;
use crate::engine::error::{Failure, Result};
use crate::engine::formats;
use crate::engine::job::Job;

const SAMPLED_LINES: usize = 10;
const SAMPLED_BYTES: u64 = 1 << 20;
const COMMA: usize = 0;
const SEMICOLON: usize = 2;
const SEPARATORS: [u8; 3] = *b",\t;";

type Rows = csv::Reader<DecodeReaderBytes<File, Vec<u8>>>;

fn delimiter(id: &str) -> u8 {
    if id == "tsv" { b'\t' } else { b',' }
}

fn encoding_of(path: &Path) -> Result<&'static Encoding> {
    let mut detector = EncodingDetector::new(Iso2022JpDetection::Deny);
    let mut input = BufReader::new(File::open(path)?);
    loop {
        let chunk = input.fill_buf()?;
        if chunk.is_empty() {
            detector.feed(chunk, true);
            return Ok(detector.guess(None, Utf8Detection::Allow));
        }
        detector.feed(chunk, false);
        let read = chunk.len();
        input.consume(read);
    }
}

fn decoded(path: &Path, encoding: &'static Encoding) -> Result<DecodeReaderBytes<File, Vec<u8>>> {
    Ok(DecodeReaderBytesBuilder::new()
        .encoding(Some(encoding))
        .bom_override(true)
        .build(File::open(path)?))
}

struct Dialect {
    separator: u8,
    decimal: char,
}

impl Dialect {
    fn of(sample: &[u8]) -> Self {
        let mut lines = vec![[0_usize; SEPARATORS.len()]];
        let (mut line, mut quoted) = (0, false);
        let (mut decimal_commas, mut other_commas) = (false, false);
        let digit = |at: Option<usize>| {
            at.and_then(|at| sample.get(at))
                .is_some_and(u8::is_ascii_digit)
        };
        for (at, byte) in sample.trim_ascii_end().iter().enumerate() {
            match byte {
                b'"' => quoted = !quoted,
                _ if quoted => {}
                b'\n' => {
                    line += 1;
                    if line < SAMPLED_LINES {
                        lines.push(Default::default());
                    }
                }
                _ => {
                    let Some(found) = SEPARATORS.iter().position(|one| one == byte) else {
                        continue;
                    };
                    let decimal = found == COMMA && digit(at.checked_sub(1)) && digit(Some(at + 1));
                    decimal_commas |= decimal;
                    if let Some(counts) = lines.get_mut(line) {
                        counts[found] += 1;
                        other_commas |= found == COMMA && !decimal;
                    }
                }
            }
        }
        let best = (0..SEPARATORS.len())
            .rev()
            .max_by_key(|&at| {
                let alike = lines[0][at] > 0 && lines.iter().all(|line| line[at] == lines[0][at]);
                let around_decimals = at == SEMICOLON && decimal_commas && !other_commas;
                let total: usize = lines.iter().map(|line| line[at]).sum();
                (alike, around_decimals, total, at != COMMA && total > 0)
            })
            .expect("there are separators");
        Self {
            separator: SEPARATORS[best],
            decimal: if best == SEMICOLON && decimal_commas {
                ','
            } else {
                '.'
            },
        }
    }
}

fn delimited(path: &Path, id: &str) -> Result<(Rows, char)> {
    let encoding = encoding_of(path)?;
    let dialect = if id == "csv" {
        let mut sample = Vec::new();
        decoded(path, encoding)?
            .take(SAMPLED_BYTES)
            .read_to_end(&mut sample)?;
        Dialect::of(&sample)
    } else {
        Dialect {
            separator: delimiter(id),
            decimal: '.',
        }
    };
    let rows = ReaderBuilder::new()
        .delimiter(dialect.separator)
        .has_headers(false)
        .flexible(true)
        .from_reader(decoded(path, encoding)?);
    Ok((rows, dialect.decimal))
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

fn iso_duration_text(duration: &str) -> Option<String> {
    let (hours, rest) = duration.strip_prefix("PT")?.split_once('H')?;
    let (minutes, rest) = rest.split_once('M')?;
    let seconds = rest.strip_suffix('S')?;
    Some(format!("{hours}:{minutes}:{seconds}"))
}

fn cell_text(cell: &Data) -> String {
    match cell {
        Data::Empty => String::new(),
        Data::Float(value) if value.fract() == 0.0 && value.abs() < 1e15 => format!("{value:.0}"),
        Data::DateTime(moment) => date_text(moment),
        Data::DateTimeIso(moment) => moment.replace('T', " "),
        Data::DurationIso(duration) => {
            iso_duration_text(duration).unwrap_or_else(|| duration.clone())
        }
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
    decimal: char,
    formats: [Format; EXACT_DIGITS + 1],
}

impl Numbers {
    fn new(decimal: char) -> Self {
        Self {
            decimal,
            formats: std::array::from_fn(|decimals| {
                let format = Format::new();
                match decimals {
                    0 => format.set_num_format("0"),
                    decimals => format.set_num_format(format!("0.{}", "0".repeat(decimals))),
                }
            }),
        }
    }

    fn point<'a>(&self, text: &'a str) -> Option<Cow<'a, str>> {
        if self.decimal == '.' {
            Some(Cow::Borrowed(text))
        } else {
            (!text.contains('.')).then(|| Cow::Owned(text.replacen(self.decimal, ".", 1)))
        }
    }

    fn write(&self, sheet: &mut Worksheet, row: u32, column: u16, text: &str) -> Result<()> {
        let digits = text.bytes().filter(u8::is_ascii_digit).count();
        let point = self.point(text).unwrap_or_default();
        let decimals = point
            .split_once('.')
            .map_or(0, |(_, decimals)| decimals.len());
        let number = point.parse::<f64>().ok().filter(|number| {
            number.is_finite() && digits <= EXACT_DIGITS && format!("{number:.decimals$}") == point
        });
        match number {
            Some(number) if digits <= GENERAL_DIGITS && number.to_string() == point => {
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
    let (mut reader, decimal) = delimited(&job.inputs[0], source)?;
    if job.format == "xlsx" {
        let mut book = Workbook::new();
        let sheet = book
            .add_worksheet_with_constant_memory()
            .map_err(Failure::damaged)?;
        let numbers = Numbers::new(decimal);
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
