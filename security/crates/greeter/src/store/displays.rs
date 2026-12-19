use std::fs::File;
use std::io::Read;
use std::os::fd::OwnedFd;

use crate::error::Error;

const MAX_BYTES: u64 = 256 << 10;

pub fn prepare(source: OwnedFd) -> Result<Vec<u8>, Error> {
    let unreadable = || Error::invalid("The display arrangement can't be read");
    let mut file = File::from(source);
    if !file.metadata().map_err(|_| unreadable())?.is_file() {
        return Err(unreadable());
    }
    let mut contents = Vec::new();
    (&mut file)
        .take(MAX_BYTES + 1)
        .read_to_end(&mut contents)
        .map_err(|_| unreadable())?;
    let text = std::str::from_utf8(&contents).map_err(|_| unreadable())?;
    if contents.len() as u64 > MAX_BYTES || contents.is_empty() || !text.lines().all(placement) {
        return Err(unreadable());
    }
    Ok(contents)
}

fn placement(line: &str) -> bool {
    let fields: Vec<_> = line.split('\t').collect();
    let [
        set,
        id,
        x,
        y,
        scale,
        width,
        height,
        rate,
        transform,
        enabled,
        adaptive,
    ] = fields.as_slice()
    else {
        return false;
    };
    !id.is_empty()
        && set.contains(id)
        && [x, y]
            .into_iter()
            .all(|pos| matches!(pos.parse::<i32>(), Ok(-1_000_000..=1_000_000)))
        && matches!(scale.parse::<u32>(), Ok(1..=480))
        && [width, height]
            .into_iter()
            .all(|size| matches!(size.parse::<u32>(), Ok(1..=65535)))
        && rate.parse::<u32>().is_ok()
        && matches!(transform.parse::<u32>(), Ok(0..=7))
        && matches!(*enabled, "0" | "1")
        && matches!(*adaptive, "0" | "1")
}
