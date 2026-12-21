#[path = "../../../security/crates/greeter/src/password/storage.rs"]
mod storage;

use std::os::fd::OwnedFd;
use std::os::unix::net::UnixListener;
use std::process::Command;
use std::thread;

fn main() {
    assert!(
        std::fs::read_to_string("/proc/cmdline")
            .unwrap()
            .split_whitespace()
            .any(|word| word == "luft.migration-vm")
    );
    let socket = UnixListener::bind("/run/trustd/password").unwrap();
    let server = thread::spawn(move || {
        let (stream, _) = socket.accept().unwrap();
        let status = Command::new("/bin/trustctl")
            .args(["encryption", "change-login"])
            .stdin(OwnedFd::from(stream.try_clone().unwrap()))
            .stdout(OwnedFd::from(stream))
            .status()
            .unwrap();
        assert!(status.success());
    });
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
