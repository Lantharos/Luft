//! Serves the input methods made with Keyboards to IBus, or lists them with `--list`.

fn main() {
    if std::env::args().nth(1).as_deref() == Some("--list") {
        print!("{}", keyboards_lib::list_input_methods());
    } else if let Err(error) = keyboards_lib::serve_input_methods() {
        eprintln!("The input methods stopped: {error}");
        std::process::exit(1);
    }
}
