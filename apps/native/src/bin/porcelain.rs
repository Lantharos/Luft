use luft_native::{App, Sender, run_independent};
use serde_json::Value;

fn start(out: Sender) -> impl FnMut(&str, &str) {
    move |topic, json| {
        if topic != "gallery.look" {
            return;
        }
        let (name, value): (String, Value) =
            serde_json::from_str(json).expect("a look and its value");
        let feed = match name.as_str() {
            "dark" => "porcelain.dark",
            "square" => "porcelain.square",
            "contrast" => "porcelain.contrast",
            "scale" => "porcelain.scale",
            _ => return,
        };
        out.send(feed, &value);
    }
}

fn main() -> Result<(), adler::Error> {
    let app = App {
        slug: "porcelain",
        title: "Porcelain".into(),
        catalogs: &[],
    };
    run_independent(
        app,
        None,
        (1060, 720),
        adler::interface!("porcelain"),
        start,
    )
}
