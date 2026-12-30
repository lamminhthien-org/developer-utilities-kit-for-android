use crate::models::{AppState, MacroAction, MacroPlaybackConfig, MacroPlaybackEvent};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::process::Command;
use tokio::sync::watch;

const SLEEP_CHUNK_MS: u64 = 50;

/// Escapes text for Android's `adb shell input text <escaped>`.
/// Replaces spaces with `%s` and backslash-escapes shell metacharacters.
pub fn escape_shell_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 8);
    for ch in input.chars() {
        match ch {
            ' ' => out.push_str("%s"),
            '\\' | '\'' | '"' | '`' | '$' | '&' | ';' | '|' | '(' | ')' | '<' | '>' | '!'
            | '#' | '*' | '?' | '[' | ']' | '~' | '{' | '}' => {
                out.push('\\');
                out.push(ch);
            }
            _ => out.push(ch),
        }
    }
    out
}

fn emit_playback(app: &AppHandle, event: MacroPlaybackEvent) {
    let _ = app.emit("macro-playback-event", event);
}

/// Sleeps for `duration_ms` in small chunks so Stop cancellation is responsive.
/// Returns `true` if cancelled via `stop_rx`.
async fn interruptible_sleep(duration_ms: u64, stop_rx: &mut watch::Receiver<bool>) -> bool {
    let mut remaining = duration_ms;
    while remaining > 0 {
        if *stop_rx.borrow() {
            return true;
        }
        let chunk = remaining.min(SLEEP_CHUNK_MS);
        tokio::select! {
            _ = stop_rx.changed() => {
                if *stop_rx.borrow() {
                    return true;
                }
            }
            _ = tokio::time::sleep(Duration::from_millis(chunk)) => {
                remaining = remaining.saturating_sub(chunk);
            }
        }
    }
    *stop_rx.borrow()
}

async fn run_adb_input(adb_bin: &str, serial: &str, input_args: &[String]) -> Result<(), String> {
    let started = std::time::Instant::now();
    let mut full_args: Vec<String> = vec![
        "-s".to_string(),
        serial.to_string(),
        "shell".to_string(),
        "input".to_string(),
    ];
    full_args.extend(input_args.iter().cloned());
    let arg_refs: Vec<&str> = full_args.iter().map(|s| s.as_str()).collect();
    let command_str = crate::event_log::format_command(adb_bin, &arg_refs);

    let mut cmd = Command::new(adb_bin);
    cmd.args(["-s", serial, "shell", "input"]);
    cmd.args(input_args);

    let output = match cmd.output().await {
        Ok(o) => o,
        Err(e) => {
            let err_msg = format!("Failed to run adb shell input: {e}");
            crate::event_log::record(
                "adb",
                "macro_input",
                Some(serial.to_string()),
                command_str,
                full_args,
                "",
                &err_msg,
                None,
                false,
                started.elapsed().as_millis() as u64,
                None,
            );
            return Err(err_msg);
        }
    };

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let success = output.status.success();
    crate::event_log::record(
        "adb",
        "macro_input",
        Some(serial.to_string()),
        command_str,
        full_args,
        &stdout,
        &stderr,
        output.status.code(),
        success,
        started.elapsed().as_millis() as u64,
        None,
    );

    if !success {
        let msg = if !stderr.is_empty() { stderr } else { stdout };
        return Err(format!("adb input failed: {msg}"));
    }

    Ok(())
}

/// Stops any active macro playback task immediately.
pub async fn stop_playback(state: &AppState) {
    if let Some(tx) = state.macro_stop_tx.lock().await.take() {
        let _ = tx.send(true);
    }
}

/// Plays a `MacroScript` on `config.serial` in a background task, emitting
/// `"macro-playback-event"` progress updates.
pub async fn play_macro(
    app: AppHandle,
    state: &AppState,
    adb_bin: String,
    config: MacroPlaybackConfig,
) -> Result<(), String> {
    stop_playback(state).await;

    let speed = if config.speed.is_finite() {
        config.speed.clamp(0.25, 4.0)
    } else {
        1.0
    };
    let total_loops = config.loops.max(1);
    let total_steps = config.script.actions.len();
    let serial = config.serial;
    let actions = config.script.actions;

    let (stop_tx, mut stop_rx) = watch::channel(false);
    *state.macro_stop_tx.lock().await = Some(stop_tx);

    emit_playback(
        &app,
        MacroPlaybackEvent {
            status: "playing".to_string(),
            current_loop: 1,
            total_loops,
            current_step: 0,
            total_steps,
            message: format!("Starting playback ({total_loops} loop(s), {speed:.2}x)..."),
        },
    );

    tokio::spawn(async move {
        let scale = |ms: u64| -> u64 { ((ms as f64) / speed).round() as u64 };

        for current_loop in 1..=total_loops {
            for (idx, action) in actions.iter().enumerate() {
                if *stop_rx.borrow() {
                    emit_playback(
                        &app,
                        MacroPlaybackEvent {
                            status: "stopped".to_string(),
                            current_loop,
                            total_loops,
                            current_step: idx,
                            total_steps,
                            message: "Playback stopped by user.".to_string(),
                        },
                    );
                    return;
                }

                let step_num = idx + 1;
                let (delay_ms, step_msg, cmd_args) = match action {
                    MacroAction::Tap { x, y, delay_ms } => (
                        scale(*delay_ms),
                        format!("Tap ({x}, {y})"),
                        Some(vec!["tap".to_string(), x.to_string(), y.to_string()]),
                    ),
                    MacroAction::Swipe {
                        x1,
                        y1,
                        x2,
                        y2,
                        duration_ms,
                        delay_ms,
                    } => {
                        let dur = scale(*duration_ms).max(50);
                        (
                            scale(*delay_ms),
                            format!("Swipe ({x1}, {y1}) -> ({x2}, {y2}) ({dur}ms)"),
                            Some(vec![
                                "swipe".to_string(),
                                x1.to_string(),
                                y1.to_string(),
                                x2.to_string(),
                                y2.to_string(),
                                dur.to_string(),
                            ]),
                        )
                    }
                    MacroAction::Sleep { duration_ms } => {
                        let scaled = scale(*duration_ms);
                        (scaled, format!("Sleep {scaled}ms"), None)
                    }
                    MacroAction::Text { value, delay_ms } => {
                        let escaped = escape_shell_text(value);
                        (
                            scale(*delay_ms),
                            format!("Text \"{value}\""),
                            Some(vec!["text".to_string(), escaped]),
                        )
                    }
                    MacroAction::Keyevent {
                        keycode,
                        label,
                        delay_ms,
                    } => {
                        let desc = label
                            .as_deref()
                            .map(|l| format!("Key {l} ({keycode})"))
                            .unwrap_or_else(|| format!("Keyevent {keycode}"));
                        (
                            scale(*delay_ms),
                            desc,
                            Some(vec!["keyevent".to_string(), keycode.to_string()]),
                        )
                    }
                };

                emit_playback(
                    &app,
                    MacroPlaybackEvent {
                        status: "step".to_string(),
                        current_loop,
                        total_loops,
                        current_step: step_num,
                        total_steps,
                        message: step_msg,
                    },
                );

                if delay_ms > 0 && interruptible_sleep(delay_ms, &mut stop_rx).await {
                    emit_playback(
                        &app,
                        MacroPlaybackEvent {
                            status: "stopped".to_string(),
                            current_loop,
                            total_loops,
                            current_step: step_num,
                            total_steps,
                            message: "Playback stopped by user.".to_string(),
                        },
                    );
                    return;
                }

                if let Some(args) = cmd_args {
                    if let Err(err) = run_adb_input(&adb_bin, &serial, &args).await {
                        emit_playback(
                            &app,
                            MacroPlaybackEvent {
                                status: "error".to_string(),
                                current_loop,
                                total_loops,
                                current_step: step_num,
                                total_steps,
                                message: err,
                            },
                        );
                        return;
                    }
                }
            }
        }

        emit_playback(
            &app,
            MacroPlaybackEvent {
                status: "completed".to_string(),
                current_loop: total_loops,
                total_loops,
                current_step: total_steps,
                total_steps,
                message: "Playback completed.".to_string(),
            },
        );
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_escape_shell_text() {
        assert_eq!(escape_shell_text("hello world"), "hello%sworld");
        assert_eq!(escape_shell_text("a&b;c|d"), r"a\&b\;c\|d");
        assert_eq!(escape_shell_text("price is $10!"), r"price%sis%s\$10\!");
        assert_eq!(escape_shell_text(r#"it's "ok""#), r#"it\'s%s\"ok\""#);
        assert_eq!(escape_shell_text("a\\b(c)"), r"a\\b\(c\)");
    }
}
