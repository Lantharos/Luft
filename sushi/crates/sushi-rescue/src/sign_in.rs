use anyhow::Result;
use sushi::ask::{self, question::Kind, question::QuestionFile};
use sushi::ipc::password::Secret;

use crate::greetd::{Asks, Failure, Greetd, Reply};

const WAY_QUESTION: &str = "Sign in with (";
const PASSWORD: &str = "password";
const RECOVERY_KEY: &str = "recovery key";

pub enum Outcome {
    SignedIn,
    Back,
    Refused(String),
}

fn ask(name: &str, wanted: &str, rejected: Option<String>) -> Option<Secret> {
    let (kind, title, placeholder) = if wanted.to_lowercase().contains(RECOVERY_KEY) {
        (Kind::RecoveryKey, "Enter your recovery key", "Recovery key")
    } else {
        (Kind::Password, name, "Password")
    };
    ask::answer(&QuestionFile {
        kind,
        title: title.to_owned(),
        placeholder: placeholder.to_owned(),
        rejected,
    })
}

pub fn run(greetd: &mut Greetd, user: &str, name: &str) -> Result<Outcome> {
    let mut rejected: Option<String> = None;
    let mut asked = false;
    let mut reply = greetd.begin(user)?;
    loop {
        reply = match reply {
            Reply::Success => return Ok(Outcome::SignedIn),
            Reply::Error {
                error_type,
                description,
            } => {
                eprintln!("{user} wasn't signed in: {description}");
                greetd.cancel()?;
                if !asked {
                    return Ok(Outcome::Refused(
                        rejected.unwrap_or_else(|| format!("{name} can't sign in right now.")),
                    ));
                }
                asked = false;
                rejected.get_or_insert_with(|| {
                    if error_type == Failure::AuthError {
                        "That isn't your password".to_owned()
                    } else {
                        "That didn't work. Try again.".to_owned()
                    }
                });
                greetd.begin(user)?
            }
            Reply::AuthMessage {
                auth_message_type,
                auth_message,
            } => match auth_message_type {
                Asks::Info => greetd.acknowledge()?,
                Asks::Error => {
                    rejected = Some(auth_message);
                    greetd.acknowledge()?
                }
                Asks::Visible if auth_message.starts_with(WAY_QUESTION) => {
                    greetd.respond(&Secret::from(PASSWORD))?
                }
                Asks::Visible => {
                    greetd.cancel()?;
                    return Ok(Outcome::Refused(format!(
                        "{name} has to sign in to Luft once before using Rescue."
                    )));
                }
                Asks::Secret => match ask(name, &auth_message, rejected.take()) {
                    Some(secret) => {
                        asked = true;
                        greetd.respond(&secret)?
                    }
                    None => {
                        greetd.cancel()?;
                        return Ok(Outcome::Back);
                    }
                },
            },
        };
    }
}
