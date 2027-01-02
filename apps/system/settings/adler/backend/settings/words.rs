use std::borrow::Cow;
use std::fmt;

use adler::Type;
use gio::glib::{Variant, VariantTy, variant::*};
use serde::{Deserialize, Serialize};

/// Settings that only take certain words, which are those of their schema.
macro_rules! words {
    ($($name:ident { $($word:ident: $text:literal,)* })*) => {$(
        #[derive(Serialize, Deserialize, Type, Clone, Copy, PartialEq)]
        pub enum $name {
            $(#[serde(rename = $text)] $word,)*
        }

        impl fmt::Display for $name {
            fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str(match self {
                    $(Self::$word => $text,)*
                })
            }
        }

        impl StaticVariantType for $name {
            fn static_variant_type() -> Cow<'static, VariantTy> {
                String::static_variant_type()
            }
        }

        impl FromVariant for $name {
            fn from_variant(variant: &Variant) -> Option<Self> {
                match variant.str()? {
                    $($text => Some(Self::$word),)*
                    _ => None,
                }
            }
        }
    )*};
}

words! {
    DictationEngine {
        Automatic: "automatic",
        Parakeet: "parakeet",
        Whisper: "whisper",
    }
    CopilotPress {
        Search: "search",
        App: "app",
        Nothing: "nothing",
    }
    Hand {
        Right: "right",
        Left: "left",
    }
    PenAction {
        Middle: "middle",
        Right: "right",
        Back: "back",
        Forward: "forward",
        SwitchMonitor: "switch-monitor",
        Keybinding: "keybinding",
        Eraser: "eraser",
        Screenshot: "screenshot",
        Notes: "notes",
        Gust: "gust",
        Nothing: "nothing",
    }
    EraserMode {
        Default: "default",
        Button: "button",
    }
    DarkSchedule {
        Off: "off",
        Sunset: "sunset",
        Custom: "custom",
    }
    Accent {
        Wallpaper: "wallpaper",
        White: "white",
        Custom: "custom",
    }
    IconStyle {
        Default: "default",
        Tinted: "tinted",
        Clear: "clear",
        Monochrome: "monochrome",
    }
    DatePlace {
        Above: "above",
        Below: "below",
    }
    LockMaterial {
        Frosted: "frosted",
        Fluted: "fluted",
        Luca: "luca",
        Maris: "maris",
        Rina: "rina",
        Clear: "clear",
    }
    LockTransition {
        Fade: "fade",
        Slide: "slide",
    }
    ClockFace {
        Monument: "monument",
        Centered: "centered",
        Stacked: "stacked",
        Serif: "serif",
        Heavy: "heavy",
        Thin: "thin",
    }
    LockPlace {
        TopStart: "top-start",
        TopCenter: "top-center",
        TopEnd: "top-end",
        MiddleStart: "middle-start",
        MiddleCenter: "middle-center",
        BottomStart: "bottom-start",
        BottomCenter: "bottom-center",
    }
    VariableRefresh {
        Games: "games",
        Fullscreen: "fullscreen",
    }
    TaskbarDisplays {
        All: "all",
        Primary: "primary",
    }
    TilingMode {
        Off: "off",
        Tiling: "tiling",
        Scrolling: "scrolling",
    }
    TilingLayout {
        Dwindle: "dwindle",
        Master: "master",
    }
    TilingGaps {
        None: "none",
        Small: "small",
        Medium: "medium",
        Large: "large",
    }
    WeekStart {
        Automatic: "automatic",
        Monday: "monday",
        Sunday: "sunday",
    }
    NewWindows {
        BesideFocused: "beside-focused",
        AtEnd: "at-end",
    }
    SearchEngine {
        Duckduckgo: "duckduckgo",
        Google: "google",
        Bing: "bing",
        Brave: "brave",
        Ecosia: "ecosia",
        Startpage: "startpage",
        Kagi: "kagi",
    }
    StartLook {
        Panel: "panel",
        Palette: "palette",
    }
    ColorScheme {
        Default: "default",
        PreferDark: "prefer-dark",
        PreferLight: "prefer-light",
    }
    ClockFormat {
        TwentyFourHours: "24h",
        TwelveHours: "12h",
    }
    PictureFit {
        None: "none",
        Wallpaper: "wallpaper",
        Centered: "centered",
        Scaled: "scaled",
        Stretched: "stretched",
        Zoom: "zoom",
        Spanned: "spanned",
    }
    IconArrangement {
        Grid: "grid",
        Free: "free",
    }
    IconOrder {
        Name: "name",
        Kind: "kind",
        Modified: "modified",
    }
    IconSize {
        Small: "small",
        Medium: "medium",
        Large: "large",
    }
    GlassMaterial {
        Luca: "luca",
        Maris: "maris",
        Rina: "rina",
    }
    Blurs {
        Everything: "everything",
        Wallpaper: "wallpaper",
    }
    Acceleration {
        Default: "default",
        Flat: "flat",
        Adaptive: "adaptive",
        Custom: "custom",
    }
    TouchpadEvents {
        Enabled: "enabled",
        Disabled: "disabled",
        DisabledOnExternalMouse: "disabled-on-external-mouse",
    }
    ClickMethod {
        Default: "default",
        None: "none",
        Areas: "areas",
        Fingers: "fingers",
    }
    ReducedMotion {
        NoPreference: "no-preference",
        Reduce: "reduce",
    }
    VisualBell {
        FullscreenFlash: "fullscreen-flash",
        FrameFlash: "frame-flash",
    }
    PostVisibility {
        NoOne: "no-one",
        YourDevices: "your-devices",
        Everyone: "everyone",
    }
    IdleAction {
        Blank: "blank",
        Suspend: "suspend",
        Shutdown: "shutdown",
        Interactive: "interactive",
        Nothing: "nothing",
        Logout: "logout",
    }
    PowerButton {
        Nothing: "nothing",
        Suspend: "suspend",
        Interactive: "interactive",
    }
    ProxyMode {
        None: "none",
        Manual: "manual",
        Auto: "auto",
    }
    BarShape {
        Bar: "bar",
        Floating: "floating",
        Separate: "separate",
    }
    BarLook {
        Glass: "glass",
        Solid: "solid",
        Transparent: "transparent",
        Accent: "accent",
        Gradient: "gradient",
    }
    AutoHide {
        Never: "never",
        Always: "always",
        Windows: "windows",
    }
}
