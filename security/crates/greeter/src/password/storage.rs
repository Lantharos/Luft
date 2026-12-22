use std::ffi::CStr;
use std::io::{self, Read, Write};
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::time::Duration;

fn expect(stream: &mut UnixStream, expected: u8) -> io::Result<()> {
    let mut answer = [0];
    stream.read_exact(&mut answer)?;
    if answer[0] == expected {
        Ok(())
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

pub fn change(
    uid: u32,
    current: &CStr,
    new: &CStr,
    apply: impl FnOnce() -> i32,
) -> io::Result<i32> {
    if !Path::new("/sysroot/luft-accounts").try_exists()? {
        return Ok(apply());
    }
    let mut stream = UnixStream::connect("/run/trustd/password")?;
    stream.set_write_timeout(Some(Duration::from_secs(10)))?;
    stream.set_read_timeout(Some(Duration::from_secs(180)))?;
    stream.write_all(b"P")?;
    stream.write_all(&uid.to_be_bytes())?;
    for secret in [current, new] {
        let bytes = secret.to_bytes();
        stream.write_all(&(bytes.len() as u32).to_be_bytes())?;
        stream.write_all(bytes)?;
    }
    expect(&mut stream, b'R')?;
    let status = apply();
    stream.write_all(if status == 0 { b"Y" } else { b"N" })?;
    expect(&mut stream, b'D')?;
    Ok(status)
}
