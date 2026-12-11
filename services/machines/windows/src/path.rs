//! Paths as callers write them, such as `/C:/Users/kristof/notes.txt` from
//! `luft machines cp`, turned into ones Windows opens.

pub fn windows(path: &str) -> String {
    let bytes = path.as_bytes();
    let drive =
        bytes.len() >= 3 && bytes[0] == b'/' && bytes[1].is_ascii_alphabetic() && bytes[2] == b':';
    let path = if drive { &path[1..] } else { path };
    path.replace('/', "\\")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths_with_a_drive_lose_the_leading_slash() {
        assert_eq!(
            windows("/C:/Users/kristof/a.txt"),
            r"C:\Users\kristof\a.txt"
        );
        assert_eq!(windows(r"C:\Windows"), r"C:\Windows");
        assert_eq!(windows("/tmp/a"), r"\tmp\a");
    }
}
