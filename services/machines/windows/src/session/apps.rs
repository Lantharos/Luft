//! The apps the Start menu lists, from the shell's Apps folder, which has
//! installed programs and Store apps alike.

use std::collections::HashMap;
use std::io;

use luft_machines::types::App;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::UI::Shell::{
    BHID_EnumItems, FOLDERID_AppsFolder, IEnumShellItems, IShellItem, KF_FLAG_DEFAULT,
    SEE_MASK_NOASYNC, SHELLEXECUTEINFOW, SHGetKnownFolderItem, SHGetKnownFolderPath, SIGDN,
    SIGDN_NORMALDISPLAY, SIGDN_PARENTRELATIVEPARSING, ShellExecuteExW,
};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
use windows::core::{GUID, HSTRING};

use super::{com, icon, say};

fn name(item: &IShellItem, kind: SIGDN) -> io::Result<String> {
    // SAFETY: the shell allocates the name, which is freed after copying.
    unsafe {
        let name = item.GetDisplayName(kind)?;
        let text = name.to_string().unwrap_or_default();
        CoTaskMemFree(Some(name.0.cast()));
        Ok(text)
    }
}

/// Calls `each` for every app the Start menu lists, on a thread COM is
/// initialized on.
fn each_app(mut each: impl FnMut(IShellItem) -> io::Result<()>) -> io::Result<()> {
    // SAFETY: COM is initialized on this thread for all the calls below.
    let items: IEnumShellItems = unsafe {
        let folder: IShellItem = SHGetKnownFolderItem(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None)?;
        folder.BindToHandler(None, &BHID_EnumItems)?
    };
    loop {
        let mut item = [None];
        let mut fetched = 0;
        // SAFETY: the slice and count are what Next fills in.
        let _ = unsafe { items.Next(&mut item, Some(&mut fetched)) };
        let Some(item) = item[0].take().filter(|_| fetched == 1) else {
            return Ok(());
        };
        each(item)?;
    }
}

pub fn list() -> io::Result<()> {
    com()?;
    each_app(|item| {
        say(&App {
            id: name(&item, SIGDN_PARENTRELATIVEPARSING)?,
            name: name(&item, SIGDN_NORMALDISPLAY)?,
            icon: icon::png(&item).unwrap_or_default(),
        })
    })
}

/// A program's path from an app id like `{known folder}\\notepad.exe`.
fn program(id: &str) -> Option<String> {
    let (folder, rest) = id.strip_prefix('{')?.split_once("}\\")?;
    let folder = GUID::try_from(folder).ok()?;
    // SAFETY: the shell allocates the path, which is freed after copying.
    let base = unsafe {
        let path = SHGetKnownFolderPath(&folder, KF_FLAG_DEFAULT, None).ok()?;
        let text = path.to_string().ok();
        CoTaskMemFree(Some(path.0.cast()));
        text?
    };
    Some(format!("{base}\\{rest}"))
}

/// File Explorer's entry, which names no program.
const EXPLORER: &str = "Microsoft.Windows.Explorer";

/// The apps that are plain programs, by their program's lowercase path,
/// for telling which app a window that names none belongs to.
pub fn programs() -> io::Result<HashMap<String, String>> {
    let mut programs = HashMap::new();
    each_app(|item| {
        let id = name(&item, SIGDN_PARENTRELATIVEPARSING)?;
        let path = match id.as_str() {
            EXPLORER => program(r"{F38BF404-1D43-42F2-9305-67DE0B28FC23}\explorer.exe"),
            _ => program(&id).or_else(|| id.ends_with(".exe").then(|| id.clone())),
        };
        if let Some(path) = path {
            programs.insert(path.to_lowercase(), id);
        }
        Ok(())
    })?;
    Ok(programs)
}

pub fn launch(app: &str) -> io::Result<()> {
    com()?;
    let file = HSTRING::from(format!(r"shell:AppsFolder\{app}"));
    let mut execute = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOASYNC,
        lpFile: windows::core::PCWSTR(file.as_ptr()),
        nShow: SW_SHOWNORMAL.0,
        ..Default::default()
    };
    // SAFETY: the struct and the string it points at outlive the call.
    unsafe { ShellExecuteExW(&mut execute) }.map_err(io::Error::from)
}
