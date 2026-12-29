//! Takes a picture of a web view's page, straight from WebKit.

use objc2::{AnyThread, MainThreadMarker};
use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSImage, NSImageCompressionFactor};
use objc2_foundation::{NSDictionary, NSError, NSNumber};
use objc2_web_kit::{WKSnapshotConfiguration, WKWebView};
use std::cell::Cell;

/// Hands `done` the page as a JPEG at most `width` pixels wide, or nothing if WebKit couldn't. Main thread only.
pub fn take(view: &WKWebView, width: f64, done: impl FnOnce(Option<Vec<u8>>) + 'static) {
    let Some(main) = MainThreadMarker::new() else { return done(None) };
    let config = unsafe { WKSnapshotConfiguration::new(main) };
    // Snapshots are measured in points; a sharp screen gives more pixels for each.
    let density = view.window().map_or(1.0, |w| w.backingScaleFactor());
    let points = (width.clamp(200.0, 4000.0) / density).min(view.frame().size.width);
    unsafe {
        config.setSnapshotWidth(Some(&NSNumber::new_f64(points)));
        config.setAfterScreenUpdates(false);
    }
    let done = Cell::new(Some(done));
    let block = block2::RcBlock::new(move |image: *mut NSImage, _error: *mut NSError| {
        // SAFETY: WebKit passes a valid image, or null with an error.
        let bytes = unsafe { image.as_ref() }.and_then(jpeg);
        if let Some(done) = done.take() {
            done(bytes);
        }
    });
    unsafe { view.takeSnapshotWithConfiguration_completionHandler(Some(&config), &block) };
}

fn jpeg(image: &NSImage) -> Option<Vec<u8>> {
    // SAFETY: a null rect and no hints ask for the image as it is; the one property is a number, as it must be.
    unsafe {
        let pixels = image.CGImageForProposedRect_context_hints(std::ptr::null_mut(), None, None)?;
        let rep = NSBitmapImageRep::initWithCGImage(NSBitmapImageRep::alloc(), &pixels);
        let quality = NSNumber::new_f64(0.94);
        let properties = NSDictionary::from_slices(&[NSImageCompressionFactor], &[quality.as_ref()]);
        rep.representationUsingType_properties(NSBitmapImageFileType::JPEG, &properties).map(|d| d.to_vec())
    }
}
