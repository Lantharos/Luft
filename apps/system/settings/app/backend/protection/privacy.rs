use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::StreamExt;
use luft_policy::Policy;
use settings_lib::protection::crash_reports::{self, CrashReportsState};
use settings_lib::protection::{developer, privacy as history};
use settings_lib::security::usb::{self, USB_PROTECTION, UsbMode, UsbProtection};

use super::super::{following, outside, unless_managed};

/// What plugged-in USB devices may do, unless nothing guards them.
static USB: Topic<Option<UsbProtection>> = Topic::new("usb");
/// Whether crash reports are sent, unless nothing sends them.
static CRASH_REPORTS: Topic<Option<CrashReportsState>> = Topic::new("crash-reports");
/// Whether the tools for developers are on, unless this computer has none.
static DEVELOPER_TOOLS: Topic<Option<bool>> = Topic::new("developer-tools");

pub async fn follow(app: &App) {
    tokio::join!(follow_usb(app), publish_reports(app), publish_tools(app));
}

async fn follow_usb(app: &App) {
    following(app, &USB, async {
        let mut changes = USB_PROTECTION.changes().await?;
        app.send(&USB, &usb::read().await?);
        while changes.next().await.is_some() {
            if let Ok(protection) = usb::read().await {
                app.send(&USB, &protection);
            }
        }
        Ok(())
    })
    .await;
}

async fn publish_reports(app: &App) {
    app.send(&CRASH_REPORTS, &crash_reports::state().await.ok());
}

async fn publish_tools(app: &App) {
    app.send(&DEVELOPER_TOOLS, &developer::read().await.ok().flatten());
}

#[command]
async fn set_usb_mode(mode: UsbMode) -> Result<(), String> {
    unless_managed(Policy::load().usb.protection.is_some())?;
    usb::set_mode(mode).await
}

/// Lets a device that waits be used.
#[command]
async fn allow_usb(id: String) -> Result<(), String> {
    usb::allow(id).await
}

#[command]
async fn forget_usb(id: String) -> Result<(), String> {
    usb::forget(id).await
}

/// Forgets which files were opened.
#[command]
fn clear_history() -> Result<(), String> {
    history::clear_history()
}

#[command]
async fn choose_crash_reports(app: App, choice: String) -> Result<(), String> {
    unless_managed(Policy::load().crash_reports.send.is_some())?;
    crash_reports::choose(&choice).await?;
    publish_reports(&app).await;
    Ok(())
}

/// Gives this computer a new name in crash reports.
#[command]
async fn reset_crash_reports(app: App) -> Result<(), String> {
    crash_reports::reset().await?;
    publish_reports(&app).await;
    Ok(())
}

#[command]
async fn set_developer_tools(app: App, enabled: bool) -> Result<(), String> {
    developer::set(enabled).await?;
    publish_tools(&app).await;
    Ok(())
}

pub fn privacy(app: Builder) -> Builder {
    app.commands(outside(commands![
        set_usb_mode,
        allow_usb,
        forget_usb,
        clear_history,
        choose_crash_reports,
        reset_crash_reports,
        set_developer_tools,
    ]))
    .topics(topics![USB, CRASH_REPORTS, DEVELOPER_TOOLS])
}
