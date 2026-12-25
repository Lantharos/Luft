use crate::anticheat::Readiness;
use crate::cli::reported::{self, Disk};
use crate::disk::unlock::generations;
use crate::keys::mok;
use crate::service::status;
use crate::system::secrets::secret::Secret;

const WORD_COLUMNS: usize = 3;

fn yes_no(value: bool) -> &'static str {
    if value { "yes" } else { "no" }
}

pub fn status() {
    let status = status::gather();
    println!("Secure Boot        {}", status.secure_boot.name());
    if status.tpm.present {
        println!(
            "TPM                {} ({})",
            status.tpm.version,
            if status.tpm.usable {
                "ready"
            } else {
                &status.tpm.reason
            }
        );
    } else {
        println!("TPM                none. {}", status.tpm.reason);
    }
    for generation in generations::beyond_the_tpm().unwrap_or_default() {
        println!(
            "                   It can't check policy key {generation}, so it won't unlock the disk for startup images signed with that key alone."
        );
    }
    let key = &status.signing_key;
    println!("Luft key           {}", key.enrollment.name());
    if let Some(next_key) = key.next_key {
        println!("Luft's next key    {}", next_key.name());
    }
    if key.missed > 0 {
        println!(
            "                   not added at the last {}",
            if key.missed == 1 {
                "restart".to_owned()
            } else {
                format!("{} restarts", key.missed)
            }
        );
    }
    if !key.reason.is_empty() {
        println!("                   {}", key.reason);
    }
    println!(
        "Signed startup     installed: {}, this boot: {}",
        yes_no(status.startup.installed),
        yes_no(status.startup.measured)
    );
    let disk = if rustix::process::geteuid().is_root() {
        status.disk.map(|disk| Disk {
            device: disk.device,
            encrypted: disk.encrypted,
            unlock: disk.unlock.into_iter().map(str::to_owned).collect(),
            recovery_key_stored: disk.recovery_key_stored,
            tpm_refused: disk.tpm_refused,
        })
    } else {
        reported::disk().ok()
    };
    match disk {
        Some(disk) => {
            println!(
                "Disk               {} {}",
                disk.device,
                if disk.encrypted {
                    "encrypted"
                } else {
                    "not encrypted"
                }
            );
            if !disk.unlock.is_empty() {
                println!("Unlocks with       {}", disk.unlock.join(", "));
            }
            println!("Recovery key kept  {}", yes_no(disk.recovery_key_stored));
            if disk.tpm_refused {
                println!("                   The TPM didn't unlock the disk at this startup.");
            }
        }
        None => println!("Disk               unknown"),
    }
}

pub fn recovery_key(key: &Secret) {
    println!();
    println!("Recovery key:");
    println!();
    let words: Vec<&str> = key.text().split(' ').collect();
    if words.len() > 1 {
        for (index, row) in words.chunks(WORD_COLUMNS).enumerate() {
            let line: Vec<String> = row
                .iter()
                .enumerate()
                .map(|(column, word)| {
                    format!("{:>2}  {word:<10}", index * WORD_COLUMNS + column + 1)
                })
                .collect();
            println!("    {}", line.join("  ").trim_end());
        }
        println!();
    }
    println!("    {}", key.text());
    println!();
    println!("Keep it somewhere other than this computer. It unlocks the disk when the TPM can't.");
}

fn blue_screen_steps(choice: &str, question: &str, code: &str) {
    println!(
        "Restart the computer. A blue screen says \"Press any key to perform MOK management\" and waits {} seconds. Press any key, then:",
        mok::BLUE_SCREEN_SECONDS
    );
    println!("  1. Choose \"{choice}\"");
    println!("  2. Choose \"Continue\"");
    println!("  3. At \"{question}\", choose \"Yes\"");
    println!("  4. At \"Password:\", type {code} and press Enter");
    println!("  5. Choose \"Reboot\"");
}

pub fn enrollment_steps(code: &str) {
    blue_screen_steps("Enroll MOK", "Enroll the key(s)?", code);
}

pub fn removal_steps(code: &str) {
    blue_screen_steps("Delete MOK", "Delete the key(s)?", code);
}

pub fn anti_cheat(readiness: &Readiness, other_keys: &[String]) {
    for check in &readiness.checks {
        match &check.missing {
            None => println!("ok    {}", check.name),
            Some(missing) => println!("no    {}: {missing}", check.name),
        }
    }
    println!();
    if !other_keys.is_empty() {
        println!("Keys added from elsewhere: {}", other_keys.join(", "));
        println!("trustctl secure-boot remove-others removes them at the next restart.");
    } else if readiness.ready() {
        println!("Ready for games with anti-cheat.");
    }
    if readiness.uses_luft_key {
        println!(
            "Luft starts with its own key, which Epic hasn't added to its list of well-known keys yet. There's nothing to change on this computer for that."
        );
    }
}
