//! The machine's display scale, set to the desktop's so its windows show
//! one pixel to one. Windows changes it at once through display
//! configuration requests Settings uses, which the SDK doesn't name.

use windows::Win32::Devices::Display::{
    DISPLAYCONFIG_DEVICE_INFO_HEADER, DISPLAYCONFIG_DEVICE_INFO_TYPE, DISPLAYCONFIG_MODE_INFO,
    DISPLAYCONFIG_PATH_INFO, DisplayConfigGetDeviceInfo, DisplayConfigSetDeviceInfo,
    GetDisplayConfigBufferSizes, QDC_ONLY_ACTIVE_PATHS, QueryDisplayConfig,
};
use windows::Win32::Foundation::ERROR_SUCCESS;

const GET_SCALE: i32 = -3;
const SET_SCALE: i32 = -4;
/// The scales Settings offers, in percent; Windows counts them from the one
/// it recommends for the screen.
const STEPS: &[u32] = &[100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];

#[repr(C)]
struct Get {
    header: DISPLAYCONFIG_DEVICE_INFO_HEADER,
    lowest: i32,
    current: i32,
    highest: i32,
}

#[repr(C)]
struct Set {
    header: DISPLAYCONFIG_DEVICE_INFO_HEADER,
    step: i32,
}

fn header(
    kind: i32,
    size: usize,
    path: &DISPLAYCONFIG_PATH_INFO,
) -> DISPLAYCONFIG_DEVICE_INFO_HEADER {
    DISPLAYCONFIG_DEVICE_INFO_HEADER {
        r#type: DISPLAYCONFIG_DEVICE_INFO_TYPE(kind),
        size: size as u32,
        adapterId: path.sourceInfo.adapterId,
        id: path.sourceInfo.id,
    }
}

fn screen() -> Option<DISPLAYCONFIG_PATH_INFO> {
    let (mut paths, mut modes) = (0, 0);
    // SAFETY: the buffers have the counts Windows asked for.
    unsafe {
        if GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut paths, &mut modes)
            != ERROR_SUCCESS
        {
            return None;
        }
        let mut path_list = vec![DISPLAYCONFIG_PATH_INFO::default(); paths as usize];
        let mut mode_list = vec![DISPLAYCONFIG_MODE_INFO::default(); modes as usize];
        if QueryDisplayConfig(
            QDC_ONLY_ACTIVE_PATHS,
            &mut paths,
            path_list.as_mut_ptr(),
            &mut modes,
            mode_list.as_mut_ptr(),
            None,
        ) != ERROR_SUCCESS
        {
            return None;
        }
        path_list.into_iter().next()
    }
}

fn steps(path: &DISPLAYCONFIG_PATH_INFO) -> Option<Get> {
    let mut get = Get {
        header: header(GET_SCALE, size_of::<Get>(), path),
        lowest: 0,
        current: 0,
        highest: 0,
    };
    // SAFETY: the request is the size its header says.
    (unsafe { DisplayConfigGetDeviceInfo(&mut get.header) } == 0).then_some(get)
}

/// The scale now, in percent.
pub fn current() -> u32 {
    screen()
        .and_then(|path| steps(&path))
        .and_then(|get| STEPS.get((get.current - get.lowest) as usize).copied())
        .unwrap_or(100)
}

pub fn set(percent: u32) {
    let Some(path) = screen() else {
        return;
    };
    let Some(get) = steps(&path) else {
        return;
    };
    let nearest = STEPS
        .iter()
        .enumerate()
        .min_by_key(|(_, step)| step.abs_diff(percent))
        .map_or(0, |(index, _)| index as i32);
    let step = (nearest + get.lowest).clamp(get.lowest, get.highest);
    if step == get.current {
        return;
    }
    let set = Set {
        header: header(SET_SCALE, size_of::<Set>(), &path),
        step,
    };
    // SAFETY: the request is the size its header says.
    unsafe { DisplayConfigSetDeviceInfo(&set.header) };
}
