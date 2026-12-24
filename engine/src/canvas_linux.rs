use super::{LISTEN, STRIP};
use crate::fail::{Res, no};
use crate::picture::Picture;
use crate::serve;
use gtk::prelude::*;
use serde_json::Value;
use std::cell::RefCell;
use std::rc::Rc;
use std::time::{Duration, Instant};
use webkit2gtk::*;
use webkit2gtk::SettingsExt as _;

pub struct Page { window: gtk::Window, view: WebView, w: usize, h: usize }
type Slot<T> = Rc<RefCell<Option<T>>>;
/// A frame that is on its way.
pub(super) type Pending = Slot<Res<Picture>>;
/// Lets the page work until an answer is there.
fn until<T>(slot: &Slot<T>, limit: Duration, what: &str) -> Res<T> {
    let end = Instant::now() + limit;
    let wake = gtk::glib::timeout_add_local(Duration::from_millis(200), || gtk::glib::ControlFlow::Continue);
    let got = loop {
        if let Some(v) = slot.borrow_mut().take() { break Ok(v) }
        if Instant::now() > end { break no(format!("{what} took too long")) }
        gtk::main_iteration_do(true);
    };
    wake.remove();
    got
}
/// Has to be called once, before the first page.
/// Takes every sound output away from this process, before it starts anything. Films still play in time, but nothing reaches
/// the sound system. Muting the page would: the system keeps that as "films are muted" and applies it to every other program.
pub fn silence() {
    // SAFETY: this runs before any other thread is started.
    unsafe { std::env::set_var("GST_PLUGIN_FEATURE_RANK", ["pulsesink", "alsasink", "pipewiresink", "jackaudiosink", "openalsink", "osssink", "oss4sink"].map(|s| format!("{s}:NONE")).join(",")) }
}
pub fn begin() -> Res {
    silence();
    // One pixel of the film is one pixel in the picture, however the screen is set up.
    // SAFETY: this runs before any other thread is started.
    unsafe { std::env::set_var("GDK_SCALE", "1"); std::env::set_var("GDK_DPI_SCALE", "1"); }
    gtk::init().map_err(|e| e.to_string())?;
    Ok(())
}
fn context(locked: bool) -> Res<WebContext> {
    let c = WebContext::new_ephemeral();
    c.set_sandbox_enabled(locked);
    let Some(security) = c.security_manager() else { return no("The page engine did not start") };
    security.register_uri_scheme_as_secure("reel");
    security.register_uri_scheme_as_cors_enabled("reel");
    c.register_uri_scheme("reel", |r| {
        let range = r.http_headers().and_then(|h| h.one("Range")).map(|s| s.to_string());
        let method = r.http_method().map_or("GET".into(), |m| m.to_string());
        let a = serve::answer(&method, r.uri().as_deref().unwrap_or(""), range.as_deref());
        let len = a.body.len() as i64;
        let out = URISchemeResponse::new(&gtk::gio::MemoryInputStream::from_bytes(&gtk::glib::Bytes::from_owned(a.body)), len);
        out.set_status(u32::from(a.status), None);
        let h = soup::MessageHeaders::new(soup::MessageHeadersType::Response);
        for (k, v) in &a.headers { if *k == "content-type" { out.set_content_type(v) } h.append(k, v) }
        out.set_http_headers(h);
        r.finish_with_response(&out);
    });
    Ok(c)
}
impl Page {
    pub fn new(w: usize, h: usize) -> Res<Page> {
        let manager = UserContentManager::new();
        manager.add_script(&UserScript::new(LISTEN, UserContentInjectedFrames::TopFrame, UserScriptInjectionTime::Start, &[], &[]));
        let settings = Settings::new();
        // Busy sets are several times faster with the graphics card. Without one, the page engine draws by itself.
        settings.set_hardware_acceleration_policy(HardwareAccelerationPolicy::Always);
        settings.set_enable_page_cache(false);
        let view = WebView::builder().web_context(&context(std::env::var_os("REEL_OPEN").is_none())?).user_content_manager(&manager).settings(&settings).build();
        view.connect_decide_policy(|_, d, kind| {
            let film = d.dynamic_cast_ref::<NavigationPolicyDecision>().and_then(|n| n.navigation_action()).and_then(|a| a.request()).and_then(|r| r.uri()).is_some_and(|u| u.starts_with("reel://p-"));
            if kind == PolicyDecisionType::Response || (kind == PolicyDecisionType::NavigationAction && film) { return false }
            d.ignore();
            true
        });
        view.connect_permission_request(|_, r| { r.deny(); true });
        // The window gets everything a real one has, except that it is never put on the screen.
        let window = gtk::Window::new(gtk::WindowType::Toplevel);
        let (tw, th) = (w as i32, (h + STRIP) as i32);
        window.set_decorated(false);
        window.set_default_size(tw, th);
        view.set_size_request(tw, th);
        window.add(&view);
        view.show();
        window.realize();
        window.size_allocate(&gtk::Allocation::new(0, 0, tw, th));
        view.realize();
        Ok(Page { window, view, w, h })
    }
    pub(super) fn load(&mut self, url: &str) -> Res {
        let done: Slot<Res> = Rc::default();
        let (a, b, c) = (done.clone(), done.clone(), done.clone());
        let ok = self.view.connect_load_changed(move |_, e| if e == LoadEvent::Finished { a.borrow_mut().get_or_insert(Ok(())); });
        let bad = self.view.connect_load_failed(move |_, _, _, e| { *b.borrow_mut() = Some(no(e.to_string())); true });
        let gone = self.view.connect_web_process_terminated(move |_, _| { *c.borrow_mut() = Some(no("The page engine stopped")) });
        self.view.load_uri(url);
        let r = until(&done, Duration::from_secs(30), "Opening the film page");
        for h in [ok, bad, gone] { self.view.disconnect(h) }
        r?
    }
    /// Runs a piece of our own script in the page. It returns text in JSON.
    pub fn ask(&mut self, script: &str) -> Res<Value> {
        let got: Slot<Res<Value>> = Rc::default();
        let g = got.clone();
        self.view.call_async_javascript_function(script, None, None, None, None::<&gtk::gio::Cancellable>, move |r| {
            *g.borrow_mut() = Some(match r { Ok(v) => serde_json::from_str(&v.to_string()).map_err(Into::into), Err(e) => no(e.to_string()) })
        });
        until(&got, Duration::from_secs(20), "The film page")?
    }
    /// Asks for a frame without waiting for it. Frames come back in the order they were asked for.
    pub(super) fn request(&mut self, n: u32) -> Pending {
        // Both requests go to the page in this order, so the picture is taken after the frame was drawn.
        self.view.evaluate_javascript(&format!("RM.film.frame({n})"), None, None, None::<&gtk::gio::Cancellable>, |_| {});
        let got: Pending = Rc::default();
        let (g, w, h) = (got.clone(), self.w, self.h + STRIP);
        self.view.snapshot(SnapshotRegion::Visible, SnapshotOptions::NONE, None::<&gtk::gio::Cancellable>, move |r| {
            *g.borrow_mut() = Some(r.map_err(|e| e.to_string().into()).and_then(|s| pixels(s, w, h)))
        });
        got
    }
    pub(super) fn wait(&mut self, p: &Pending) -> Res<Picture> { until(p, Duration::from_secs(15), "Drawing a frame")? }
}
fn pixels(s: gtk::cairo::Surface, w: usize, h: usize) -> Res<Picture> {
    let e = |e: gtk::cairo::Error| e.to_string();
    let same = gtk::cairo::ImageSurface::try_from(s.clone()).ok().filter(|i| i.width() == w as i32 && i.height() == h as i32);
    let img = match same {
        Some(i) => i,
        None => {
            let i = gtk::cairo::ImageSurface::create(gtk::cairo::Format::ARgb32, w as i32, h as i32).map_err(e)?;
            let c = gtk::cairo::Context::new(&i).map_err(e)?;
            c.set_source_surface(&s, 0.0, 0.0).map_err(e)?;
            c.paint().map_err(e)?;
            i
        }
    };
    let stride = img.stride() as usize;
    let mut px = Vec::with_capacity(w * h * 4);
    img.with_data(|d| for y in 0..h { px.extend_from_slice(&d[y * stride..y * stride + w * 4]) }).map_err(|e| e.to_string())?;
    Ok(Picture { w, h, px })
}
impl Drop for Page { fn drop(&mut self) { self.window.close(); unsafe { self.window.destroy() } } }
