use std::borrow::Cow;

use adler::Type;
use gio::glib::{Variant, VariantTy, variant::*};
use gio::prelude::*;
use serde::Serialize;

/// The file a setting names by its address, when it’s one on this computer.
#[derive(Serialize, Type)]
#[serde(transparent)]
pub struct FilePath(Option<String>);

impl StaticVariantType for FilePath {
    fn static_variant_type() -> Cow<'static, VariantTy> {
        String::static_variant_type()
    }
}

impl FromVariant for FilePath {
    fn from_variant(variant: &Variant) -> Option<Self> {
        let path = gio::File::for_uri(variant.str()?).path();
        Some(Self(
            path.and_then(|path| path.into_os_string().into_string().ok()),
        ))
    }
}

/// A moment, in seconds since 1970.
#[derive(Serialize, Type)]
#[serde(transparent)]
pub struct Seconds(#[specta(type = f64)] i64);

impl StaticVariantType for Seconds {
    fn static_variant_type() -> Cow<'static, VariantTy> {
        i64::static_variant_type()
    }
}

impl FromVariant for Seconds {
    fn from_variant(variant: &Variant) -> Option<Self> {
        variant.get().map(Self)
    }
}
