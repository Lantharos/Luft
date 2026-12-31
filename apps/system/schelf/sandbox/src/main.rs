fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let Some(code) = luft_sandbox::run(&arguments) else {
        eprintln!("Usage: sandbox --sandbox APP-ID [ARGUMENT...]");
        std::process::exit(2);
    };
    std::process::exit(code);
}
