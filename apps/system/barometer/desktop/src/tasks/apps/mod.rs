mod desktop;
mod program;
mod scopes;
mod windows;

pub use desktop::{AppInfo, Unit, is_desktop_app, is_shared};
pub use program::running;
pub use scopes::{CGROUPS, Scopes, members, nested_members};
pub use windows::{OpenWindows, Window, Windowed};
