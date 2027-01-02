use xkbcommon::xkb;

const RULES: &str = "evdev";
const MODEL: &str = "pc105";
/// Each row of letter keys by its name, and how many keys it has.
const ROWS: [(char, u8); 3] = [('D', 10), ('C', 9), ('B', 7)];

/// What the letter keys of a keyboard type with Shift, from the top left. Keys that type
/// nothing that can be shown are left blank.
pub fn letters(layout: &str, variant: &str) -> String {
    let context =
        xkb::Context::new(xkb::CONTEXT_NO_DEFAULT_INCLUDES | xkb::CONTEXT_NO_ENVIRONMENT_NAMES);
    let Some(keymap) = compile(context, layout, variant) else {
        return String::new();
    };
    ROWS.iter()
        .flat_map(|(row, keys)| (1..=*keys).map(move |key| format!("A{row}{key:02}")))
        .map(|name| typed(&keymap, &name).unwrap_or(' '))
        .collect()
}

fn compile(mut context: xkb::Context, layout: &str, variant: &str) -> Option<xkb::Keymap> {
    context.include_path_append_default();
    xkb::Keymap::new_from_names(
        &context,
        RULES,
        MODEL,
        layout,
        variant,
        None,
        xkb::KEYMAP_COMPILE_NO_FLAGS,
    )
}

fn typed(keymap: &xkb::Keymap, name: &str) -> Option<char> {
    let key = keymap.key_by_name(name)?;
    let symbol = keymap.key_get_syms_by_level(key, 0, 0).first()?;
    let letter = char::from_u32(xkb::keysym_to_utf32(*symbol)).filter(|letter| *letter > ' ')?;
    let mut upper = letter.to_uppercase();
    match (upper.next(), upper.next()) {
        (Some(upper), None) => Some(upper),
        _ => Some(letter),
    }
}

#[cfg(test)]
mod tests {
    use super::letters;

    #[test]
    fn keyboards_type_their_own_letters() {
        assert_eq!(letters("de", ""), "QWERTZUIOPASDFGHJKLYXCVBNM");
        assert!(letters("al", "").starts_with("QWERTZ"));
        assert!(letters("gr", "").contains('Ψ'));
    }
}
