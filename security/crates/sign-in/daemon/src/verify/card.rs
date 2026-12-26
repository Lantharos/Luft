use std::time::{Duration, Instant};

use luft_sign_in_wire::{Notice, Problem, Question, Reply, Token};
use zeroize::Zeroizing;

use super::conversation::Conversation;
use crate::card::pcsc::Readers;
use crate::card::{self, Error, Found};
use crate::rules::Rules;
use crate::store::{SmartCard, Store};

const PATIENCE: Duration = Duration::from_secs(120);

pub fn problem(error: Error) -> Problem {
    match error {
        Error::WrongPin => Problem::WrongPin { tries_left: None },
        Error::Blocked => Problem::Blocked,
        Error::Failed(reason) => Problem::Failed(reason),
    }
}

/// Looks for an enrolled card in a reader. With `wait`, asks for it when
/// none is in yet, and waits for it; without, it skips.
fn find(
    conversation: &mut Conversation,
    cards: &[SmartCard],
    wait: bool,
) -> Result<(Found, SmartCard), Reply> {
    let started = Instant::now();
    let mut asked = false;
    loop {
        let readers = if wait { Readers::connect() } else { None };
        let seen = readers.as_ref().and_then(Readers::seen);
        for found in card::inserted().unwrap_or_default() {
            if let Some(card) = cards
                .iter()
                .find(|card| card.certificate == found.certificate)
            {
                return Ok((found, card.clone()));
            }
        }
        if !wait {
            return Err(Reply::Skipped);
        }
        if !asked {
            asked = true;
            conversation
                .tell(Notice::InsertCard)
                .map_err(|_| Reply::Refused(Problem::TimedOut))?;
        }
        let left = PATIENCE.saturating_sub(started.elapsed());
        if conversation.gone() || left.is_zero() {
            return Err(Reply::Refused(Problem::TimedOut));
        }
        let (Some(readers), Some(seen)) = (readers, seen) else {
            return Err(Reply::Refused(Problem::Failed(
                "couldn't reach pcscd".into(),
            )));
        };
        conversation
            .cancellable(|| readers.stop(), || readers.wait_for_change(&seen, left))
            .map_err(|error| Reply::Refused(Problem::Failed(error.to_string())))?;
    }
}

fn pin(conversation: &mut Conversation) -> Result<Zeroizing<String>, Reply> {
    conversation
        .ask(Question::CardPin)
        .map(|pin| Zeroizing::new(String::from_utf8_lossy(pin.expose()).into_owned()))
        .map_err(|_| Reply::Refused(Problem::TimedOut))
}

fn prove(
    found: &Found,
    pin: &str,
    enrolled: Option<&SmartCard>,
) -> Result<Option<Zeroizing<Vec<u8>>>, Reply> {
    card::prove(found, pin, enrolled.and_then(|card| card.wrap.as_ref()))
        .map_err(|error| Reply::Refused(problem(error)))
}

/// Signs in with a card someone enrolled, telling `signed_in` which card it
/// was and the reader it's in.
pub fn verify(
    conversation: &mut Conversation,
    uid: u32,
    rules: &Rules,
    signed_in: impl FnOnce(&SmartCard, &str),
) -> Reply {
    let person = match Store::system().person(uid) {
        Ok(person) => person,
        Err(error) => return Reply::Refused(Problem::Failed(error.to_string())),
    };
    let locked = crate::ways::locked(uid);
    let cards = rules.login(&person, locked).cards;
    if cards.is_empty() {
        return Reply::Refused(Problem::NothingEnrolled);
    }
    let attempt = find(conversation, &cards, true).and_then(|(found, enrolled)| {
        let secret = prove(&found, &pin(conversation)?, Some(&enrolled))?;
        if locked && secret.is_none() {
            return Err(Reply::Refused(Problem::Failed(
                "the card didn't return a storage secret".into(),
            )));
        }
        Ok((found, enrolled, secret))
    });
    match attempt {
        Ok((found, enrolled, secret)) => {
            signed_in(&enrolled, &found.reader);
            Reply::Verified(secret.map(|secret| Token {
                id: enrolled.id.clone(),
                secret: secret.to_vec().into(),
                enrolled: person.enrolled(),
            }))
        }
        Err(reply) => reply,
    }
}

/// Confirms it's the person for an administrator's prompt, without the
/// secret that unlocks the keyring. Without `wait`, only a card in a reader
/// already counts. An empty PIN skips to the next way.
pub fn confirm(conversation: &mut Conversation, cards: &[SmartCard], wait: bool) -> Reply {
    let attempt = find(conversation, cards, wait).and_then(|(found, _)| {
        let pin = pin(conversation)?;
        if pin.is_empty() {
            return Err(Reply::Skipped);
        }
        prove(&found, &pin, None)
    });
    match attempt {
        Ok(_) => Reply::Verified(None),
        Err(reply) => reply,
    }
}
