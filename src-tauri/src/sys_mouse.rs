use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SystemMouseSettings {
    /// Windows pointer speed (1..=20, default 10)
    pub pointer_speed: u32,
    /// Windows "Enhance pointer precision" toggle
    pub enhance_precision: bool,
    /// Double-click interval in milliseconds (200..=900, default 500)
    pub double_click_ms: u32,
    /// Wheel scroll lines per notch (1..=20, or -1 for one screen/page at a time)
    pub wheel_lines: i32,
}

#[cfg(windows)]
pub fn read_system_mouse_settings() -> Result<SystemMouseSettings, String> {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetDoubleClickTime;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SystemParametersInfoW, SPI_GETMOUSE, SPI_GETMOUSESPEED, SPI_GETWHEELSCROLLLINES,
    };

    let mut speed: u32 = 10;
    let mut mouse_params: [i32; 3] = [6, 10, 1];
    let mut wheel_raw: u32 = 3;

    unsafe {
        if SystemParametersInfoW(
            SPI_GETMOUSESPEED,
            0,
            &mut speed as *mut u32 as *mut c_void,
            0,
        ) == 0
        {
            return Err("读取 Windows 指针速度失败".to_string());
        }
        if SystemParametersInfoW(
            SPI_GETMOUSE,
            0,
            mouse_params.as_mut_ptr() as *mut c_void,
            0,
        ) == 0
        {
            return Err("读取 Windows 指针精确度失败".to_string());
        }
        if SystemParametersInfoW(
            SPI_GETWHEELSCROLLLINES,
            0,
            &mut wheel_raw as *mut u32 as *mut c_void,
            0,
        ) == 0
        {
            return Err("读取 Windows 滚轮行数失败".to_string());
        }
        let dbl = GetDoubleClickTime();
        let wheel_lines = if wheel_raw == u32::MAX {
            -1
        } else {
            wheel_raw.clamp(1, 20) as i32
        };

        Ok(SystemMouseSettings {
            pointer_speed: speed.clamp(1, 20),
            enhance_precision: mouse_params[2] != 0,
            double_click_ms: dbl.clamp(200, 900),
            wheel_lines,
        })
    }
}

#[cfg(windows)]
pub fn write_system_mouse_settings(
    settings: &SystemMouseSettings,
) -> Result<SystemMouseSettings, String> {
    use std::ffi::c_void;
    use std::ptr::null_mut;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::SetDoubleClickTime;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SystemParametersInfoW, SPIF_SENDCHANGE, SPIF_UPDATEINIFILE, SPI_SETMOUSE,
        SPI_SETMOUSESPEED, SPI_SETWHEELSCROLLLINES,
    };

    let flags = SPIF_UPDATEINIFILE | SPIF_SENDCHANGE;
    let speed = settings.pointer_speed.clamp(1, 20);
    let mut mouse_params: [i32; 3] = if settings.enhance_precision {
        [6, 10, 1]
    } else {
        [0, 0, 0]
    };
    let wheel_u32: u32 = if settings.wheel_lines < 0 {
        u32::MAX
    } else {
        settings.wheel_lines.clamp(1, 20) as u32
    };
    let dbl = settings.double_click_ms.clamp(200, 900);

    unsafe {
        if SystemParametersInfoW(SPI_SETMOUSESPEED, 0, speed as usize as *mut c_void, flags) == 0 {
            return Err("设置 Windows 指针速度失败".to_string());
        }
        if SystemParametersInfoW(
            SPI_SETMOUSE,
            0,
            mouse_params.as_mut_ptr() as *mut c_void,
            flags,
        ) == 0
        {
            return Err("设置 Windows 指针精确度失败".to_string());
        }
        if SystemParametersInfoW(SPI_SETWHEELSCROLLLINES, wheel_u32, null_mut(), flags) == 0 {
            return Err("设置 Windows 滚轮行数失败".to_string());
        }
        if SetDoubleClickTime(dbl) == 0 {
            return Err("设置 Windows 双击速度失败".to_string());
        }
    }

    read_system_mouse_settings()
}

#[cfg(not(windows))]
pub fn read_system_mouse_settings() -> Result<SystemMouseSettings, String> {
    Err("系统鼠标设置仅支持 Windows".to_string())
}

#[cfg(not(windows))]
pub fn write_system_mouse_settings(
    _settings: &SystemMouseSettings,
) -> Result<SystemMouseSettings, String> {
    Err("系统鼠标设置仅支持 Windows".to_string())
}
