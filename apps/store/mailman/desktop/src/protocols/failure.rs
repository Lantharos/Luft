/// Why a request didn't go through: the line dropped, so it can be made again,
/// or the server answered no.
pub enum Failure {
    Lost(String),
    Refused(String),
}

impl From<String> for Failure {
    fn from(reason: String) -> Self {
        Self::Refused(reason)
    }
}

impl From<Failure> for String {
    fn from(failure: Failure) -> Self {
        match failure {
            Failure::Lost(reason) | Failure::Refused(reason) => reason,
        }
    }
}
