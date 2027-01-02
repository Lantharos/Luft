use luft_native::{App, Sender, run_independent};
use serde_json::{Value, json};

fn start(out: Sender) -> impl FnMut(&str, &str) {
    let mut look = json!({ "scheme": "dark", "contrast": false, "textScale": 1.0 });
    move |topic, body| {
        if topic != "gallery.look" {
            return;
        }
        let (name, value): (String, Value) =
            serde_json::from_str(body).expect("a look and its value");
        match name.as_str() {
            "square" => return out.send("kontur.square", &value),
            "dark" => look["scheme"] = json!(if value == true { "dark" } else { "light" }),
            "contrast" => look["contrast"] = value,
            "scale" => look["textScale"] = value,
            _ => return,
        }
        out.send("adler.look", &look);
    }
}

fn main() -> Result<(), adler::shell::Error> {
    let app = App {
        slug: "kontur",
        title: "Kontur".into(),
        catalogs: &[],
    };
    run_independent(
        app,
        None,
        (1060, 720),
        adler::shell::interface!("kontur"),
        start,
    )
}
