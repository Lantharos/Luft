use serde::{Deserialize, Serialize};
use specta::Type;

use crate::handoff::partition_guid;

pub const VARIABLE: &str = "LuftResize";
pub const SPACE: &str = "LuftSpace";
pub const VENDOR: &str = "b6a4c1e2-3f5d-4c8a-9e71-2d0f6a8b5c3e";
pub const ROOT_TYPE: &str = "4f68bce3-e8cd-4db1-96e7-fbcaf984b709";
pub const STATE_TYPE: &str = "b23cae22-dcd5-4f2d-80ad-61e815236589";
pub const STARTUP_TYPE: &str = "bc13c2ff-59e6-4262-a352-b275fd6f7172";
pub const LUKS_HEADER_ROOM: u64 = 32 << 20;
pub const ROOT_NAME: &str = "Luft";
const LARGEST: usize = 512;
const MIB: u64 = 1 << 20;
const GIB: u64 = 1 << 30;

pub fn deployment_sha256(bytes: &[u8; 32]) -> String {
    use std::fmt::Write;

    let mut digest = String::with_capacity(64);
    for byte in bytes {
        write!(digest, "{byte:02x}").unwrap();
    }
    digest
}

#[cfg(target_os = "linux")]
pub fn external_power() -> std::io::Result<bool> {
    use std::fs;

    let mut battery = false;
    let mut connected = false;
    for supply in fs::read_dir("/sys/class/power_supply")? {
        let path = supply?.path();
        let read = |field: &str| fs::read_to_string(path.join(field));
        if read("scope").is_ok_and(|scope| scope.trim() == "Device")
            || read("present").is_ok_and(|state| state.trim() == "0")
        {
            continue;
        }
        let Ok(kind) = read("type") else {
            continue;
        };
        if kind.trim() == "Battery" {
            battery = true;
            if let Ok(status) = read("status") {
                match status.trim() {
                    "Discharging" => return Ok(false),
                    "Charging" => connected = true,
                    _ => {}
                }
            }
        } else if read("online").is_ok_and(|state| state.trim() == "1") {
            connected = true;
        }
    }
    Ok(!battery || connected)
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Type)]
#[serde(tag = "change", rename_all = "camelCase")]
pub enum Change {
    Grow,
    Shrink { bytes: u64 },
    Trim { bytes: u64 },
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Space {
    pub partition: String,
    pub allocated: u64,
}

impl Space {
    pub fn parse(bytes: &[u8]) -> Option<Self> {
        if bytes.len() > LARGEST {
            return None;
        }
        let mut space: Self = serde_json::from_slice(bytes).ok()?;
        space.partition = partition_guid(&space.partition);
        Some(space)
    }

    pub fn to_bytes(&self) -> Vec<u8> {
        serde_json::to_vec(self).expect("the space always serializes")
    }
}

pub fn needed(allocated: u64) -> u64 {
    (allocated + allocated / 10 + GIB).div_ceil(MIB) * MIB
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    #[serde(flatten)]
    pub change: Change,
    pub partition: String,
}

impl Request {
    pub fn parse(bytes: &[u8]) -> Result<Self, String> {
        if bytes.len() > LARGEST {
            return Err("The request is too long".to_owned());
        }
        let mut request: Self = serde_json::from_slice(bytes).map_err(|error| error.to_string())?;
        request.partition = partition_guid(&request.partition);
        if request.partition.len() != 36 {
            return Err(format!("{} isn't a partition GUID", request.partition));
        }
        Ok(request)
    }

    pub fn to_bytes(&self) -> Vec<u8> {
        serde_json::to_vec(self).expect("a request always serializes")
    }
}
