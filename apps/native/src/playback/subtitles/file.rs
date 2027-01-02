use std::path::Path;

use super::Cue;

/// Reads the cues of an `.srt` or `.vtt` file.
pub fn read(path: &Path) -> std::io::Result<Vec<Cue>> {
    Ok(parse(&decode(&std::fs::read(path)?)))
}

/// Old subtitles are often written in the encoding of their time instead of Unicode.
fn decode(bytes: &[u8]) -> String {
    let wide = |rest: &[u8], unit: fn([u8; 2]) -> u16| {
        let units: Vec<u16> = rest.as_chunks().0.iter().map(|&pair| unit(pair)).collect();
        String::from_utf16_lossy(&units)
    };
    match bytes {
        [0xff, 0xfe, rest @ ..] => wide(rest, u16::from_le_bytes),
        [0xfe, 0xff, rest @ ..] => wide(rest, u16::from_be_bytes),
        [0xef, 0xbb, 0xbf, rest @ ..] => String::from_utf8_lossy(rest).into_owned(),
        _ => match str::from_utf8(bytes) {
            Ok(text) => text.to_owned(),
            Err(_) => bytes.iter().copied().map(char::from).collect(),
        },
    }
}

fn parse(text: &str) -> Vec<Cue> {
    let text = text.replace("\r\n", "\n").replace('\r', "\n");
    let mut cues = Vec::new();
    let mut lines = text.lines();
    while let Some(line) = lines.next() {
        let Some((start, end)) = timing(line) else {
            continue;
        };
        let said: Vec<&str> = lines
            .by_ref()
            .take_while(|line| !line.trim().is_empty())
            .collect();
        cues.extend(Cue::new(start, end, &said.join("\n")));
    }
    cues
}

fn timing(line: &str) -> Option<(u64, u64)> {
    let (start, end) = line.split_once("-->")?;
    Some((
        moment(start.trim())?,
        moment(end.split_whitespace().next()?)?,
    ))
}

/// Milliseconds from `01:02:03,456`, whose hours can be left out.
fn moment(text: &str) -> Option<u64> {
    let (clock, fraction) = text.split_once([',', '.'])?;
    let seconds = clock.split(':').try_fold(0, |total, part| {
        Some(total * 60 + part.trim().parse::<u64>().ok()?)
    })?;
    let millis: u64 = format!("{fraction:0<3}").get(..3)?.parse().ok()?;
    Some(seconds * 1000 + millis)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(text: &str) -> Vec<(u64, u64, String)> {
        parse(text)
            .into_iter()
            .map(|cue| (cue.start, cue.end, cue.text))
            .collect()
    }

    #[test]
    fn reads_both_formats() {
        let srt = "1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Mirë</i>\r\nse erdhe\r\n\r\n2\r\n01:00:00,000 --> 01:00:01,000\r\n{\\an8}Tschüss\r\n";
        assert_eq!(
            said(srt),
            [
                (1500, 3000, "Mirë\nse erdhe".to_owned()),
                (3_600_000, 3_601_000, "Tschüss".to_owned())
            ]
        );
        let vtt = "WEBVTT\n\nSTYLE\n::cue { color: red }\n\n00:02.5 --> 00:04.250 line:0 align:start\n<v Ana>Bok &amp; hvala\n";
        assert_eq!(said(vtt), [(2500, 4250, "Bok & hvala".to_owned())]);
    }

    #[test]
    fn reads_old_encodings() {
        assert_eq!(decode(b"Gr\xfc\xdfe"), "Grüße");
        assert_eq!(decode(b"\xff\xfeH\0i\0"), "Hi");
    }
}
