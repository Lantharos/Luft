const HEADER: [u8; 8] = [0, 255, 255, 255, 255, 255, 255, 0];
const DESCRIPTORS: [usize; 4] = [54, 72, 90, 108];
const MONITOR_NAME: u8 = 0xfc;
const SERIAL_NUMBER: u8 = 0xff;

fn text(edid: &[u8], kind: u8) -> Option<String> {
    DESCRIPTORS
        .iter()
        .map(|&at| &edid[at..at + 18])
        .find(|descriptor| descriptor[..3] == [0, 0, 0] && descriptor[3] == kind)
        .map(|descriptor| {
            String::from_utf8_lossy(&descriptor[5..])
                .trim_end_matches(['\n', ' ', '\0'])
                .to_owned()
        })
}

/// What Kestrel calls the monitor on `connector` in the arrangements it saves.
pub fn identity(connector: &str, edid: &[u8]) -> String {
    if edid.len() < 128 || edid[..8] != HEADER {
        return format!("Unknown Display {connector}");
    }
    let code = u16::from_be_bytes([edid[8], edid[9]]);
    let make: String = [10, 5, 0]
        .iter()
        .map(|shift| char::from(b'@' + ((code >> shift) & 0x1f) as u8))
        .collect();
    let model = text(edid, MONITOR_NAME)
        .unwrap_or_else(|| format!("{:04X}", u16::from_le_bytes([edid[10], edid[11]])));
    let number = u32::from_le_bytes([edid[12], edid[13], edid[14], edid[15]]);
    let serial = text(edid, SERIAL_NUMBER)
        .or_else(|| (number != 0).then(|| number.to_string()))
        .filter(|serial| !serial.is_empty())
        .unwrap_or_else(|| connector.to_owned());
    format!("{make} {model} {serial}").replace(['\t', '\n'], " ")
}
