//! The apps the Start menu lists, from the shell's Apps folder, which has
//! installed programs and Store apps alike.

use std::io;

use luft_machines::types::App;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::UI::Shell::{
    BHID_EnumItems, FOLDERID_AppsFolder, IEnumShellItems, IShellItem, KF_FLAG_DEFAULT,
    SEE_MASK_NOASYNC, SHELLEXECUTEINFOW, SHGetKnownFolderItem, SIGDN, SIGDN_NORMALDISPLAY,
    SIGDN_PARENTRELATIVEPARSING, ShellExecuteExW,
};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
use windows::core::HSTRING;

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

pub fn list() -> io::Result<()> {
    com()?;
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
        let app = App {
            id: name(&item, SIGDN_PARENTRELATIVEPARSING)?,
            name: name(&item, SIGDN_NORMALDISPLAY)?,
            icon: icon::png(&item).unwrap_or_default(),
        };
        say(&app)?;
    }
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
