use std::collections::HashSet;
use std::fs::File;
use std::io::{BufReader, ErrorKind, Read, Result, Seek};
use std::path::Path;

use luft_i18n::t;

use super::ebml::{self, Ebml, Element};
use crate::l10n::L10N;
use crate::media::video::Cue;
use crate::media::video::reader::Found;

const LINGERING_CUE: f64 = 4.0;
/// How far back a cue that is still on screen may have started.
const LEAD: f64 = 10.0;
const ASS_TEXT_FIELD: usize = 8;
const LONGEST_CUE: u64 = 1024 * 1024;

struct Point {
    time: u64,
    track: u64,
    cluster: u64,
    relative: Option<u64>,
}

struct Cluster {
    start: u64,
    data: u64,
    end: u64,
    time: u64,
}

pub struct Subtitles<R> {
    ebml: Ebml<R>,
    track: u64,
    ass: bool,
    seconds: f64,
    first_cluster: u64,
    index: Vec<Point>,
}

impl Subtitles<BufReader<File>> {
    pub fn open(path: &Path, track: u64) -> std::result::Result<Self, String> {
        let film = super::open(path)?;
        let codec = film
            .tracks()
            .iter()
            .find(|entry| entry.track_number().get() == track)
            .map(|entry| entry.codec_id())
            .ok_or_else(|| t!(L10N, "magpie-video-unknown-track"))?;
        let ass = codec.contains("ASS") || codec.contains("SSA");
        let seconds = film.info().timestamp_scale().get() as f64 / 1e9;
        let open = || {
            let file = File::open(path)?;
            let length = file.metadata()?.len();
            Self::new(BufReader::new(file), length, track, ass, seconds)
        };
        open().map_err(|error| error.to_string())
    }
}

impl<R: Read + Seek> Subtitles<R> {
    fn new(source: R, length: u64, track: u64, ass: bool, seconds: f64) -> Result<Self> {
        let mut ebml = Ebml::new(source, length)?;
        let (first_cluster, index) = outline(&mut ebml)?;
        Ok(Self {
            ebml,
            track,
            ass,
            seconds,
            first_cluster,
            index,
        })
    }

    /// Reads the cues from the given time on, then the ones before it.
    pub fn read(mut self, position: f64, found: &mut Found) {
        let from = ((position - LEAD).max(0.0) / self.seconds) as u64;
        let (indexed, others): (Vec<_>, Vec<_>) = std::mem::take(&mut self.index)
            .into_iter()
            .partition(|point| point.track == self.track);
        if indexed.is_empty() {
            let near = others.partition_point(|point| point.time <= from);
            let start = match near.checked_sub(1) {
                Some(last) => others[last].cluster,
                None => self.first_cluster,
            };
            let end = self.ebml.length;
            let _ = self.scan(start, end, found);
            let _ = self.scan(self.first_cluster, start, found);
        } else {
            self.follow(&indexed, from, found);
        }
    }

    fn follow(&mut self, points: &[Point], from: u64, found: &mut Found) {
        let near = points.partition_point(|point| point.time < from);
        let mut cluster = None;
        let mut read = HashSet::new();
        for point in points[near..].iter().chain(&points[..near]) {
            if !found.wanted() {
                return;
            }
            let _ = self.point(point, &mut cluster, &mut read, found);
        }
    }

    fn point(
        &mut self,
        point: &Point,
        cluster: &mut Option<Cluster>,
        read: &mut HashSet<u64>,
        found: &mut Found,
    ) -> Result<()> {
        let current = match cluster {
            Some(current) if current.start == point.cluster => current,
            _ => cluster.insert(self.cluster(point.cluster)?),
        };
        let Some(relative) = point.relative else {
            if read.insert(current.start) {
                self.scan(current.start, current.end, found)?;
            }
            return Ok(());
        };
        // Cues that start together may share one entry
        self.ebml.go(current.data + relative)?;
        loop {
            let element = self.ebml.next()?;
            if !read.insert(element.start) {
                return Ok(());
            }
            let Some(cue) = self.cue(element, current.time)? else {
                return Ok(());
            };
            found.push(cue);
            self.ebml.go(element.end)?;
        }
    }

    fn cluster(&mut self, start: u64) -> Result<Cluster> {
        self.ebml.go(start)?;
        let element = self.ebml.next()?;
        loop {
            let child = self.ebml.next()?;
            match child.id {
                ebml::TIMESTAMP => {
                    return Ok(Cluster {
                        start,
                        data: element.data,
                        end: element.end,
                        time: self.ebml.unsigned(child)?,
                    });
                }
                ebml::SIMPLE_BLOCK | ebml::BLOCK_GROUP => {
                    return Err(ErrorKind::InvalidData.into());
                }
                _ => self.ebml.go(child.end)?,
            }
        }
    }

    fn scan(&mut self, from: u64, until: u64, found: &mut Found) -> Result<()> {
        self.ebml.go(from)?;
        let mut time = 0;
        while self.ebml.at() < until && found.wanted() {
            let element = self.ebml.next()?;
            match element.id {
                ebml::CLUSTER => continue,
                ebml::TIMESTAMP => time = self.ebml.unsigned(element)?,
                _ => {
                    if let Some(cue) = self.cue(element, time)? {
                        found.push(cue);
                    }
                }
            }
            self.ebml.go(element.end)?;
        }
        Ok(())
    }

    fn cue(&mut self, element: Element, time: u64) -> Result<Option<Cue>> {
        match element.id {
            ebml::SIMPLE_BLOCK => self.block(element, time),
            ebml::BLOCK_GROUP => {
                let mut cue: Option<Cue> = None;
                while self.ebml.at() < element.end {
                    let child = self.ebml.next()?;
                    match (child.id, &mut cue) {
                        (ebml::BLOCK, _) => {
                            cue = self.block(child, time)?;
                            if cue.is_none() {
                                return Ok(None);
                            }
                        }
                        (ebml::BLOCK_DURATION, Some(cue)) => {
                            cue.end = cue.start + self.ebml.unsigned(child)? as f64 * self.seconds;
                        }
                        _ => {}
                    }
                    self.ebml.go(child.end)?;
                }
                Ok(cue)
            }
            _ => Ok(None),
        }
    }

    fn block(&mut self, element: Element, time: u64) -> Result<Option<Cue>> {
        if self.ebml.variable()? != self.track {
            return Ok(None);
        }
        let start = time.saturating_add_signed(self.ebml.timecode()?.into()) as f64 * self.seconds;
        self.ebml.flags()?;
        let data = self.ebml.rest(element, LONGEST_CUE)?;
        let raw = String::from_utf8_lossy(&data);
        let text = if self.ass {
            ass_text(&raw)
        } else {
            raw.into_owned()
        };
        Ok(Some(Cue {
            start,
            end: start + LINGERING_CUE,
            text: text.trim().to_string(),
        }))
    }
}

fn outline<R: Read + Seek>(ebml: &mut Ebml<R>) -> Result<(u64, Vec<Point>)> {
    let segment = loop {
        let element = ebml.next()?;
        if element.id == ebml::SEGMENT {
            break element;
        }
        ebml.go(element.end)?;
    };
    let mut index = None;
    let first_cluster = loop {
        let element = ebml.next()?;
        match element.id {
            ebml::CLUSTER => break element.start,
            ebml::CUES => index = Some(element.start),
            ebml::SEEK_HEAD => {
                index = index.or(listed(ebml, element, ebml::CUES)?.map(|at| segment.data + at));
            }
            _ => {}
        }
        ebml.go(element.end)?;
    };
    let mut points = match index {
        Some(at) => points(ebml, at, segment.data).unwrap_or_default(),
        None => Vec::new(),
    };
    points.sort_by_key(|point| point.time);
    Ok((first_cluster, points))
}

fn listed<R: Read + Seek>(ebml: &mut Ebml<R>, head: Element, wanted: u32) -> Result<Option<u64>> {
    let mut place = None;
    ebml.children(head, |ebml, entry| {
        if entry.id != ebml::SEEK {
            return Ok(());
        }
        let (mut id, mut position) = (0, 0);
        ebml.children(entry, |ebml, field| {
            match field.id {
                ebml::SEEK_ID => id = ebml.unsigned(field)?,
                ebml::SEEK_POSITION => position = ebml.unsigned(field)?,
                _ => {}
            }
            Ok(())
        })?;
        if id == u64::from(wanted) {
            place = Some(position);
        }
        Ok(())
    })?;
    Ok(place)
}

fn points<R: Read + Seek>(ebml: &mut Ebml<R>, at: u64, segment: u64) -> Result<Vec<Point>> {
    ebml.go(at)?;
    let cues = ebml.next()?;
    if cues.id != ebml::CUES {
        return Err(ErrorKind::InvalidData.into());
    }
    let mut points = Vec::new();
    ebml.children(cues, |ebml, entry| {
        if entry.id != ebml::CUE_POINT {
            return Ok(());
        }
        let mut time = 0;
        ebml.children(entry, |ebml, field| {
            match field.id {
                ebml::CUE_TIME => time = ebml.unsigned(field)?,
                ebml::CUE_TRACK_POSITIONS => {
                    let mut point = Point {
                        time,
                        track: 0,
                        cluster: 0,
                        relative: None,
                    };
                    ebml.children(field, |ebml, field| {
                        match field.id {
                            ebml::CUE_TRACK => point.track = ebml.unsigned(field)?,
                            ebml::CUE_CLUSTER_POSITION => {
                                point.cluster = segment.saturating_add(ebml.unsigned(field)?);
                            }
                            ebml::CUE_RELATIVE_POSITION => {
                                point.relative = Some(ebml.unsigned(field)?);
                            }
                            _ => {}
                        }
                        Ok(())
                    })?;
                    points.push(point);
                }
                _ => {}
            }
            Ok(())
        })
    })?;
    Ok(points)
}

fn ass_text(line: &str) -> String {
    let text = line
        .splitn(ASS_TEXT_FIELD + 1, ',')
        .nth(ASS_TEXT_FIELD)
        .unwrap_or(line);
    let mut plain = String::with_capacity(text.len());
    let mut in_override = false;
    for character in text.chars() {
        match character {
            '{' => in_override = true,
            '}' => in_override = false,
            _ if !in_override => plain.push(character),
            _ => {}
        }
    }
    plain
        .replace("\\N", "\n")
        .replace("\\n", "\n")
        .replace("\\h", " ")
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::io::Cursor;

    use super::*;

    const VIDEO: u8 = 1;
    const TEXT: u8 = 2;

    fn element(id: u32, data: &[u8]) -> Vec<u8> {
        let id = id.to_be_bytes();
        let start = id.iter().position(|byte| *byte != 0).unwrap();
        let size = (1_u64 << 56 | data.len() as u64).to_be_bytes();
        [&id[start..], &size, data].concat()
    }

    fn number(id: u32, value: u64) -> Vec<u8> {
        element(id, &value.to_be_bytes())
    }

    fn block(track: u8, at: i16, data: &[u8]) -> Vec<u8> {
        [&[0x80 | track], &at.to_be_bytes()[..], &[0], data].concat()
    }

    fn cue(at: i16, text: &str) -> Vec<u8> {
        let block = element(ebml::BLOCK, &block(TEXT, at, text.as_bytes()));
        element(
            ebml::BLOCK_GROUP,
            &[block, number(ebml::BLOCK_DURATION, 2000)].concat(),
        )
    }

    /// A film of three clusters, twenty seconds each, with two cues starting
    /// together in the middle one.
    fn film(indexed: &[u8]) -> Vec<u8> {
        let picture = element(ebml::SIMPLE_BLOCK, &block(VIDEO, 0, &[0xA3; 9000]));
        let seek_head = |position| {
            let entry = [
                element(ebml::SEEK_ID, &ebml::CUES.to_be_bytes()),
                number(ebml::SEEK_POSITION, position),
            ];
            element(ebml::SEEK_HEAD, &element(ebml::SEEK, &entry.concat()))
        };
        let head = seek_head(0).len();
        let mut body = Vec::new();
        let mut index = Vec::new();
        for (count, texts) in [vec!["first"], vec!["second", "sign"], vec!["third"]]
            .into_iter()
            .enumerate()
        {
            let time = count as u64 * 20_000;
            let start = [number(ebml::TIMESTAMP, time), picture.clone()].concat();
            for track in indexed {
                let place = [
                    number(ebml::CUE_TRACK, u64::from(*track)),
                    number(ebml::CUE_CLUSTER_POSITION, (head + body.len()) as u64),
                    number(ebml::CUE_RELATIVE_POSITION, start.len() as u64),
                ];
                let place = element(ebml::CUE_TRACK_POSITIONS, &place.concat());
                let point = [number(ebml::CUE_TIME, time), place].concat();
                index.extend(element(ebml::CUE_POINT, &point));
            }
            let cues = texts
                .into_iter()
                .map(|text| cue(1000, text))
                .collect::<Vec<_>>();
            let cluster = [start, cues.concat(), picture.clone()].concat();
            body.extend(element(ebml::CLUSTER, &cluster));
        }
        let head = seek_head((head + body.len()) as u64);
        let index = element(ebml::CUES, &index);
        element(ebml::SEGMENT, &[head, body, index].concat())
    }

    fn read(film: Vec<u8>, position: f64) -> Vec<(f64, f64, String)> {
        let length = film.len() as u64;
        let cues = RefCell::new(Vec::new());
        let pass_on = |found: Vec<Cue>| cues.borrow_mut().extend(found);
        let wanted = || true;
        let mut found = Found::new(&pass_on, &wanted);
        Subtitles::new(Cursor::new(film), length, TEXT.into(), false, 0.001)
            .unwrap()
            .read(position, &mut found);
        let rest = found.rest();
        cues.into_inner()
            .into_iter()
            .chain(rest)
            .map(|cue| (cue.start, cue.end, cue.text))
            .collect()
    }

    fn expected() -> Vec<(f64, f64, String)> {
        vec![
            (41.0, 43.0, "third".into()),
            (1.0, 3.0, "first".into()),
            (21.0, 23.0, "second".into()),
            (21.0, 23.0, "sign".into()),
        ]
    }

    #[test]
    fn an_index_leads_to_every_cue_once_from_the_playing_position_on() {
        assert_eq!(read(film(&[VIDEO, TEXT]), 45.0), expected());
    }

    #[test]
    fn a_film_that_only_indexes_its_picture_is_read_from_the_playing_position_on() {
        assert_eq!(read(film(&[VIDEO]), 52.0), expected());
        let mut from_the_start = expected();
        from_the_start.rotate_left(1);
        assert_eq!(read(film(&[]), 52.0), from_the_start);
    }

    #[test]
    fn a_film_cut_short_keeps_the_cues_before_the_cut() {
        let mut cut = film(&[]);
        cut.truncate(cut.len() - 12_000);
        assert_eq!(read(cut, 0.0), expected()[1..]);
    }
}
