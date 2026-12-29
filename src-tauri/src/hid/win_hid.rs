#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct HidDeviceInfo {
    pub path: String,
    pub vid: u16,
    pub pid: u16,
    pub version: u16,
    pub usage_page: u16,
    pub usage: u16,
    pub in_len: u16,
    pub out_len: u16,
    pub feat_len: u16,
    pub product: String,
}

#[cfg(windows)]
mod imp {
    use super::HidDeviceInfo;
    use std::ffi::OsString;
    use std::mem::{size_of, zeroed};
    use std::os::windows::ffi::OsStringExt;
    use std::ptr::{null, null_mut};
    use windows_sys::core::GUID;
    use windows_sys::Win32::Devices::DeviceAndDriverInstallation::{
        SetupDiDestroyDeviceInfoList, SetupDiEnumDeviceInterfaces, SetupDiGetClassDevsW,
        SetupDiGetDeviceInterfaceDetailW, DIGCF_DEVICEINTERFACE, DIGCF_PRESENT,
        SP_DEVICE_INTERFACE_DATA,
    };
    use windows_sys::Win32::Devices::HumanInterfaceDevice::{
        HidD_FreePreparsedData, HidD_GetAttributes, HidD_GetFeature, HidD_GetHidGuid,
        HidD_GetPreparsedData, HidD_GetProductString, HidD_SetFeature, HidP_GetCaps,
        HIDD_ATTRIBUTES, HIDP_CAPS, HIDP_STATUS_SUCCESS,
    };
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_IO_PENDING, GENERIC_READ, GENERIC_WRITE, HANDLE,
        INVALID_HANDLE_VALUE, WAIT_OBJECT_0, WAIT_TIMEOUT,
    };
    use windows_sys::Win32::Storage::FileSystem::{
        CreateFileW, ReadFile, WriteFile, FILE_FLAG_OVERLAPPED, FILE_SHARE_READ,
        FILE_SHARE_WRITE, OPEN_EXISTING,
    };
    use windows_sys::Win32::System::Threading::{CreateEventW, WaitForSingleObject};
    use windows_sys::Win32::System::IO::{CancelIo, GetOverlappedResult, OVERLAPPED};

    fn to_wide_null(s: &str) -> Vec<u16> {
        use std::os::windows::ffi::OsStrExt;
        std::ffi::OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    pub fn enumerate_hid_devices() -> Result<Vec<HidDeviceInfo>, String> {
        let mut results = Vec::new();
        unsafe {
            let mut guid: GUID = zeroed();
            HidD_GetHidGuid(&mut guid);
            let info = SetupDiGetClassDevsW(
                &guid,
                null(),
                null_mut(),
                DIGCF_PRESENT | DIGCF_DEVICEINTERFACE,
            );
            if info == INVALID_HANDLE_VALUE as isize {
                return Err(format!("SetupDiGetClassDevsW failed: {}", GetLastError()));
            }

            let mut index: u32 = 0;
            loop {
                let mut iface: SP_DEVICE_INTERFACE_DATA = zeroed();
                iface.cbSize = size_of::<SP_DEVICE_INTERFACE_DATA>() as u32;
                if SetupDiEnumDeviceInterfaces(info, null(), &guid, index, &mut iface) == 0 {
                    break;
                }
                index += 1;

                let mut required: u32 = 0;
                SetupDiGetDeviceInterfaceDetailW(
                    info,
                    &iface,
                    null_mut(),
                    0,
                    &mut required,
                    null_mut(),
                );
                if required < 8 {
                    continue;
                }

                let mut buffer = vec![0u8; required as usize];
                let cb_size: u32 = if size_of::<usize>() == 8 { 8 } else { 6 };
                buffer[0..4].copy_from_slice(&cb_size.to_le_bytes());

                if SetupDiGetDeviceInterfaceDetailW(
                    info,
                    &iface,
                    buffer.as_mut_ptr().cast(),
                    required,
                    &mut required,
                    null_mut(),
                ) == 0
                {
                    continue;
                }

                let wide_slice = std::slice::from_raw_parts(
                    buffer.as_ptr().add(4).cast::<u16>(),
                    (buffer.len() - 4) / 2,
                );
                let end = wide_slice
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(wide_slice.len());
                let path = OsString::from_wide(&wide_slice[..end])
                    .to_string_lossy()
                    .into_owned();

                let wide_path = to_wide_null(&path);
                let handle = CreateFileW(
                    wide_path.as_ptr(),
                    0,
                    FILE_SHARE_READ | FILE_SHARE_WRITE,
                    null(),
                    OPEN_EXISTING,
                    0,
                    null_mut(),
                );
                if handle == INVALID_HANDLE_VALUE {
                    continue;
                }

                let mut attrs: HIDD_ATTRIBUTES = zeroed();
                attrs.Size = size_of::<HIDD_ATTRIBUTES>() as u32;
                let has_attrs = HidD_GetAttributes(handle, &mut attrs) != 0;

                let mut prod_buf = [0u16; 128];
                let product = if HidD_GetProductString(
                    handle,
                    prod_buf.as_mut_ptr().cast(),
                    (prod_buf.len() * 2) as u32,
                ) != 0
                {
                    let len = prod_buf
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(prod_buf.len());
                    OsString::from_wide(&prod_buf[..len])
                        .to_string_lossy()
                        .into_owned()
                } else {
                    String::new()
                };

                let mut preparsed = 0isize;
                let (mut usage_page, mut usage, mut in_len, mut out_len, mut feat_len) =
                    (0u16, 0u16, 0u16, 0u16, 0u16);
                if HidD_GetPreparsedData(handle, &mut preparsed) != 0 && preparsed != 0 {
                    let mut caps: HIDP_CAPS = zeroed();
                    if HidP_GetCaps(preparsed, &mut caps) == HIDP_STATUS_SUCCESS {
                        usage_page = caps.UsagePage;
                        usage = caps.Usage;
                        in_len = caps.InputReportByteLength;
                        out_len = caps.OutputReportByteLength;
                        feat_len = caps.FeatureReportByteLength;
                    }
                    HidD_FreePreparsedData(preparsed);
                }

                CloseHandle(handle);

                if has_attrs {
                    results.push(HidDeviceInfo {
                        path,
                        vid: attrs.VendorID,
                        pid: attrs.ProductID,
                        version: attrs.VersionNumber,
                        usage_page,
                        usage,
                        in_len,
                        out_len,
                        feat_len,
                        product,
                    });
                }
            }

            SetupDiDestroyDeviceInfoList(info);
        }
        Ok(results)
    }

    pub struct FeatureHidHandle {
        handle: HANDLE,
    }

    impl FeatureHidHandle {
        /// Opens with dwDesiredAccess = 0, which Windows requires for \kbd HID collections.
        pub fn open(path: &str) -> Result<Self, String> {
            let wide = to_wide_null(path);
            let handle = unsafe {
                CreateFileW(
                    wide.as_ptr(),
                    0,
                    FILE_SHARE_READ | FILE_SHARE_WRITE,
                    null(),
                    OPEN_EXISTING,
                    0,
                    null_mut(),
                )
            };
            if handle == INVALID_HANDLE_VALUE {
                return Err(format!(
                    "无法打开键盘 HID 接口 (错误码 {})",
                    unsafe { GetLastError() }
                ));
            }
            Ok(Self { handle })
        }

        pub fn set_feature(&self, report: &[u8; 65]) -> Result<(), String> {
            let ok = unsafe { HidD_SetFeature(self.handle, report.as_ptr().cast(), 65) };
            if ok == 0 {
                return Err(format!(
                    "HidD_SetFeature 失败 (错误码 {})",
                    unsafe { GetLastError() }
                ));
            }
            Ok(())
        }

        pub fn get_feature(&self, report: &mut [u8; 65]) -> Result<(), String> {
            let ok = unsafe { HidD_GetFeature(self.handle, report.as_mut_ptr().cast(), 65) };
            if ok == 0 {
                return Err(format!(
                    "HidD_GetFeature 失败 (错误码 {})",
                    unsafe { GetLastError() }
                ));
            }
            Ok(())
        }
    }

    impl Drop for FeatureHidHandle {
        fn drop(&mut self) {
            unsafe {
                CloseHandle(self.handle);
            }
        }
    }

    pub struct IoHidHandle {
        handle: HANDLE,
        event: HANDLE,
    }

    impl IoHidHandle {
        pub fn open(path: &str) -> Result<Self, String> {
            let wide = to_wide_null(path);
            let handle = unsafe {
                CreateFileW(
                    wide.as_ptr(),
                    GENERIC_READ | GENERIC_WRITE,
                    FILE_SHARE_READ | FILE_SHARE_WRITE,
                    null(),
                    OPEN_EXISTING,
                    FILE_FLAG_OVERLAPPED,
                    null_mut(),
                )
            };
            if handle == INVALID_HANDLE_VALUE {
                return Err(format!(
                    "无法打开鼠标 HID 接口 (错误码 {})",
                    unsafe { GetLastError() }
                ));
            }
            let event = unsafe { CreateEventW(null(), 1, 0, null()) };
            if event.is_null() {
                unsafe {
                    CloseHandle(handle);
                }
                return Err("无法创建异步等待事件".to_string());
            }
            Ok(Self { handle, event })
        }

        pub fn write_report(&self, report: &[u8; 64], timeout_ms: u32) -> Result<(), String> {
            unsafe {
                let mut overlapped: OVERLAPPED = zeroed();
                overlapped.hEvent = self.event;
                let mut written: u32 = 0;
                let ok = WriteFile(
                    self.handle,
                    report.as_ptr().cast(),
                    64,
                    &mut written,
                    &mut overlapped,
                );
                if ok == 0 {
                    let err = GetLastError();
                    if err != ERROR_IO_PENDING {
                        return Err(format!("WriteFile 失败 (错误码 {})", err));
                    }
                    let wait = WaitForSingleObject(self.event, timeout_ms);
                    if wait == WAIT_TIMEOUT {
                        CancelIo(self.handle);
                        return Err("写入鼠标超时，请确认连接状态并晃动唤醒鼠标".to_string());
                    }
                    if wait != WAIT_OBJECT_0 {
                        CancelIo(self.handle);
                        return Err(format!("等待鼠标写入响应异常 (0x{:X})", wait));
                    }
                    if GetOverlappedResult(self.handle, &overlapped, &mut written, 0) == 0 {
                        return Err(format!("GetOverlappedResult 写入失败 ({})", GetLastError()));
                    }
                }
                Ok(())
            }
        }

        pub fn read_report(&self, buf: &mut [u8; 64], timeout_ms: u32) -> Result<usize, String> {
            unsafe {
                let mut overlapped: OVERLAPPED = zeroed();
                overlapped.hEvent = self.event;
                let mut read: u32 = 0;
                let ok = ReadFile(
                    self.handle,
                    buf.as_mut_ptr().cast(),
                    64,
                    &mut read,
                    &mut overlapped,
                );
                if ok == 0 {
                    let err = GetLastError();
                    if err != ERROR_IO_PENDING {
                        return Err(format!("ReadFile 失败 (错误码 {})", err));
                    }
                    let wait = WaitForSingleObject(self.event, timeout_ms);
                    if wait == WAIT_TIMEOUT {
                        CancelIo(self.handle);
                        return Err("鼠标未响应，请确认连接或晃动唤醒后重试".to_string());
                    }
                    if wait != WAIT_OBJECT_0 {
                        CancelIo(self.handle);
                        return Err(format!("等待鼠标读取响应异常 (0x{:X})", wait));
                    }
                    if GetOverlappedResult(self.handle, &overlapped, &mut read, 0) == 0 {
                        return Err(format!("GetOverlappedResult 读取失败 ({})", GetLastError()));
                    }
                }
                Ok(read as usize)
            }
        }
    }

    impl Drop for IoHidHandle {
        fn drop(&mut self) {
            unsafe {
                CloseHandle(self.event);
                CloseHandle(self.handle);
            }
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::HidDeviceInfo;

    pub fn enumerate_hid_devices() -> Result<Vec<HidDeviceInfo>, String> {
        Ok(Vec::new())
    }

    pub struct FeatureHidHandle;
    impl FeatureHidHandle {
        pub fn open(_path: &str) -> Result<Self, String> {
            Err("当前平台不支持 Windows HID".to_string())
        }
        pub fn set_feature(&self, _report: &[u8; 65]) -> Result<(), String> {
            Err("当前平台不支持 Windows HID".to_string())
        }
        pub fn get_feature(&self, _report: &mut [u8; 65]) -> Result<(), String> {
            Err("当前平台不支持 Windows HID".to_string())
        }
    }

    pub struct IoHidHandle;
    impl IoHidHandle {
        pub fn open(_path: &str) -> Result<Self, String> {
            Err("当前平台不支持 Windows HID".to_string())
        }
        pub fn write_report(&self, _report: &[u8; 64], _timeout_ms: u32) -> Result<(), String> {
            Err("当前平台不支持 Windows HID".to_string())
        }
        pub fn read_report(&self, _buf: &mut [u8; 64], _timeout_ms: u32) -> Result<usize, String> {
            Err("当前平台不支持 Windows HID".to_string())
        }
    }
}

pub use imp::{enumerate_hid_devices, FeatureHidHandle, IoHidHandle};
