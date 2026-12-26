use luft_app::recovery::{Sheet, computer};
use luft_i18n::t;

use crate::L10N;

fn sheet(key: &str) -> Sheet<'_> {
    Sheet {
        key,
        title: t!(L10N, "desktop-security-recovery-title"),
        subject: t!(
            L10N,
            "desktop-security-recovery-subject",
            computer = computer()
        ),
        explanation: t!(L10N, "desktop-security-recovery-explanation"),
    }
}

pub async fn save(key: &str) -> Result<bool, String> {
    sheet(key)
        .save(
            &t!(L10N, "desktop-security-recovery-save"),
            &t!(L10N, "desktop-security-recovery-file-name"),
            None,
            &t!(L10N, "desktop-security-recovery-not-saved"),
        )
        .await
        .map(|saved| saved.is_some())
}

pub async fn print(key: &str) -> Result<bool, String> {
    sheet(key)
        .print(&t!(L10N, "desktop-security-recovery-not-printed"))
        .await
}
