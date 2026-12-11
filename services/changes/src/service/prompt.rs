/// The sentence a password prompt shows for a set of changes, naming every
/// one of them, such as `Authentication is required to turn on developer
/// tools and get nightly versions of Luft`.
pub fn message(changes: &[String]) -> String {
    let listed = match changes {
        [] => String::new(),
        [only] => only.clone(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    };
    format!("Authentication is required to {listed}")
}
