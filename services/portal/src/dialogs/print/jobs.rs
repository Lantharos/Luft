use std::cell::RefCell;
use std::collections::HashMap;
use std::fs::File;
use std::os::fd::{AsFd, OwnedFd};
use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;
use luft_i18n::t;
use rustix::fs::{MemfdFlags, SeekFrom, memfd_create, seek};

use super::printers;
use crate::L10N;
use crate::dialogs::roof;
use crate::portal::{ENDED, Results, SUCCESS, option};

const TOKEN_LIFETIME_SECONDS: u32 = 300;
const SETTINGS_APP: &str = "com.lantharos.settings";

pub struct Job {
    pub app_id: String,
    pub printer: String,
    pub description: String,
    pub options: Results,
    pub by_hand: bool,
}

pub struct Jobs {
    connection: gio::DBusConnection,
    prepared: Rc<RefCell<HashMap<u32, Job>>>,
}

impl Jobs {
    pub fn new(connection: gio::DBusConnection) -> Self {
        Self {
            connection,
            prepared: Rc::default(),
        }
    }

    pub fn remember(&self, job: Job) -> u32 {
        let mut prepared = self.prepared.borrow_mut();
        let mut token = 0;
        while token == 0 || prepared.contains_key(&token) {
            token = glib::random_int();
        }
        prepared.insert(token, job);
        let forget = self.prepared.clone();
        glib::timeout_add_seconds_local_once(TOKEN_LIFETIME_SECONDS, move || {
            forget.borrow_mut().remove(&token);
        });
        token
    }

    pub fn take(&self, app_id: &str, token: u32) -> Option<Job> {
        let mut prepared = self.prepared.borrow_mut();
        prepared.get(&token).filter(|job| job.app_id == app_id)?;
        prepared.remove(&token)
    }

    pub async fn submit(&self, handle: &str, document: OwnedFd, job: &Job) -> u32 {
        if !job.by_hand {
            return self.send(&document, job, job.options.clone()).await;
        }
        let kept = match gio::spawn_blocking(move || rewindable(document)).await {
            Ok(Ok(kept)) => kept,
            Ok(Err(error)) => {
                eprintln!("luft-portal: couldn't keep the document to print both sides: {error}");
                return ENDED;
            }
            Err(_) => return ENDED,
        };
        let mut single = job.options.clone();
        single.insert("copies".into(), 1_i32.to_variant());
        let copies = option::<i32>(&job.options, "copies")
            .unwrap_or(1)
            .clamp(1, 100);
        for _ in 0..copies {
            let printed = self.both_sides(handle, &kept, job, &single).await;
            if printed != SUCCESS {
                return printed;
            }
        }
        SUCCESS
    }

    async fn both_sides(
        &self,
        handle: &str,
        document: &OwnedFd,
        job: &Job,
        options: &Results,
    ) -> u32 {
        for (side, pages) in ["odd", "even"].into_iter().enumerate() {
            if side == 1 {
                let turned = roof::confirm(
                    &self.connection,
                    handle,
                    "TurnPages",
                    (handle, &job.description).to_variant(),
                )
                .await;
                let response = roof::response(turned, "to turn the pages over");
                if response != SUCCESS {
                    return response;
                }
            }
            if let Err(error) = seek(document, SeekFrom::Start(0)) {
                eprintln!("luft-portal: couldn't rewind the document: {error}");
                return ENDED;
            }
            let mut side = options.clone();
            side.insert("page-set".into(), pages.to_variant());
            let printed = self.send(document, job, side).await;
            if printed != SUCCESS {
                return printed;
            }
        }
        SUCCESS
    }

    async fn send(&self, document: &OwnedFd, job: &Job, options: Results) -> u32 {
        let from = app_name(&job.app_id);
        let title = match &from {
            Some(app) => t!(L10N, "print-job-name-from-app", appName = app.as_str()),
            None => t!(L10N, "print-job-name"),
        };
        let submitted = printers::submit(
            &self.connection,
            &job.printer,
            document.as_fd(),
            &title,
            &options,
        )
        .await;
        match submitted {
            Ok(()) => SUCCESS,
            Err(error) => {
                eprintln!("luft-portal: couldn't print on {}: {error}", job.printer);
                notify_failure(&self.connection, &job.description, from.as_deref());
                ENDED
            }
        }
    }
}

pub fn app_name(app_id: &str) -> Option<String> {
    if app_id.is_empty() {
        return None;
    }
    let name = gio_unix::DesktopAppInfo::new(&format!("{app_id}.desktop"))
        .map(|info| info.name().to_string());
    Some(name.unwrap_or_else(|| app_id.to_owned()))
}

const MAX_PRINT_BYTES: u64 = 512 * 1024 * 1024;

fn rewindable(document: OwnedFd) -> std::io::Result<OwnedFd> {
    use std::io::Read;
    let mut kept = File::from(memfd_create("print", MemfdFlags::CLOEXEC)?);
    let copied = std::io::copy(
        &mut File::from(document).take(MAX_PRINT_BYTES + 1),
        &mut kept,
    )?;
    if copied > MAX_PRINT_BYTES {
        return Err(std::io::Error::new(
            std::io::ErrorKind::FileTooLarge,
            "the print document is too large",
        ));
    }
    Ok(kept.into())
}

fn notify_failure(connection: &gio::DBusConnection, printer: &str, app: Option<&str>) {
    let body = match app {
        Some(app) => t!(
            L10N,
            "print-failed-from-app",
            printer = printer,
            appName = app
        ),
        None => t!(L10N, "print-failed", printer = printer),
    };
    let hints = HashMap::from([("desktop-entry", SETTINGS_APP.to_variant())]);
    let notification: Variant = (
        "",
        0u32,
        "printer-error-symbolic",
        t!(L10N, "print-failed-title"),
        body,
        Vec::<String>::new(),
        hints,
        -1i32,
    )
        .to_variant();
    connection.call(
        Some("org.freedesktop.Notifications"),
        "/org/freedesktop/Notifications",
        "org.freedesktop.Notifications",
        "Notify",
        Some(&notification),
        None,
        gio::DBusCallFlags::NONE,
        -1,
        gio::Cancellable::NONE,
        |shown| {
            if let Err(error) = shown {
                eprintln!("luft-portal: couldn't tell that printing failed: {error}");
            }
        },
    );
}
