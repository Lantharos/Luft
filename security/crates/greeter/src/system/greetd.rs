use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use luft_policy::{KIOSK_LEFT, Policy};
use luft_sessions::Session;
use luft_storage::unclaimed::WaitingFor;
use luft_storage::{encrypted_homes, trusted_home};
use toml_edit::{DocumentMut, Item, Table, TomlError, value};

use super::users;
use crate::files::{self, Readers, write_atomically};

const DEFAULTS: &str = "/usr/lib/luft-greeter/greetd.toml";
const INITIAL_SESSION_FILE: &str = "initial-session.toml";
const INITIAL_SESSION: &str = "initial_session";

pub struct InitialSession<'a> {
    pub user: &'a str,
    pub session: &'a Session,
}

struct Login {
    session: Table,
    kiosk: bool,
}

pub struct Greetd {
    initial_session: PathBuf,
}

impl Greetd {
    pub fn new(state_dir: &Path) -> Self {
        Self {
            initial_session: state_dir.join(INITIAL_SESSION_FILE),
        }
    }

    pub fn automatic_login(&self) -> String {
        self.initial_session()
            .and_then(|login| login.session.get("user")?.as_str().map(str::to_owned))
            .unwrap_or_default()
    }

    pub fn set_initial_session(&self, session: Option<InitialSession>) -> io::Result<()> {
        let Some(InitialSession { user, session }) = session else {
            return files::remove(&self.initial_session);
        };
        let mut document = DocumentMut::new();
        document["user"] = value(user);
        document["command"] = value(format!(
            "env {} {}",
            session.environment().join(" "),
            session.command()
        ));
        write_atomically(
            &self.initial_session,
            document.to_string().as_bytes(),
            Readers::Everyone,
        )
    }

    pub fn write_config(&self, path: &Path) -> io::Result<()> {
        let defaults = fs::read_to_string(DEFAULTS)?;
        let config = with_initial_session(&defaults, self.initial_session())
            .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))?;
        write_atomically(path, config.as_bytes(), Readers::Everyone)
    }

    fn initial_session(&self) -> Option<Login> {
        if Path::new("/run/luft-sign-in/migration")
            .try_exists()
            .unwrap_or(true)
        {
            return None;
        }
        if WaitingFor::running().is_some() {
            return self.kept_session();
        }
        let policy = Policy::load();
        if let Some((account, _)) = policy.kiosk.running()
            && !Path::new(KIOSK_LEFT).exists()
            && !(encrypted_homes() && users::is_regular(account))
            && users::home(account).is_some_and(|home| trusted_home(&home))
        {
            return kiosk(account).map(|session| Login {
                session,
                kiosk: true,
            });
        }
        if encrypted_homes() || !policy.accounts.automatic_sign_in {
            return None;
        }
        self.kept_session()
    }

    fn kept_session(&self) -> Option<Login> {
        let text = match fs::read_to_string(&self.initial_session) {
            Ok(text) => text,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return None,
            Err(error) => {
                eprintln!("Couldn't read {}: {error}", self.initial_session.display());
                return None;
            }
        };
        match text.parse::<DocumentMut>() {
            Ok(document) => complete(document.as_table()).map(|session| Login {
                session,
                kiosk: false,
            }),
            Err(error) => {
                eprintln!("Ignoring {}: {error}", self.initial_session.display());
                None
            }
        }
    }
}

/// The kiosk's account signed in by itself into Kestrel, which shows it only the kiosk.
fn kiosk(account: &str) -> Option<Table> {
    let sessions = luft_sessions::discover();
    let mut session = luft_sessions::preferred(&sessions, "")?.clone();
    session.desktop_names.insert_str(0, "Luft-Kiosk:");
    let mut table = Table::new();
    table["user"] = value(account);
    table["command"] = value(format!(
        "env {} LUFT_KIOSK=1 {}",
        session.environment().join(" "),
        session.command()
    ));
    Some(table)
}

fn complete(session: &Table) -> Option<Table> {
    let mut table = Table::new();
    for key in ["user", "command"] {
        table[key] = value(session.get(key)?.as_str()?);
    }
    Some(table)
}

fn with_initial_session(defaults: &str, login: Option<Login>) -> Result<String, TomlError> {
    let mut document = defaults.parse::<DocumentMut>()?;
    if let Some(Login { session, kiosk }) = login {
        if kiosk {
            document["general"]["runfile"] = value("/run/greetd/kiosk.run");
        }
        document[INITIAL_SESSION] = Item::Table(session);
    }
    Ok(document.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    const DEFAULTS: &str = "\
# Luft's greetd configuration
[general]
source_profile = false

[terminal]
vt = 1 # the first console

[default_session]
command = \"/usr/bin/luft-greeter\"
user = \"greetd\"
";

    fn session(text: &str) -> Option<Login> {
        complete(text.parse::<DocumentMut>().unwrap().as_table()).map(|session| Login {
            session,
            kiosk: false,
        })
    }

    #[test]
    fn adds_the_initial_session_to_the_defaults() {
        let config = with_initial_session(
            DEFAULTS,
            session("user = \"mara\"\ncommand = \"env XDG_SESSION_TYPE=wayland kestrel\"\n"),
        )
        .unwrap();
        assert_eq!(
            config,
            format!(
                "{DEFAULTS}\n[initial_session]\nuser = \"mara\"\n\
                 command = \"env XDG_SESSION_TYPE=wayland kestrel\"\n"
            )
        );
        assert_eq!(with_initial_session(DEFAULTS, None).unwrap(), DEFAULTS);
    }

    #[test]
    fn a_kiosk_signs_in_again_after_greetd_restarts() {
        let login = session("user = \"till\"\ncommand = \"kestrel\"\n").map(|login| Login {
            kiosk: true,
            ..login
        });
        let config = with_initial_session(DEFAULTS, login).unwrap();
        assert!(
            config.contains(
                "[general]\nsource_profile = false\nrunfile = \"/run/greetd/kiosk.run\"\n"
            )
        );
    }

    #[test]
    fn leaves_out_an_initial_session_without_a_user_or_command() {
        assert!(session("user = \"mara\"\n").is_none());
        assert!(session("command = \"kestrel\"\nuser = 7\n").is_none());
    }
}
