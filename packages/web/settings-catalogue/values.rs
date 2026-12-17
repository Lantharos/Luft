use gio::{
    glib::{Variant, VariantTy},
    prelude::*,
};
use serde_json::Value as Json;

pub fn number(value: &Variant) -> Option<f64> {
    value
        .get::<f64>()
        .or_else(|| value.get::<i32>().map(f64::from))
        .or_else(|| value.get::<u32>().map(f64::from))
        .or_else(|| value.get::<i64>().map(|number| number as f64))
        .or_else(|| value.get::<u64>().map(|number| number as f64))
        .or_else(|| value.get::<i16>().map(f64::from))
        .or_else(|| value.get::<u16>().map(f64::from))
        .or_else(|| value.get::<u8>().map(f64::from))
}

pub fn to_json(value: &Variant) -> Json {
    if let Some(on) = value.get::<bool>() {
        return Json::Bool(on);
    }
    if let Some(text) = value.str() {
        return Json::String(text.to_owned());
    }
    if let Some(double) = value.get::<f64>() {
        return Json::from(double);
    }
    number(value).map_or_else(
        || Json::String(value.print(true).to_string()),
        |number| Json::from(number as i64),
    )
}

pub fn from_json(value: &Json, kind: &VariantTy) -> Option<Variant> {
    Some(match (kind.as_str(), value) {
        ("b", Json::Bool(on)) => on.to_variant(),
        ("s", Json::String(text)) => text.to_variant(),
        ("d", value) => value.as_f64()?.to_variant(),
        ("i", value) => i32::try_from(value.as_i64()?).ok()?.to_variant(),
        ("u", value) => u32::try_from(value.as_i64()?).ok()?.to_variant(),
        ("x", value) => value.as_i64()?.to_variant(),
        ("t", value) => value.as_u64()?.to_variant(),
        ("n", value) => i16::try_from(value.as_i64()?).ok()?.to_variant(),
        ("q", value) => u16::try_from(value.as_i64()?).ok()?.to_variant(),
        ("y", value) => u8::try_from(value.as_i64()?).ok()?.to_variant(),
        _ => return None,
    })
}
