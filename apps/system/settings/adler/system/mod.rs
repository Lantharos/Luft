mod management;

use crate::Sender;
use futures_util::StreamExt;
use luft_app::{Empty, launch::Token};
use luft_dbus::{power, runtime::spawn};
use luft_trust::{DRIVES, TRUST, call, unlocking};
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::{
    about,
    security::{homes, recovery, trust},
};
use tokio::task::JoinHandle;

#[derive(Default)]
pub(super) struct Maintenance {
    page: Option<JoinHandle<()>>,
    enrollment: Option<tokio::sync::watch::Receiver<()>>,
}

async fn describe(out: &Sender) {
    match about::about(Empty {}).await {
        Ok(info) => out.send("settings.about", &info),
        Err(error) => out.send("settings.about", &json!({ "error": error })),
    }
}

async fn publish(out: &Sender) {
    let policy = luft_policy::Policy::load().encryption;
    let data = match trust::read().await {
        Ok(trust) => {
            json!({"trust":trust, "required":policy.needs_encryption(), "needsRecovery":policy.needs_recovery()})
        }
        Err(error) => json!({"error":error}),
    };
    out.send("settings.trust", &data);
}

impl Maintenance {
    pub(super) fn watch(&mut self, out: &Sender, page: &str) {
        if let Some(task) = self.page.take() {
            task.abort();
        }
        if page == "home" {
            let target = out.clone();
            luft_dbus::runtime::handle()
                .spawn_blocking(move || target.send("settings.storage", &about::storage()));
        }
        let out = out.clone();
        if super::system::preview() {
            if page == "system" {
                self.page = Some(spawn(async move { describe(&out).await }));
            }
            return;
        }
        self.enrollment = None;
        self.page = match page {
            "system" => Some(spawn(async move {
                tokio::join!(management::publish(&out), async {
                    describe(&out).await;
                    if let Ok(problems) = about::problems::problems() {
                        out.send("settings.problems", &problems);
                    }
                });
            })),
            "encryption" | "home" | "privacy" => Some(spawn(async move {
                let (trust, drives) = tokio::join!(TRUST.changes(), DRIVES.changes());
                publish(&out).await;
                let mut changes =
                    futures_util::stream::select_all([trust, drives].into_iter().flatten());
                while changes.next().await.is_some() {
                    publish(&out).await;
                }
            })),
            _ => None,
        };
    }
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Action {
    Show,
    Generate,
    Check { key: String },
    Replace { unlock: String },
    Setup { unlock: String, pin: String },
    Forget { unlock: String },
    EnrollSigningKey,
    CancelEnrollment,
    InstallSignedStartup,
    RemoveOtherKeys,
    KeepOtherKeys,
    Accept,
    Encrypt { key: String, passphrase: String },
    Cancel,
    Home(homes::Change),
    VerifyHome(settings_lib::security::RecoveryKey),
    Save { key: String },
    Print { key: String },
    OnBattery,
    Restart,
    Firmware,
    Report,
    Hardware,
    Users,
    Disks,
    Rename { name: String },
    Enrollment(settings_lib::joining::Code),
    Join(settings_lib::joining::Join),
    Leave(settings_lib::joining::Leave),
    Erase,
    OtherSystems,
    MeasureSystem,
    RemoveSystem(about::systems::Removal),
}

async fn perform(out: &Sender, action: Action) -> Result<Value, String> {
    Ok(match action {
        Action::Show => json!(call::<_, String>(&TRUST, "ShowRecoveryKey", &()).await?),
        Action::Generate => json!(call::<_, String>(&TRUST, "GenerateRecoveryKey", &()).await?),
        Action::Check { key } => {
            json!(unlocking::<_, bool>(&TRUST, "CheckRecoveryKey", &key).await?)
        }
        Action::Replace { unlock } => {
            json!(unlocking::<_, String>(&TRUST, "ReplaceRecoveryKey", &unlock).await?)
        }
        Action::Setup { unlock, pin } => {
            json!(unlocking::<_, String>(&TRUST, "SetUpTpmUnlock", &(unlock, pin)).await?)
        }
        Action::Forget { unlock } => {
            json!(unlocking::<_, ()>(&TRUST, "RemoveTpmUnlock", &unlock).await?)
        }
        Action::EnrollSigningKey => {
            json!(call::<_, String>(&TRUST, "EnrollSigningKey", &()).await?)
        }
        Action::CancelEnrollment => {
            json!(call::<_, ()>(&TRUST, "CancelSigningKeyEnrollment", &()).await?)
        }
        Action::InstallSignedStartup => {
            json!(call::<_, ()>(&TRUST, "InstallSignedStartup", &()).await?)
        }
        Action::RemoveOtherKeys => json!(call::<_, String>(&TRUST, "RemoveOtherKeys", &()).await?),
        Action::KeepOtherKeys => json!(call::<_, ()>(&TRUST, "KeepOtherKeys", &()).await?),
        Action::Accept => json!(call::<_, ()>(&TRUST, "AcceptSecureBootChange", &()).await?),
        Action::Encrypt { key, passphrase } => {
            json!(call::<_, ()>(&TRUST, "EncryptSystemDisk", &(key, passphrase)).await?)
        }
        Action::Cancel => json!(call::<_, ()>(&TRUST, "CancelSystemDiskEncryption", &()).await?),
        Action::VerifyHome(key) => json!(homes::check(key).await?),
        Action::Home(change) => json!(homes::change(change).await?),
        Action::Save { key } => json!(recovery::save(&key).await?),
        Action::Print { key } => json!(recovery::print(&key).await?),
        Action::OnBattery => json!(power::on_battery(luft_dbus::system().await?).await),
        Action::Restart => json!(power::restart().await?),
        Action::Firmware => json!(power::restart_to_firmware().await?),
        Action::Hardware => json!(settings_lib::security::hsi::read().await?),
        Action::Users => {
            json!({"accounts":settings_lib::users(Empty{}).await?, "add":luft_policy::Policy::load().accounts.add})
        }
        Action::Report => json!(about::report::report(Token { token: None }).await?),
        Action::Disks => json!(about::launch_disks("file:///", None)?),
        Action::Rename { name } => {
            about::rename(about::ComputerRename { name }).await?;
            describe(out).await;
            Value::Null
        }
        Action::Enrollment(code) => json!(settings_lib::joining::from_code(code).await?),
        Action::Join(data) => json!(settings_lib::joining::join(data).await?),
        Action::Leave(data) => json!(settings_lib::joining::leave(data).await?),
        Action::Erase => json!(settings_lib::erase::erase(Empty {}).await?),
        Action::MeasureSystem => json!(about::systems::measure_old_system().await?),
        Action::OtherSystems => json!(about::systems::list().await?),
        Action::RemoveSystem(removal) => json!(about::systems::remove(removal)?),
    })
}

pub(super) fn request(out: &Sender, json: &str) {
    if super::system::preview() {
        return;
    }
    let Ok((id, action)) = serde_json::from_str::<(u32, Action)>(json) else {
        return;
    };
    let out = out.clone();
    spawn(async move {
        let result = match perform(&out, action).await {
            Ok(value) => json!({"id":id,"value":value}),
            Err(error) => json!({"id":id,"error":error}),
        };
        out.send("settings.maintenanceResult", &result);
    });
}
