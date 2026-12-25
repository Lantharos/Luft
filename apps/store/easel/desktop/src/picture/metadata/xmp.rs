/// Namespaces for other pictures and clips kept in the same file, none of
/// which are in the edited one.
const OF_MORE_THAN_THE_PICTURE: [&str; 5] = [
    "ns.adobe.com/hdr-gain-map/",
    "ns.adobe.com/xap/1.0/g/img/",
    "ns.apple.com/HDRGainMap/",
    "ns.google.com/photos/1.0/camera/",
    "ns.google.com/photos/1.0/container/",
];
const ORIENTATION: &str = "tiff:Orientation";
const UPRIGHT: &str = "1";

pub fn for_edited(data: Vec<u8>) -> Option<String> {
    let mut text = String::from_utf8(data).ok()?;
    if OF_MORE_THAN_THE_PICTURE
        .iter()
        .any(|namespace| text.contains(namespace))
    {
        return None;
    }
    let turned = text
        .find(ORIENTATION)
        .and_then(|at| Some(at + text[at..].find(|letter: char| letter.is_ascii_digit())?));
    if let Some(at) = turned {
        text.replace_range(at..=at, UPRIGHT);
    }
    Some(text)
}
