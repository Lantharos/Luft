#[path = "../../../security/crates/sign-in/daemon/src/bus/storage.rs"]
mod devices;
#[path = "../../../security/crates/greeter/src/password/storage.rs"]
mod storage;

use std::os::fd::OwnedFd;
use std::os::unix::net::UnixListener;
use std::process::Command;
use std::thread;

const ID: &str = "123456781234567812345678";
const SECRET: &[u8; 32] = b"01234567890123456789012345678901";

fn main() {
    assert!(
        std::fs::read_to_string("/proc/cmdline")
            .unwrap()
            .split_whitespace()
            .any(|word| word == "luft.migration-vm")
    );
    let revoke = std::env::args().nth(1).as_deref() == Some("revoke");
    let path = "/run/trustd/password";
    let socket = UnixListener::bind(path).unwrap();
    let server = thread::spawn(move || {
        for attempt in 0..if revoke { 1 } else { 3 } {
            let (stream, _) = socket.accept().unwrap();
            let status = Command::new("/bin/trustctl")
                .args(["encryption", "change-login"])
                .stdin(OwnedFd::from(stream.try_clone().unwrap()))
                .stdout(OwnedFd::from(stream))
                .status()
                .unwrap();
            assert_eq!(status.success(), revoke || attempt != 0);
        }
        std::fs::remove_file(path).unwrap();
    });
    if revoke {
        devices::change(1000, ID, None, || Ok(())).unwrap();
        server.join().unwrap();
        return;
    }
    let failed = devices::change(1000, ID, Some(&[b'1'; 32]), || {
        Err::<(), _>(std::io::Error::other("Could not save the sign-in record"))
    });
    assert!(failed.is_err());
    devices::change(1000, ID, Some(SECRET), || Ok(())).unwrap();
    let status = storage::change(1000, c"owner-password", c"replacement-password", || {
        Command::new("/bin/login-test")
            .arg("change")
            .status()
            .unwrap()
            .code()
            .unwrap()
    })
    .unwrap();
    server.join().unwrap();
    assert_eq!(status, 0);
    println!("Password changed");
}
