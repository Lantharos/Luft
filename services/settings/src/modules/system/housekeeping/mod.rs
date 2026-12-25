mod disk_space;
mod mounts;
mod screenshots;
mod temp;
mod thumbnails;
mod trash;

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use futures_util::StreamExt;
use luft_i18n::t;
use tokio::time::{Instant, interval, interval_at, sleep_until};
use zbus::Connection;

use crate::L10N;
use crate::context::Context;
use crate::shared::notify::{self, Notification, NotificationsProxy, Sound, URGENCY_CRITICAL};
use crate::shared::settings::Schemas;
use crate::shared::system::LoginProxy;
use disk_space::{DiskSpace, Low};
use trash::Trash;

const PRIVACY: &str = "org.gnome.desktop.privacy";
const HOUSEKEEPING: &str = "com.lantharos.luft.housekeeping";
const THUMBNAILS: &str = "org.gnome.desktop.thumbnail-cache";
const SETTLE: Duration = Duration::from_secs(2 * 60);
const DAILY: Duration = Duration::from_secs(24 * 60 * 60);
const HOURLY: Duration = Duration::from_secs(60 * 60);
const DISK_CHECK: Duration = Duration::from_secs(60);
const DISKS: &str = "com.lantharos.disks.desktop";

pub async fn start(context: &Context) -> zbus::Result<()> {
    let mut settings = context
        .settings
        .watch(&[PRIVACY, HOUSEKEEPING, THUMBNAILS])
        .await;
    let mut actions = NotificationsProxy::new(&context.session)
        .await?
        .receive_action_invoked()
        .await?;
    let mut sleeps = LoginProxy::new(&context.system)
        .await?
        .receive_prepare_for_sleep()
        .await?;
    let session = context.session.clone();
    tokio::spawn(async move {
        let mut disk_space = DiskSpace::default();
        let mut warning = 0;
        let mut warned_path = PathBuf::new();
        let mut thumbnails_due = Some(Instant::now() + SETTLE);
        let mut files_due = Some(Instant::now() + SETTLE);
        let (mut daily_ran, mut hourly_ran) = (SystemTime::now(), SystemTime::now());
        let mut hourly = interval_at(Instant::now() + HOURLY, HOURLY);
        let mut disk_check = interval(DISK_CHECK);
        loop {
            tokio::select! {
                (schema, _) = settings.changed() => {
                    let due = Some(Instant::now() + SETTLE);
                    if schema == THUMBNAILS {
                        thumbnails_due = due;
                    } else {
                        files_due = due;
                    }
                }
                () = sleep_until(thumbnails_due.unwrap_or_else(Instant::now)), if thumbnails_due.is_some() => {
                    thumbnails_due = None;
                    purge_thumbnails(&settings).await;
                }
                () = sleep_until(files_due.unwrap_or_else(Instant::now)), if files_due.is_some() => {
                    files_due = None;
                    purge_temp(&settings).await;
                    trash_screenshots(&settings).await;
                }
                _ = hourly.tick() => {
                    hourly_ran = SystemTime::now();
                    purge_trash(&settings).await;
                    if overdue(daily_ran, DAILY) {
                        daily_ran = SystemTime::now();
                        purge_thumbnails(&settings).await;
                        purge_temp(&settings).await;
                        trash_screenshots(&settings).await;
                    }
                }
                Some(signal) = sleeps.next() => {
                    let woke = signal.args().is_ok_and(|args| !args.start);
                    if woke && overdue(hourly_ran, HOURLY) {
                        hourly.reset_immediately();
                    }
                }
                _ = disk_check.tick() => {
                    let volumes = tokio::task::spawn_blocking(disk_space::volumes)
                        .await
                        .unwrap_or_default();
                    if let Some(low) = disk_space.check(volumes) {
                        warned_path = low.path.clone();
                        warning = warn(&session, &low, warning).await;
                    }
                }
                Some(action) = actions.next() => {
                    let Ok(args) = action.args() else { continue };
                    if args.id != warning {
                        continue;
                    }
                    match args.action_key.as_str() {
                        "examine" => examine(&warned_path),
                        "empty-trash" => warning = confirm_emptying(&session, warning).await,
                        "delete-trash" => {
                            let _ = tokio::task::spawn_blocking(|| trash::empty(&trash::open_all())).await;
                        }
                        _ => {}
                    }
                }
            }
        }
    });
    Ok(())
}

/// Whether `every` has passed since `ran` by the wall clock, which unlike
/// timers goes on while the computer sleeps.
fn overdue(ran: SystemTime, every: Duration) -> bool {
    ran.elapsed().is_ok_and(|since| since >= every)
}

async fn purge_thumbnails(settings: &Schemas) {
    let (age, size) = (
        settings.get::<i32>(THUMBNAILS, "maximum-age"),
        settings.get::<i32>(THUMBNAILS, "maximum-size"),
    );
    let _ = tokio::task::spawn_blocking(move || thumbnails::purge(age, size)).await;
}

async fn purge_trash(settings: &Schemas) {
    if !settings.get::<bool>(PRIVACY, "remove-old-trash-files") {
        return;
    }
    let days = settings.get::<u32>(PRIVACY, "old-files-age");
    let Ok(cutoff) = glib::DateTime::now_local().and_then(|now| now.add_days(-(days as i32)))
    else {
        return;
    };
    let _ = tokio::task::spawn_blocking(move || trash::purge(&trash::open_all(), &cutoff)).await;
}

async fn purge_temp(settings: &Schemas) {
    if !settings.get::<bool>(PRIVACY, "remove-old-temp-files") {
        return;
    }
    let days = settings.get::<u32>(PRIVACY, "old-files-age");
    let changed_before = glib::real_time() / 1_000_000 - i64::from(days) * 24 * 60 * 60;
    let _ = tokio::task::spawn_blocking(move || temp::purge(&temp::directories(), changed_before))
        .await;
}

async fn trash_screenshots(settings: &Schemas) {
    if !settings.get::<bool>(HOUSEKEEPING, "remove-old-screenshots") {
        return;
    }
    let days = settings.get::<u32>(PRIVACY, "old-files-age");
    let taken_before = SystemTime::now() - DAILY * days;
    let _ = tokio::task::spawn_blocking(move || {
        screenshots::trash(&screenshots::folders(), taken_before);
    })
    .await;
}

fn disks_path() -> PathBuf {
    std::iter::once(glib::user_data_dir())
        .chain(glib::system_data_dirs())
        .map(|directory| directory.join("applications").join(DISKS))
        .find(|path| path.exists())
        .unwrap_or_default()
}

fn examine(path: &Path) {
    let Ok(uri) = glib::filename_to_uri(path, None) else {
        return;
    };
    let space = uri.replacen("file://", "disks-space://", 1);
    notify::launch(
        "com.lantharos.disks",
        &["gio", "launch", &disks_path().to_string_lossy(), &space],
    );
}

async fn confirm_emptying(session: &Connection, replaces: u32) -> u32 {
    let shown = Notification {
        app: "Disk Space",
        icon: "user-trash-symbolic",
        summary: &t!(L10N, "trash-empty-title"),
        body: &t!(L10N, "trash-empty"),
        actions: &[
            ("delete-trash", &t!(L10N, "trash-empty-delete")),
            ("keep-trash", &t!(L10N, "trash-empty-keep")),
        ],
        urgency: URGENCY_CRITICAL,
        transient: true,
        sound: Sound::Silent,
        shows_when_locked: false,
    }
    .show(session, replaces)
    .await;
    shown.unwrap_or_else(|error| {
        eprintln!("Couldn't ask before emptying the trash: {error}");
        replaces
    })
}

async fn warn(session: &Connection, low: &Low, replaces: u32) -> u32 {
    let free = disk_space::format_size(low.free_bytes);
    let has_trash =
        tokio::task::spawn_blocking(|| trash::open_all().iter().any(Trash::holds_items))
            .await
            .unwrap_or(false);
    let trash = if has_trash { "yes" } else { "no" };
    let (summary, body) = match &low.name {
        Some(name) => (
            t!(L10N, "disk-low-named-title", name = name.as_str()),
            t!(
                L10N,
                "disk-low-named",
                name = name.as_str(),
                free = free.as_str(),
                trash = trash
            ),
        ),
        None => (
            t!(L10N, "disk-low-title"),
            t!(L10N, "disk-low", free = free.as_str(), trash = trash),
        ),
    };
    let examine = t!(L10N, "disk-low-examine");
    let empty_trash = t!(L10N, "disk-low-empty-trash");
    let mut actions = Vec::new();
    if disks_path().exists() {
        actions.push(("examine", examine.as_str()));
    }
    if has_trash {
        actions.push(("empty-trash", empty_trash.as_str()));
    }
    let shown = Notification {
        app: "Disk Space",
        icon: "drive-harddisk-symbolic",
        summary: &summary,
        body: &body,
        actions: &actions,
        urgency: URGENCY_CRITICAL,
        transient: true,
        sound: Sound::Usual,
        shows_when_locked: false,
    }
    .show(session, replaces)
    .await;
    shown.unwrap_or_else(|error| {
        eprintln!("Couldn't warn about low disk space: {error}");
        replaces
    })
}
