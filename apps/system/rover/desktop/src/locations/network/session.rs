use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};

use gio::prelude::*;
use serde::{Deserialize, Serialize};
use specta::Type;
use tokio::sync::oneshot;

use super::mounts;

static NEXT_REQUEST: AtomicU32 = AtomicU32::new(1);

thread_local! {
    static WAITING: RefCell<HashMap<u32, gio::MountOperation>> = RefCell::new(HashMap::new());
}

/// What a server wants to know before it lets anyone in.
#[derive(Serialize, Type)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "kind"
)]
pub enum NetworkAsk {
    Password {
        id: u32,
        message: String,
        user: String,
        domain: String,
        needs_user: bool,
        needs_domain: bool,
        needs_password: bool,
        anonymous: bool,
        saving: bool,
    },
    Question {
        id: u32,
        message: String,
        choices: Vec<String>,
    },
    /// Nothing more.
    Done { id: u32 },
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Answer {
    id: u32,
    cancelled: bool,
    user: Option<String>,
    domain: Option<String>,
    password: Option<String>,
    anonymous: bool,
    remember: bool,
    choice: Option<i32>,
}

pub fn respond(answer: Answer) {
    let Some(operation) = WAITING.with_borrow(|waiting| waiting.get(&answer.id).cloned()) else {
        return;
    };
    if answer.cancelled {
        operation.reply(gio::MountOperationResult::Aborted);
        return;
    }
    if let Some(choice) = answer.choice {
        operation.set_choice(choice);
    }
    if let Some(user) = &answer.user {
        operation.set_username(Some(user));
    }
    if let Some(domain) = &answer.domain {
        operation.set_domain(Some(domain));
    }
    if let Some(password) = &answer.password {
        operation.set_password(Some(password));
    }
    operation.set_anonymous(answer.anonymous);
    operation.set_password_save(if answer.remember {
        gio::PasswordSave::Permanently
    } else {
        gio::PasswordSave::Never
    });
    operation.reply(gio::MountOperationResult::Handled);
}

/// Connects to the server a folder is on. Gives whether that worked, and not an error when whoever
/// was asked something didn't want to answer.
pub async fn mount(
    folder: &gio::File,
    cancel: &gio::Cancellable,
    ask: impl Fn(NetworkAsk) + Clone + 'static,
) -> Result<bool, String> {
    let id = NEXT_REQUEST.fetch_add(1, Ordering::Relaxed);
    let operation = operation(id, ask.clone());
    WAITING.with_borrow_mut(|waiting| waiting.insert(id, operation.clone()));
    let (done, mounted) = oneshot::channel();
    folder.mount_enclosing_volume(
        gio::MountMountFlags::NONE,
        Some(&operation),
        Some(cancel),
        move |result| {
            WAITING.with_borrow_mut(|waiting| waiting.remove(&id));
            ask(NetworkAsk::Done { id });
            let _ = done.send(result);
        },
    );
    match mounted.await.expect("mounting always ends") {
        Err(error) if error.matches(gio::IOErrorEnum::FailedHandled) => Ok(false),
        Err(error) if !error.matches(gio::IOErrorEnum::AlreadyMounted) => {
            Err(mounts::explain(folder, &error))
        }
        _ => Ok(true),
    }
}

/// Keeps GIO from turning a question down before someone has seen it.
fn answer_later(operation: &gio::MountOperation, question: &str) {
    operation.stop_signal_emission_by_name(question);
}

fn operation(id: u32, events: impl Fn(NetworkAsk) + Clone + 'static) -> gio::MountOperation {
    let operation = gio::MountOperation::new();
    let asking = events.clone();
    operation.connect_ask_password(move |operation, message, user, domain, flags| {
        answer_later(operation, "ask-password");
        asking(NetworkAsk::Password {
            id,
            message: message.to_owned(),
            user: user.to_owned(),
            domain: domain.to_owned(),
            needs_user: flags.contains(gio::AskPasswordFlags::NEED_USERNAME),
            needs_domain: flags.contains(gio::AskPasswordFlags::NEED_DOMAIN),
            needs_password: flags.contains(gio::AskPasswordFlags::NEED_PASSWORD),
            anonymous: flags.contains(gio::AskPasswordFlags::ANONYMOUS_SUPPORTED),
            saving: flags.contains(gio::AskPasswordFlags::SAVING_SUPPORTED),
        });
    });
    operation.connect_local("ask-question", false, move |values| {
        if let Ok(operation) = values[0].get::<gio::MountOperation>() {
            answer_later(&operation, "ask-question");
        }
        let message = values
            .get(1)
            .and_then(|value| value.get::<String>().ok())
            .unwrap_or_default();
        let choices = values
            .get(2)
            .and_then(|value| value.get::<Vec<String>>().ok())
            .unwrap_or_default();
        events(NetworkAsk::Question {
            id,
            message,
            choices,
        });
        None
    });
    operation
}
