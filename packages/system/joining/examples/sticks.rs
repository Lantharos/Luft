fn main() {
    let found = luft_app::block_on(luft_joining::on_sticks()).expect("UDisks answers");
    print!("{}", found.map(|joining| joining.text).unwrap_or_default());
}
