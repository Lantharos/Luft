fn main() {
    let found = luft_app::block_on(luft_joining::on_sticks()).expect("UDisks answers");
    if let Some(luft_joining::Stick::Valid(joining)) = found {
        print!("{}", joining.text);
    }
}
