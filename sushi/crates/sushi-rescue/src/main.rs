mod greetd;
mod people;
mod sign_in;
mod terminal;

use std::path::Path;
use std::process::ExitCode;
use std::time::Duration;

use anyhow::{Result, bail};
use sushi::{ask, system};

use greetd::Greetd;
use people::{Chosen, People};
use sign_in::Outcome;

const SIGNED_IN: &str = "/run/trustd/signed-in";
const RETRY_WAIT: Duration = Duration::from_secs(2);

fn main() -> ExitCode {
    let finished = match std::env::args().nth(1).as_deref() {
        None => greet(),
        Some("terminal") => terminal::open(),
        Some(argument) => Err(anyhow::anyhow!("{argument} isn't something Rescue can do")),
    };
    match finished {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error:#}");
            ExitCode::FAILURE
        }
    }
}

/// Runs as greetd's greeter. greetd starts it again once someone's terminal closes, and by then
/// their files were open, so the computer restarts.
fn greet() -> Result<()> {
    if Path::new(SIGNED_IN).exists() {
        system::restart();
    }
    let people = People::here();
    let mut greetd = Greetd::connect()?;
    let mut next = people.only();
    let mut refused: Option<String> = None;
    loop {
        let user = match next.take() {
            Some(user) => user,
            None => match people.choose(refused.take().as_deref()) {
                Some(Chosen::User(user)) => user,
                Some(Chosen::Restart) => system::restart(),
                None => {
                    std::thread::sleep(RETRY_WAIT);
                    continue;
                }
            },
        };
        match sign_in::run(&mut greetd, &user, people.name(&user))? {
            Outcome::SignedIn => break,
            Outcome::Back => {}
            Outcome::Refused(reason) => refused = Some(reason),
        }
    }
    if !greetd.start(&terminal::command())? {
        bail!("greetd didn't start the terminal");
    }
    ask::leave();
    Ok(())
}
