//! Folder names, which often carry a version and the computer they're built for, as in
//! `blender-4.2.0-linux-x64`.

const NOISE: [&str; 15] = [
    "linux", "x64", "x86", "amd64", "arm64", "aarch64", "armhf", "i386", "i686", "gnu", "glibc",
    "musl", "portable", "release", "app",
];

fn parts(name: &str) -> impl Iterator<Item = &str> {
    name.split(['-', '_', '.', ' '])
        .filter(|part| !part.is_empty())
}

fn simplified(name: &str) -> String {
    name.chars()
        .filter(char::is_ascii_alphanumeric)
        .collect::<String>()
        .to_ascii_lowercase()
}

fn noise(part: &str) -> bool {
    let versioned = part
        .strip_prefix(['v', 'V'])
        .unwrap_or(part)
        .starts_with(|first: char| first.is_ascii_digit());
    versioned || NOISE.contains(&part.to_ascii_lowercase().as_str())
}

/// The name a program goes by: a launcher script's without its `.sh`.
pub fn stem(file: &str) -> &str {
    file.strip_suffix(".sh").unwrap_or(file)
}

/// Whether the program is the one the folder is named after, as `idea` is in `idea-IU-243.1`.
pub fn matches(folder: &str, program: &str) -> bool {
    let wanted = simplified(stem(program));
    let mut joined = String::new();
    for part in parts(folder) {
        joined.push_str(&simplified(part));
        if joined == wanted {
            return true;
        }
        if joined.is_empty() || !wanted.starts_with(&joined) {
            return false;
        }
    }
    false
}

/// The folder's name without its version and the computer it's for.
pub fn tidy(folder: &str) -> String {
    let kept: Vec<&str> = parts(folder).take_while(|part| !noise(part)).collect();
    let name = if kept.is_empty() {
        folder.to_owned()
    } else {
        kept.join(" ")
    };
    if name.chars().any(|character| character.is_uppercase()) {
        return name;
    }
    let mut characters = name.chars();
    characters
        .next()
        .map(|first| first.to_uppercase().chain(characters).collect())
        .unwrap_or(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_programs_named_after_their_folder() {
        assert!(matches("idea-IU-243.21565.193", "idea.sh"));
        assert!(matches("blender-4.2.0-linux-x64", "blender"));
        assert!(matches("sublime_text", "sublime_text"));
        assert!(matches("zed.app", "zed"));
        assert!(!matches("VSCode-linux-x64", "code"));
        assert!(!matches("Antigravity", "chrome-sandbox"));
    }

    #[test]
    fn tidies_folder_names() {
        assert_eq!(tidy("VSCode-linux-x64"), "VSCode");
        assert_eq!(tidy("blender-4.2.0-linux-x64"), "Blender");
        assert_eq!(tidy("node-v22.11.0-linux-x64"), "Node");
        assert_eq!(tidy("Antigravity"), "Antigravity");
        assert_eq!(tidy("zed.app"), "Zed");
    }
}
