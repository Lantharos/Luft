use std::fs::File;
use std::io::{self, BufRead, BufReader, BufWriter, Read, Seek};
use std::path::Path;

use luft_unpack::{Rules, unpack_tar, unpack_zip};

use crate::files::operations::Progress;

const READ_BUFFER: usize = 256 * 1024;
const UNBOUNDED: Rules = Rules {
    max_bytes: u64::MAX,
    max_entries: u32::MAX,
    outward_links: true,
    keep_metadata: true,
};
const TAR_SUFFIXES: [&str; 11] = [
    ".tar", ".gtar", ".tar.gz", ".tgz", ".tar.bz2", ".tbz2", ".tb2", ".tar.xz", ".txz", ".tar.zst",
    ".tzst",
];
const STREAM_SUFFIXES: [(&str, Codec); 4] = [
    (".gz", Codec::Gzip),
    (".bz2", Codec::Bzip2),
    (".xz", Codec::Xz),
    (".zst", Codec::Zstd),
];
const ZIP_SUFFIXES: [&str; 6] = [".zip", ".zipx", ".jar", ".cbz", ".epub", ".apk"];

#[derive(Clone, Copy)]
pub(super) enum Codec {
    Plain,
    Gzip,
    Bzip2,
    Xz,
    Zstd,
}

#[derive(Clone, Copy)]
pub(super) enum Format {
    Zip,
    SevenZip,
    Tar,
    Stream(Codec),
}

pub(super) fn detect(path: &Path) -> Option<(Format, String)> {
    let name = path.file_name()?.to_string_lossy().into_owned();
    let lowered = name.to_lowercase();
    let strip = |suffix: &str| name[..name.len() - suffix.len()].to_string();
    if let Some(suffix) = ZIP_SUFFIXES
        .iter()
        .find(|suffix| lowered.ends_with(*suffix))
    {
        return Some((Format::Zip, strip(suffix)));
    }
    if lowered.ends_with(".7z") {
        return Some((Format::SevenZip, strip(".7z")));
    }
    if let Some(suffix) = TAR_SUFFIXES
        .iter()
        .find(|suffix| lowered.ends_with(*suffix))
    {
        return Some((Format::Tar, strip(suffix)));
    }
    STREAM_SUFFIXES
        .iter()
        .find(|(suffix, _)| lowered.ends_with(suffix))
        .map(|(suffix, codec)| (Format::Stream(*codec), strip(suffix)))
}

pub(super) fn unpack(
    format: Format,
    archive: &Path,
    stem: &str,
    staging: &Path,
    progress: &Progress,
) -> io::Result<()> {
    decode(
        format,
        progress.counted(File::open(archive)?),
        stem,
        staging,
        UNBOUNDED,
        |path| progress.item(&staging.join(path)),
    )
}

pub fn unpack_archive(
    source: &Path,
    reader: impl Read + Seek,
    staging: &Path,
    unpacked: impl FnMut(&Path),
) -> io::Result<String> {
    let (format, stem) = detect(source).ok_or(io::ErrorKind::InvalidInput)?;
    if matches!(stem.as_str(), "" | "." | "..") {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let rules = Rules {
        outward_links: false,
        ..UNBOUNDED
    };
    decode(format, reader, &stem, staging, rules, unpacked)?;
    Ok(stem)
}

pub fn is_archive(path: &Path) -> bool {
    detect(path).is_some()
}

fn decode(
    format: Format,
    reader: impl Read + Seek,
    stem: &str,
    staging: &Path,
    rules: Rules,
    unpacked: impl FnMut(&Path),
) -> io::Result<()> {
    let mut reader = BufReader::with_capacity(READ_BUFFER, reader);
    match format {
        Format::Zip => unpack_zip(reader, staging, rules, unpacked).map_err(io::Error::from),
        Format::SevenZip => sevenz_rust2::decompress_with_extract_fn(
            reader,
            staging,
            sevenz_rust2::default_entry_extract_fn,
        )
        .map_err(io::Error::other),
        Format::Tar => {
            let codec = sniff(reader.fill_buf()?).unwrap_or(Codec::Plain);
            unpack_tar(decoder(codec, reader)?, staging, rules, unpacked).map_err(io::Error::from)
        }
        Format::Stream(named) => {
            let codec = sniff(reader.fill_buf()?).unwrap_or(named);
            let mut output = BufWriter::new(File::create_new(staging.join(stem))?);
            io::copy(&mut decoder(codec, reader)?, &mut output)?;
            io::Write::flush(&mut output)
        }
    }
}

pub(super) fn sniff(start: &[u8]) -> Option<Codec> {
    [
        (&[0x1f, 0x8b][..], Codec::Gzip),
        (b"BZh", Codec::Bzip2),
        (&[0xfd, b'7', b'z', b'X', b'Z', 0x00], Codec::Xz),
        (&[0x28, 0xb5, 0x2f, 0xfd], Codec::Zstd),
    ]
    .into_iter()
    .find(|(magic, _)| start.starts_with(magic))
    .map(|(_, codec)| codec)
}

pub(super) fn decoder<'a>(codec: Codec, reader: impl Read + 'a) -> io::Result<Box<dyn Read + 'a>> {
    Ok(match codec {
        Codec::Plain => Box::new(reader),
        Codec::Gzip => Box::new(flate2::read::MultiGzDecoder::new(reader)),
        Codec::Bzip2 => Box::new(bzip2::read::MultiBzDecoder::new(reader)),
        Codec::Xz => Box::new(liblzma::read::XzDecoder::new_multi_decoder(reader)),
        Codec::Zstd => Box::new(zstd::Decoder::new(reader)?),
    })
}
