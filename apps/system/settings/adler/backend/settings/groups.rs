use std::collections::HashMap;

use super::stored::{FilePath, Seconds};
use super::words::*;

groups! {
    DatetimeSettings("datetime", "org.gnome.desktop.datetime") {
        automatic_timezone: bool,
    }
    DrivesSettings("drives", "com.lantharos.luft.drives") {
        mount_internal: bool,
    }
    LocaleSettings("locale", "org.gnome.system.locale") {
        region: String,
    }
    SourcesSettings("sources", "org.gnome.desktop.input-sources") {
        sources: Vec<(String, String)>,
        xkb_options: Vec<String>,
    }
    DictationSettings("dictation", "com.lantharos.luft.dictation") {
        enabled: bool,
        language: String,
        engine: DictationEngine,
    }
    CopilotSettings("copilot", "com.lantharos.luft.copilot-key") {
        hold: bool,
        seen: bool,
        press: CopilotPress,
        app: String,
    }
    MediaSettings("media", "com.lantharos.luft.media-keys") {
        lock_key_notices: bool,
    }
    PenSettings("pen", "com.lantharos.luft.pen") {
        hand: Hand,
        button_keybinding: String,
        secondary_button_keybinding: String,
        eraser_button_keybinding: String,
        button_action: PenAction,
        secondary_button_action: PenAction,
        eraser_button_action: PenAction,
        eraser_button_mode: EraserMode,
        pressure_curve: Vec<i32>,
        eraser_pressure_curve: Vec<i32>,
    }
    LuftSettings("luft", "com.lantharos.luft") {
        wallpaper_shuffle: String,
        wallpaper_shuffle_every: u32,
        wallpaper_shuffled: Seconds,
        wallpaper_focus: (f64, f64),
        wallpaper_focus_dark: (f64, f64),
        live_wallpaper: FilePath,
        live_wallpaper_dark: FilePath,
        live_wallpaper_on_battery: bool,
        dark_schedule: DarkSchedule,
        dark_schedule_from: f64,
        dark_schedule_to: f64,
        online_lookups: bool,
        accent: Accent,
        accent_color: String,
        pure_black: bool,
        rounded_window_corners: bool,
        app_icon_style: IconStyle,
        app_icon_tint: String,
        lock_screen_date: DatePlace,
        lock_screen_material: LockMaterial,
        lock_screen_picture: String,
        lock_screen_picture_shown: String,
        lock_screen_transition: LockTransition,
        lock_screen_clock: ClockFace,
        lock_screen_clock_size: f64,
        lock_screen_clock_place: LockPlace,
        lock_screen_widgets_place: LockPlace,
        lock_screen_sign_in_place: LockPlace,
        lock_screen_widgets: Vec<String>,
        lock_screen_clock_color: String,
        variable_refresh: VariableRefresh,
        touch_taskbar_off: Vec<String>,
        taskbar_shown: bool,
        taskbar_arrangement: Vec<(String, Vec<String>)>,
        taskbar_show_pinned: bool,
        taskbar_badges: bool,
        taskbar_displays: TaskbarDisplays,
        taskbar_windows_per_display: bool,
        window_tiling: TilingMode,
        tiling_layout: TilingLayout,
        tiling_gaps: TilingGaps,
        board: bool,
        shake_to_find_pointer: bool,
        favorite_apps: Vec<String>,
        week_start: WeekStart,
        lock_screen_content: bool,
        taskbar_windows_per_workspace: bool,
        taskbar_gust_button: bool,
        gust_pin_new_apps: bool,
        reopen_apps: bool,
        tiling_new_windows: NewWindows,
        see_through_apps: Vec<String>,
        see_through_keep_text: bool,
        search_web_engine: SearchEngine,
        gust_look: StartLook,
        see_through_opacity: f64,
        theme_apps: bool,
        floating_apps: Vec<String>,
    }
    InterfaceSettings("interface", "org.gnome.desktop.interface") {
        color_scheme: ColorScheme,
        clock_format: ClockFormat,
        clock_show_seconds: bool,
        clock_show_weekday: bool,
        show_battery_percentage: bool,
        text_scaling_factor: f64,
        cursor_theme: String,
        cursor_size: i32,
        locate_pointer: bool,
        enable_animations: bool,
        enable_hot_corners: bool,
    }
    BackgroundSettings("background", "org.gnome.desktop.background") {
        picture_uri: FilePath,
        picture_uri_dark: FilePath,
        picture_options: PictureFit,
    }
    DesktopSettings("desktop", "com.lantharos.luft.desktop") {
        icons: bool,
        home: bool,
        trash: bool,
        drives: bool,
        network: bool,
        arrangement: IconArrangement,
        sort: IconOrder,
        size: IconSize,
    }
    GlassSettings("glass", "com.lantharos.luft.glass") {
        rina_frost: f64,
        rina_window_frost: f64,
        material: GlassMaterial,
        blurs: Blurs,
        wallpaper_on_power_saver: bool,
    }
    LoudnessSettings("loudness", "org.gnome.desktop.sound") {
        allow_volume_above_100_percent: bool,
        event_sounds: bool,
    }
    SoundsSettings("sounds", "com.lantharos.luft.sounds") {
        notifications: bool,
        devices: bool,
        volume_feedback: bool,
        custom: HashMap<String, String>,
        volume: f64,
        screenshots: bool,
        recording: bool,
        sign_in: bool,
        keyboard: bool,
    }
    MouseSettings("mouse", "org.gnome.desktop.peripherals.mouse") {
        speed: f64,
        accel_profile: Acceleration,
        left_handed: bool,
        natural_scroll: bool,
    }
    TouchpadSettings("touchpad", "org.gnome.desktop.peripherals.touchpad") {
        speed: f64,
        tap_to_click: bool,
        send_events: TouchpadEvents,
        two_finger_scrolling_enabled: bool,
        edge_scrolling_enabled: bool,
        scroll_speed: f64,
        click_method: ClickMethod,
        natural_scroll: bool,
        disable_while_typing: bool,
    }
    KeyboardSettings("keyboard", "org.gnome.desktop.peripherals.keyboard") {
        repeat: bool,
        delay: u32,
        repeat_interval: u32,
    }
    TypingSettings("typing", "org.gnome.desktop.a11y.keyboard") {
        stickykeys_enable: bool,
        slowkeys_delay: i32,
        bouncekeys_delay: i32,
        slowkeys_enable: bool,
        bouncekeys_enable: bool,
        mousekeys_enable: bool,
    }
    SeeingSettings("seeing", "org.gnome.desktop.a11y.interface") {
        high_contrast: bool,
        reduced_motion: ReducedMotion,
    }
    AccessSettings("access", "org.gnome.desktop.a11y.applications") {
        screen_reader_enabled: bool,
        screen_magnifier_enabled: bool,
        screen_keyboard_enabled: bool,
    }
    PrivacySettings("privacy", "org.gnome.desktop.privacy") {
        disable_camera: bool,
        disable_microphone: bool,
        remember_recent_files: bool,
        recent_files_max_age: i32,
        remove_old_temp_files: bool,
        remove_old_trash_files: bool,
        old_files_age: u32,
    }
    LocationSettings("location", "org.gnome.system.location") {
        enabled: bool,
    }
    ScreensaverSettings("screensaver", "org.gnome.desktop.screensaver") {
        lock_enabled: bool,
        lock_delay: u32,
    }
    MagnifierSettings("magnifier", "org.gnome.desktop.a11y.magnifier") {
        mag_factor: f64,
    }
    PointingSettings("pointing", "org.gnome.desktop.a11y.mouse") {
        secondary_click_enabled: bool,
        secondary_click_time: f64,
        dwell_click_enabled: bool,
        dwell_time: f64,
    }
    WmSettings("wm", "org.gnome.desktop.wm.preferences") {
        visual_bell: bool,
        visual_bell_type: VisualBell,
    }
    NotificationsSettings("notifications", "org.gnome.desktop.notifications") {
        show_banners: bool,
        show_in_lock_screen: bool,
    }
    SessionSettings("session", "org.gnome.desktop.session") {
        idle_delay: u32,
    }
    PostSettings("post", "com.lantharos.luft.post") {
        visibility: PostVisibility,
        name: String,
        devices: Vec<(String, String)>,
        folder: String,
        copy_text: bool,
        copy_picture: bool,
    }
    HousekeepingSettings("housekeeping", "com.lantharos.luft.housekeeping") {
        remove_old_screenshots: bool,
    }
    PowerSettings("power", "com.lantharos.luft.power") {
        idle_dim: bool,
        idle_brightness: i32,
        sleep_inactive_ac_type: IdleAction,
        sleep_inactive_ac_timeout: i32,
        sleep_inactive_battery_type: IdleAction,
        sleep_inactive_battery_timeout: i32,
        power_button_action: PowerButton,
        power_saver_profile_on_low_battery: bool,
        power_saver_battery_level: i32,
    }
    NightSettings("night", "com.lantharos.luft.night-light") {
        enabled: bool,
        temperature: u32,
        schedule_automatic: bool,
        schedule_from: f64,
        schedule_to: f64,
    }
    ProxySettings("proxy", "org.gnome.system.proxy") {
        mode: ProxyMode,
        autoconfig_url: String,
        ignore_hosts: Vec<String>,
    }
    HttpSettings("http", "org.gnome.system.proxy.http") {
        host: String,
        port: i32,
    }
    HttpsSettings("https", "org.gnome.system.proxy.https") {
        host: String,
        port: i32,
    }
    SocksSettings("socks", "org.gnome.system.proxy.socks") {
        host: String,
        port: i32,
    }
    LeftSettings("left", "com.lantharos.luft.taskbar.left") {
        shape: BarShape,
        look: BarLook,
        size: i32,
        auto_hide: AutoHide,
    }
    BottomSettings("bottom", "com.lantharos.luft.taskbar.bottom") {
        shape: BarShape,
        look: BarLook,
        size: i32,
        auto_hide: AutoHide,
    }
    TopSettings("top", "com.lantharos.luft.taskbar.top") {
        shape: BarShape,
        look: BarLook,
        size: i32,
        auto_hide: AutoHide,
    }
    RightSettings("right", "com.lantharos.luft.taskbar.right") {
        shape: BarShape,
        look: BarLook,
        size: i32,
        auto_hide: AutoHide,
    }
}
