use crate::Error;

const FOLDER: &str = "/.well-known/luft/";
const UNNAMED: &str = "enrollment";

fn label(text: &str) -> bool {
    (1..=63).contains(&text.len())
        && !text.starts_with('-')
        && !text.ends_with('-')
        && text.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn host(text: &str) -> bool {
    let labels: Vec<&str> = text.split('.').collect();
    labels.len() > 1 && labels.iter().all(|part| label(part))
}

fn name(text: &str) -> bool {
    (1..=64).contains(&text.len())
        && text
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// The address an enrollment code stands for. A code is the organization's web address with
/// an optional name after a slash, such as `acme.example/k7q4m2`, and stands for
/// `https://acme.example/.well-known/luft/k7q4m2`, or `…/luft/enrollment` without a name. A
/// full `https://` address is taken as it is.
pub fn address(code: &str) -> Result<String, Error> {
    let code = code.trim();
    if code.starts_with("https://") && !code.contains(char::is_whitespace) {
        return Ok(code.to_owned());
    }
    let code = code.to_ascii_lowercase();
    let (site, file) = code.split_once('/').unwrap_or((&code, UNNAMED));
    if !host(site) || !name(file) {
        return Err(Error::Code);
    }
    Ok(format!("https://{site}{FOLDER}{file}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_name_a_file_on_the_organizations_site() {
        assert_eq!(
            address(" Acme.example/K7Q4M2 ").unwrap(),
            "https://acme.example/.well-known/luft/k7q4m2"
        );
        assert_eq!(
            address("it.acme.example").unwrap(),
            "https://it.acme.example/.well-known/luft/enrollment"
        );
        assert_eq!(
            address("https://luft.acme.example/join").unwrap(),
            "https://luft.acme.example/join"
        );
        for wrong in [
            "acme",
            "acme.example/",
            "acme.example/a/b",
            "-acme.example",
            "acme..example",
            "http://acme.example",
        ] {
            assert_eq!(address(wrong), Err(Error::Code), "{wrong}");
        }
    }
}
