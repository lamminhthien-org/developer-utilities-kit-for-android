use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::{AppPackage, CommandResult};

/// Parses lines from `pm list packages -f [-3|-s]`.
pub fn parse_packages(output: &str, is_system: bool) -> Vec<AppPackage> {
    let mut apps = Vec::new();
    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("package:") {
            if let Some((apk_path, pkg_name)) = rest.rsplit_once('=') {
                let pkg = pkg_name.trim();
                let apk = apk_path.trim();
                if !pkg.is_empty() {
                    apps.push(AppPackage {
                        package_name: pkg.to_string(),
                        is_system,
                        apk_path: if apk.is_empty() {
                            None
                        } else {
                            Some(apk.to_string())
                        },
                    });
                }
            } else if !rest.trim().is_empty() {
                apps.push(AppPackage {
                    package_name: rest.trim().to_string(),
                    is_system,
                    apk_path: None,
                });
            }
        }
    }
    apps.sort_by(|a, b| a.package_name.cmp(&b.package_name));
    apps
}

pub async fn list_apps(
    adb_bin: &str,
    serial: &str,
    include_system: bool,
) -> Result<Vec<AppPackage>, String> {
    let user_res = run_adb_shell(adb_bin, serial, "pm list packages -f -3").await?;
    if !user_res.success {
        return Err(user_res.message);
    }

    let mut apps = parse_packages(&user_res.stdout, false);

    if include_system {
        let sys_res = run_adb_shell(adb_bin, serial, "pm list packages -f -s").await?;
        if sys_res.success {
            apps.extend(parse_packages(&sys_res.stdout, true));
            apps.sort_by(|a, b| a.package_name.cmp(&b.package_name));
        }
    }

    Ok(apps)
}

pub async fn install_apk(
    adb_bin: &str,
    serial: &str,
    apk_path: &str,
) -> Result<CommandResult, String> {
    let trimmed = apk_path.trim();
    if trimmed.is_empty() {
        return Err("APK path cannot be empty".to_string());
    }
    run_adb(adb_bin, &["-s", serial, "install", "-r", trimmed]).await
}

pub async fn uninstall_app(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    run_adb(adb_bin, &["-s", serial, "uninstall", package_name]).await
}

pub async fn clear_app_data(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    let cmd = format!("pm clear {package_name}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn force_stop_app(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    let cmd = format!("am force-stop {package_name}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn launch_app(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    let pkg = package_name.trim();
    if pkg.is_empty() {
        return Err("Package name cannot be empty".to_string());
    }
    let cmd = format!("monkey -p {pkg} -c android.intent.category.LAUNCHER 1");
    run_adb_shell(adb_bin, serial, &cmd).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_packages() {
        let output = "\
package:/data/app/~~abc/com.example.zeta-1/base.apk=com.example.zeta
package:/data/app/~~def/com.example.alpha-2/base.apk=com.example.alpha
package:com.example.nopath
";
        let apps = parse_packages(output, false);
        assert_eq!(apps.len(), 3);
        assert_eq!(apps[0].package_name, "com.example.alpha");
        assert_eq!(
            apps[0].apk_path.as_deref(),
            Some("/data/app/~~def/com.example.alpha-2/base.apk")
        );
        assert!(!apps[0].is_system);

        assert_eq!(apps[1].package_name, "com.example.nopath");
        assert_eq!(apps[1].apk_path, None);

        assert_eq!(apps[2].package_name, "com.example.zeta");
    }
}
