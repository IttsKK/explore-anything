//! The macOS window buttons (close, minimise, zoom) sit inside the workspace's
//! own header. Like the header, they stay hidden until the pointer is over it,
//! then fade in, so at rest the window is just its content.
//!
//! We place them ourselves, centred in the header: AppKit puts them back at its
//! default spot on some changes, and their size and spacing differ between macOS
//! versions, so each time they're shown they're placed again and the page is told
//! where they end, to start its title a set distance after them.
//!
//! Their height comes from the page too: it says where its title's middle is, and
//! the buttons' middle goes exactly there, in window coordinates, whatever views
//! AppKit nests them in. So the two can't drift apart if the header changes.

use tauri::WebviewWindow;
use tokio::sync::oneshot;

/// The page's header height, in points (see workspace/src/chrome/Header.svelte).
const HEADER: f64 = 44.0;
/// The buttons' distance from the window's left edge, matching the header's padding.
const LEFT: f64 = 18.0;

/// Shows or hides the window buttons, centred in the header. Resolves to where they end (their right edge, in points).
pub fn set_controls(window: &WebviewWindow, shown: bool, animate: bool) -> oneshot::Receiver<f64> {
    set_controls_at(window, shown, animate, None)
}

/// As set_controls, with the buttons' middle at `centre` points from the window's top (the page's title's middle).
#[cfg(target_os = "macos")]
pub fn set_controls_at(window: &WebviewWindow, shown: bool, animate: bool, centre: Option<f64>) -> oneshot::Receiver<f64> {
    use objc2_app_kit::{NSAnimatablePropertyContainer, NSAnimationContext, NSView, NSWindow, NSWindowButton};
    use objc2_foundation::NSPoint;

    let (tx, rx) = oneshot::channel();
    let w = window.clone();
    let _ = window.run_on_main_thread(move || {
        let Ok(ptr) = w.ns_window() else { return };
        // SAFETY: Tauri hands out the live NSWindow of this window, and we're on the main thread.
        let ns_window = unsafe { &*(ptr as *const NSWindow) };
        let buttons: Vec<_> = [NSWindowButton::CloseButton, NSWindowButton::MiniaturizeButton, NSWindowButton::ZoomButton]
            .into_iter()
            .filter_map(|kind| ns_window.standardWindowButton(kind))
            .collect();
        let [close, minimise, _] = buttons.as_slice() else { return };

        // The native spacing and size, whatever this macOS uses.
        let size = close.frame().size;
        let gap = minimise.frame().origin.x - close.frame().origin.x;
        // Their container, and the view inside it that holds them, span the header, so the buttons
        // sit inside their views wherever in the header they go.
        let parent = unsafe { close.superview() };
        if let Some(container) = parent.as_ref().and_then(|v| unsafe { v.superview() }) {
            let mut frame = container.frame();
            frame.size.height = HEADER;
            frame.origin.y = ns_window.frame().size.height - HEADER;
            container.setFrame(frame);
            if let Some(parent) = &parent {
                parent.setFrame(container.bounds());
            }
        }
        // Placed in window coordinates (from the bottom left) and converted into the buttons' own
        // view, so their middle is exactly `centre` below the window's top.
        let middle = centre.filter(|c| c.is_finite() && *c > 0.0 && *c < HEADER).unwrap_or(HEADER / 2.0);
        let middle_y = ns_window.frame().size.height - middle;
        if let Some(parent) = &parent {
            let corner_y = if parent.isFlipped() { middle_y + size.height / 2.0 } else { middle_y - size.height / 2.0 };
            for (i, button) in buttons.iter().enumerate() {
                button.setFrameOrigin(parent.convertPoint_fromView(NSPoint::new(LEFT + i as f64 * gap, corner_y), None));
            }
        }

        NSAnimationContext::beginGrouping();
        NSAnimationContext::currentContext().setDuration(if animate { 0.2 } else { 0.0 });
        for button in &buttons {
            let view: &NSView = button;
            view.animator().setAlphaValue(if shown { 1.0 } else { 0.0 });
        }
        NSAnimationContext::endGrouping();
        let _ = tx.send(LEFT + (buttons.len() as f64 - 1.0) * gap + size.width);
    });
    rx
}

#[cfg(not(target_os = "macos"))]
pub fn set_controls_at(_window: &WebviewWindow, _shown: bool, _animate: bool, _centre: Option<f64>) -> oneshot::Receiver<f64> {
    oneshot::channel().1
}
