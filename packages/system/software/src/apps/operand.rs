pub fn operand(value: &str) -> Result<&str, String> {
    if value.is_empty() || value.starts_with('-') {
        Err("That isn't a valid name.".into())
    } else {
        Ok(value)
    }
}
