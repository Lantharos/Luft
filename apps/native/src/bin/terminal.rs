use luft_native::{App, run_independent};

fn main() -> Result<(), adler::Error> {
    let scene = std::env::args().nth(1).unwrap_or_else(|| "split".into());
    let app = App {
        slug: "terminal",
        title: "Terminal".into(),
        catalogs: &[],
    };
    run_independent(app, None, (1100, 720), adler::interface!("terminal"), move |out| {
        out.send("terminal.scene", &scene);
        |_, _| {}
    })
}
