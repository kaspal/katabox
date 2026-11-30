//! `katabox://` links (ADR 0044), the shell's part. kb-app decides what is a link
//! (`kb_app::links`); this keeps a link that arrives before the UI listens, hands links to
//! the UI's channel, and brings the window forward for a second launch.
//!
//! - First launch: `setup` passes the command line to [`deliver`].
//! - A running app: `tauri-plugin-single-instance` passes the second launch's command line.
//! - The UI opens one channel with `links_subscribe` (no event permission, like the judge's
//!   progress channels); a pending link is sent as soon as it subscribes.

use std::sync::{Mutex, MutexGuard};

use kb_app::links::{LinkTarget, link_arg, parse_link};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager};

#[derive(Default)]
pub struct Links {
    pending: Mutex<Option<LinkTarget>>,
    channel: Mutex<Option<Channel<LinkTarget>>>,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Links {
    /// Send to the UI, or keep the link until it subscribes.
    fn send(&self, target: LinkTarget) {
        let sent = lock(&self.channel)
            .as_ref()
            .is_some_and(|ch| ch.send(target.clone()).is_ok());
        if !sent {
            *lock(&self.pending) = Some(target);
        }
    }

    /// The UI's channel (a reload replaces it); a pending link goes out at once.
    pub fn subscribe(&self, channel: Channel<LinkTarget>) {
        if let Some(t) = lock(&self.pending).take() {
            let _ = channel.send(t);
        }
        *lock(&self.channel) = Some(channel);
    }
}

/// Route the link in `args`, if there is one; anything that is not exactly an accepted
/// shape is logged (its length only) and ignored.
pub fn deliver<I, S>(app: &AppHandle, args: I)
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let Some(raw) = link_arg(args) else { return };
    let Some(target) = parse_link(&raw) else {
        eprintln!(
            "KataBox: ignored a link that is not katabox://learn/<subject>/<topic> or katabox://problem/<id> ({} characters)",
            raw.len()
        );
        return;
    };
    if let Some(links) = app.try_state::<Links>() {
        links.send(target);
    }
}

/// A second launch: bring the main window forward. A window still hidden behind the splash
/// is left to the splash handover (ADR 0041).
pub fn focus_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main")
        && w.is_visible().unwrap_or(false)
    {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
