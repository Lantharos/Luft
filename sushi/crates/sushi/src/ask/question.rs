use std::fmt::Write;
use std::fs;
use std::io;
use std::path::Path;

use super::one_line;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Name,
    Password,
    RecoveryKey,
}

impl Kind {
    const ALL: [Self; 3] = [Self::Name, Self::Password, Self::RecoveryKey];

    fn id(self) -> &'static str {
        match self {
            Self::Name => "name",
            Self::Password => "password",
            Self::RecoveryKey => "recovery-key",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuestionFile {
    pub kind: Kind,
    pub title: String,
    pub placeholder: String,
    pub rejected: Option<String>,
}

impl QuestionFile {
    pub fn load(path: &Path) -> io::Result<Self> {
        Self::parse(&fs::read_to_string(path)?).ok_or_else(|| {
            io::Error::new(io::ErrorKind::InvalidData, "the question isn't readable")
        })
    }

    fn parse(text: &str) -> Option<Self> {
        let (mut kind, mut title, mut placeholder, mut rejected) = (None, None, None, None);
        for line in text.lines() {
            let (field, value) = line.split_once(' ')?;
            match field {
                "kind" => kind = Kind::ALL.into_iter().find(|kind| kind.id() == value),
                "title" => title = Some(value.to_owned()),
                "placeholder" => placeholder = Some(value.to_owned()),
                "rejected" => rejected = Some(value.to_owned()),
                _ => return None,
            }
        }
        Some(Self {
            kind: kind?,
            title: title?,
            placeholder: placeholder?,
            rejected,
        })
    }

    pub fn encode(&self) -> String {
        let mut text = format!(
            "kind {}\ntitle {}\nplaceholder {}\n",
            self.kind.id(),
            one_line(&self.title),
            one_line(&self.placeholder)
        );
        if let Some(rejected) = &self.rejected {
            let _ = writeln!(text, "rejected {}", one_line(rejected));
        }
        text
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_stays_on_its_own_line() {
        let question = QuestionFile {
            kind: Kind::Password,
            title: "Ada\nkind name".into(),
            placeholder: "Password".into(),
            rejected: Some("That isn't your password. Try again.".into()),
        };
        let read = QuestionFile::parse(&question.encode()).expect("the file reads back");
        assert_eq!(read.kind, Kind::Password);
        assert_eq!(read.title, "Ada kind name");
        assert_eq!(read.rejected, question.rejected);
    }
}
