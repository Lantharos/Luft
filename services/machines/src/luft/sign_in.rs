//! Signing a Luft machine in at its login screen, the way a person would.

use std::time::Duration;

use anyhow::Result;
use luft_machines::types::{Account, Command};

use crate::guest;
use crate::qemu::input;
use crate::qemu::run::Run;

/// How often the password is typed: what comes before the login screen
/// takes keys is lost, and a guest still busy starting may not answer.
const ATTEMPTS: u32 = 8;
const LOOK_UP: Duration = Duration::from_millis(300);
const SIGNED_IN: &str = r#"
timeout 10 busctl wait org.freedesktop.login1 /org/freedesktop/login1 org.freedesktop.login1.Manager UserNew &
loginctl show-user "$1" && exit
wait $!
loginctl show-user "$1""#;
const SETTLED: &str = r#"
uid=$(id -u "$1")
systemctl start "user@$uid.service" &&
runuser -u "$1" -- gdbus wait --address "unix:path=/run/user/$uid/bus" --timeout 120 org.freedesktop.Notifications &&
sleep 5"#;

async fn succeeds(run: &Run, script: &str, user: &str) -> Result<bool> {
    let argv = ["sh", "-c", script, "sh", user].map(str::to_owned).into();
    let command = Command {
        argv,
        ..Command::default()
    };
    Ok(guest::quietly(run, command).await? == 0)
}

async fn enter(run: &Run, password: &str) -> Result<()> {
    let (down, up) = input::chord(&["esc".to_owned()]);
    run.input(down).await?;
    run.input(up).await?;
    tokio::time::sleep(LOOK_UP).await;
    for keys in input::typing(&format!("{password}\n")) {
        run.input(keys).await?;
    }
    Ok(())
}

/// Signs `account` in and waits until its desktop is up and has settled.
/// Returns whether it is.
pub async fn sign_in(run: &Run, account: &Account) -> Result<bool> {
    for _ in 0..ATTEMPTS {
        enter(run, &account.password).await?;
        let signed_in = succeeds(run, SIGNED_IN, &account.user).await;
        if signed_in.unwrap_or(false) {
            return succeeds(run, SETTLED, &account.user).await;
        }
    }
    Ok(false)
}
