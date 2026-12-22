use std::io::{self, Read, Write};
use std::os::unix::net::UnixStream;
use std::time::Duration;

pub fn change<T>(
    uid: u32,
    id: &str,
    material: Option<&[u8]>,
    save: impl FnOnce() -> io::Result<T>,
) -> io::Result<T> {
    if id.len() != 24 || material.is_some_and(|bytes| bytes.len() != 32) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut stream = UnixStream::connect("/run/trustd/password")?;
    stream.set_write_timeout(Some(Duration::from_secs(10)))?;
    stream.set_read_timeout(Some(Duration::from_secs(180)))?;
    stream.write_all(if material.is_some() { b"A" } else { b"R" })?;
    stream.write_all(&uid.to_be_bytes())?;
    stream.write_all(id.as_bytes())?;
    if let Some(secret) = material {
        stream.write_all(secret)?;
        expect(&mut stream, b'R')?;
        let saved = save()?;
        stream.write_all(b"Y")?;
        expect(&mut stream, b'D')?;
        return Ok(saved);
    }
    expect(&mut stream, b'D')?;
    save()
}

fn expect(stream: &mut UnixStream, expected: u8) -> io::Result<()> {
    let mut answer = [0];
    stream.read_exact(&mut answer)?;
    if answer[0] != expected {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(())
}
