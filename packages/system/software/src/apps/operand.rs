use luft_i18n::t;

use crate::l10n::L10N;

pub fn operand(value: &str) -> Result<&str, String> {
    if value.is_empty() || value.starts_with('-') {
        Err(t!(L10N, "software-invalid-name"))
    } else {
        Ok(value)
    }
}
