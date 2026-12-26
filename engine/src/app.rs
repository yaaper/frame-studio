//! The studio window, and what the system around it does.
use crate::bus;
use crate::calls::{self, Desk};
use crate::exporter;
use crate::fail::{Res, no};
use crate::files::log;
use crate::production;
use crate::serve;
use crate::settings::{settings, user_dir};
use crate::storage;
use crate::store;
use crate::tone;
use crate::words::NAME;
use crate::{checks, claude};
use serde_json::json;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::{Arc, Mutex, mpsc};
use tauri::http::{Request, Response};
use tauri::webview::{NewWindowResponse, WebviewWindowBuilder};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WindowEvent, Wry};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

const MAIN: &str = "main";
#[derive(Clone)]
struct Around(AppHandle);
/// How the window was opened. A change in Settings counts from the next start.
static OWN_FRAME: AtomicBool = AtomicBool::new(false);
/// Tests answer the system's dialogs through a file. Only builds for development look at it.
#[cfg(debug_assertions)]
fn planned() -> Option<Vec<PathBuf>> { serde_json::from_str(&std::fs::read_to_string(user_dir("picks.json")).ok()?).ok() }
#[cfg(not(debug_assertions))]
fn planned() -> Option<Vec<PathBuf>> { None }

impl Desk for Around {
    fn full_screen(&self, on: bool) { if let Some(w) = self.0.get_webview_window(MAIN) { if w.is_fullscreen().unwrap_or(false) != on { let _ = w.set_fullscreen(on); } } }
    fn window(&self, what: &str) {
        let Some(w) = self.0.get_webview_window(MAIN) else { return };
        let _ = match what { "drag" => w.start_dragging(), "minimize" => w.minimize(), "maximize" => if w.is_maximized().unwrap_or(false) { w.unmaximize() } else { w.maximize() }, _ => w.close() };
    }
    fn frame(&self) -> (bool, String) { (OWN_FRAME.load(SeqCst), BUTTONS.get().cloned().unwrap_or_else(|| ":minimize,maximize,close".into())) }
    fn colours(&self) { let app = self.0.clone(); let _ = self.0.run_on_main_thread(move || if let Some(w) = app.get_webview_window(MAIN) { tone::wear(&w) }); }
    fn version(&self) -> String { self.0.package_info().version.to_string() }
    fn locked(&self) -> bool { locked() }
    fn pick_files(&self, name: &str, ext: &[&str], many: bool) -> Vec<PathBuf> {
        if let Some(p) = planned() { return p }
        let mut d = self.0.dialog().file();
        if let Some(w) = self.0.get_webview_window(MAIN) { d = d.set_parent(&w) }
        if !ext.is_empty() { d = d.add_filter(name, ext) } else { d = d.set_title(format!("Choose the {name} program")) }
        let l = if many { d.blocking_pick_files().unwrap_or_default() } else { d.blocking_pick_file().into_iter().collect() };
        l.into_iter().filter_map(|f| f.into_path().ok()).collect()
    }
    fn pick_folder(&self, at: &Path, title: Option<&str>) -> Option<PathBuf> {
        if let Some(p) = planned() { return p.into_iter().next() }
        let mut d = self.0.dialog().file().set_directory(at).set_can_create_directories(true);
        if let Some(w) = self.0.get_webview_window(MAIN) { d = d.set_parent(&w) }
        if let Some(t) = title { d = d.set_title(t) }
        d.blocking_pick_folder().and_then(|f| f.into_path().ok())
    }
    fn open(&self, p: &Path) -> Res { if quiet() { return Ok(()) } tauri_plugin_opener::open_path(p, None::<&str>).map_err(|e| e.to_string().into()) }
    fn reveal(&self, p: &Path) { if !quiet() { let _ = tauri_plugin_opener::reveal_item_in_dir(p); } }
    fn browse(&self, url: &str) { if !quiet() { let _ = tauri_plugin_opener::open_url(url, None::<&str>); } }
}
/// Automatic checks must not take the screen or the keyboard away from the person using the computer.
fn quiet() -> bool { std::env::var_os("REEL_QUIET").is_some() }
/// Whether the system keeps the pages of this app locked in.
fn locked() -> bool { std::env::var_os("REEL_OPEN").is_none() }

fn page(r: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let range = r.headers().get("range").and_then(|v| v.to_str().ok()).map(String::from);
    let a = serve::answer(r.method().as_str(), &r.uri().to_string(), range.as_deref());
    let mut b = Response::builder().status(a.status);
    for (k, v) in &a.headers { b = b.header(*k, v) }
    b.body(a.body).unwrap_or_default()
}
/// Quick requests are done one after another, in the order they were made. Slow ones get a thread of their own.
fn desk_clerk(desk: Around) -> impl Fn(tauri::ipc::Invoke<Wry>) -> bool + Send + Sync + 'static {
    let (tx, rx) = mpsc::channel::<Box<dyn FnOnce() + Send>>();
    std::thread::spawn(move || for job in rx { job() });
    let line = Mutex::new(tx);
    move |invoke| {
        let tauri::ipc::Invoke { message, resolver, .. } = invoke;
        if message.command() != "studio" || message.webview_ref().label() != MAIN { return false }
        let (name, what) = match message.payload() {
            tauri::ipc::InvokeBody::Json(v) => (v["name"].as_str().unwrap_or("").to_string(), v.get("payload").filter(|p| !p.is_null()).cloned()),
            _ => (String::new(), None),
        };
        let desk = desk.clone();
        let slow = calls::is_slow(&name);
        let job = move || {
            let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| calls::call(&desk, &name, what))).unwrap_or_else(|_| no("Something went wrong inside the studio. Your film is saved."));
            match r { Ok(v) => resolver.resolve(v), Err(e) => { log(format!("{name}: {}", crate::js::head(&e.to_string(), 400))); resolver.reject(store::plainly(&e)) } }
        };
        if slow { std::thread::spawn(job); } else { let _ = line.lock().unwrap_or_else(|e| e.into_inner()).send(Box::new(job)); }
        true
    }
}
fn news(app: &AppHandle) {
    let to = app.clone();
    bus::listen(move |name, what| { let _ = to.emit_to(MAIN, "studio", json!({"name": name, "what": what})); });
    // When a film is done, the person may want its folder or the film itself.
    let desk = Around(app.clone());
    let shown = Mutex::new(String::new());
    bus::listen(move |name, what| {
        let Some(file) = (name == "export.state" && what["stage"] == "done").then(|| what["file"].as_str()).flatten() else { return };
        let mut last = shown.lock().unwrap_or_else(|e| e.into_inner());
        if *last == file { return }
        *last = file.into();
        match settings().export.after.as_str() { "folder" => desk.reveal(Path::new(file)), "play" => { let _ = desk.open(Path::new(file)); } _ => {} }
    });
}
/// Which buttons this computer puts on a title bar, and on which side: “:minimize,maximize,close”.
static BUTTONS: std::sync::OnceLock<String> = std::sync::OnceLock::new();
/// A title bar of our own still gets the shadow and the edges of the system. On Wayland the window already has an empty title bar
/// at this point, so decorating it again draws everything around the window and nothing on top of it.
#[cfg(target_os = "linux")]
fn dress(w: &tauri::WebviewWindow) {
    use gtk::prelude::*;
    if let Some(l) = gtk::Settings::default().and_then(|s| s.gtk_decoration_layout()) { let _ = BUTTONS.set(l.to_string()); }
    let Ok(g) = w.gtk_window() else { return };
    if OWN_FRAME.load(SeqCst) && g.display().type_().name().contains("Wayland") && g.titlebar().is_some() { g.set_decorated(true) }
}
#[cfg(not(target_os = "linux"))]
fn dress(_: &tauri::WebviewWindow) {}
/// The page engine of Linux needs a few things set that the others do by themselves.
#[cfg(target_os = "linux")]
fn prepare(w: &tauri::WebviewWindow) -> tauri::Result<()> {
    w.with_webview(|v| {
        use webkit2gtk::{PermissionRequestExt, SecurityManagerExt, SettingsExt, WebContextExt, WebViewExt};
        let view = v.inner();
        if let Some(c) = view.context() {
            if let Some(s) = c.security_manager() { s.register_uri_scheme_as_cors_enabled("reel") }
            c.set_spell_checking_enabled(true);
        }
        if let Some(s) = WebViewExt::settings(&view) { s.set_media_playback_requires_user_gesture(false); s.set_enable_smooth_scrolling(true); }
        view.connect_permission_request(|_, r| { r.deny(); true });
        view.connect_web_process_terminated(|v, _| { log("The window's page stopped and was loaded again"); v.reload() });
    })
}
#[cfg(not(target_os = "linux"))]
fn prepare(_: &tauri::WebviewWindow) -> tauri::Result<()> { Ok(()) }

fn build(app: &AppHandle) -> tauri::Result<()> {
    let s = settings();
    OWN_FRAME.store(s.frame == "own", SeqCst);
    let w = WebviewWindowBuilder::new(app, MAIN, WebviewUrl::App("index.html".into()))
        .title(NAME).inner_size(1440.0, 900.0).min_inner_size(1080.0, 680.0).background_color(tone::first_ground(&s)).theme(tone::chosen(&s)).initialization_script(tone::first_look(&s)).decorations(s.frame != "own").focused(!quiet())
        // Only the studio's own page and film pages. Everything else stays where it is.
        .on_navigation(|u| matches!(u.scheme(), "tauri" | "reel" | "about") || (u.scheme() == "http" && u.host_str().is_some_and(|h| h == "tauri.localhost" || h.starts_with("reel."))))
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .disable_drag_drop_handler().data_directory(user_dir("window")).build()?;
    prepare(&w)?;
    dress(&w);
    tone::listen(&w);
    let (sure, full, large, app) = (Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)), app.clone());
    let me = w.clone();
    w.on_window_event(move |e| match e {
        WindowEvent::Resized(_) => {
            let on = me.is_fullscreen().unwrap_or(false);
            if full.swap(on, SeqCst) && !on { bus::send("window.full", json!({"on": false})) }
            let max = me.is_maximized().unwrap_or(false);
            if large.swap(max, SeqCst) != max { bus::send("window.large", json!({"on": max})) }
        }
        WindowEvent::ThemeChanged(t) => tone::follow(&me, Some(*t)),
        WindowEvent::CloseRequested { api, .. } => {
            let (moving, exporting) = (storage::is_moving(), exporter::is_exporting());
            if sure.load(SeqCst) || !(store::is_busy() || exporting || moving) { return }
            api.prevent_close();
            let what = if moving { "Your films are still being moved." } else if exporting { "An export is still running." } else { "Claude is still drawing." };
            let detail = if moving { "They stay in the old folder if you quit now." } else { "Finished scenes are saved. You can continue later." };
            let (sure, me) = (sure.clone(), me.clone());
            app.dialog().message(format!("{what} {detail}")).title("Quit anyway?").kind(MessageDialogKind::Warning).buttons(MessageDialogButtons::OkCancelCustom("Quit".into(), "Keep working".into())).parent(&me.clone())
                .show(move |yes| if yes { sure.store(true, SeqCst); let _ = me.close(); });
        }
        _ => {}
    });
    Ok(())
}
fn end() { storage::stop_moving(); production::stop_all(); exporter::cancel(); checks::close() }

/// Scenes are code that Claude wrote, so the studio does not start when the system will not lock pages in.
#[cfg(target_os = "linux")]
fn lock() -> Result<(), String> {
    if !locked() { return Ok(()) }
    let try_it = |more: &[&str]| { let mut c = crate::run::command("bwrap"); c.args(["--ro-bind", "/", "/", "--unshare-user", "--unshare-pid"]).args(more).arg("true"); crate::run::finish(c, "", 10).code == 0 };
    // While drives come and go, the first try can fail for no lasting reason.
    if !(0..3).any(|k| { if k > 0 { std::thread::sleep(std::time::Duration::from_millis(200)) } try_it(&[]) }) { return Err("This computer does not let the studio lock scenes in, so it did not start.\n\nThe installed package sets this up by itself. If it is installed, install it once more, and make sure the package bubblewrap is there.\n\nWhen you run it from its source folder, see “Run from this folder” in docs/INSTALL.md.".into()) }
    // SAFETY: nothing else runs yet. The page engine reads this when it starts its own processes.
    unsafe { std::env::set_var("WEBKIT_FORCE_SANDBOX", "1") }
    Ok(())
}
#[cfg(not(target_os = "linux"))]
fn lock() -> Result<(), String> { Ok(()) }

/// Someone who starts the studio from the menu never sees a terminal, so the reason gets a window.
pub fn sorry(why: &str) {
    #[cfg(target_os = "linux")]
    if !quiet() && gtk::init().is_ok() {
        use gtk::prelude::*;
        let d = gtk::MessageDialog::new(None::<&gtk::Window>, gtk::DialogFlags::MODAL, gtk::MessageType::Error, gtk::ButtonsType::Close, why);
        d.set_title(NAME);
        d.run();
    }
    let _ = why;
}
pub fn run() -> Result<(), String> {
    lock()?;
    if std::env::var_os("REEL_MUTE").is_some() { crate::canvas::silence() }
    let mut b = tauri::Builder::default();
    if std::env::var_os("REEL_USER_DATA").is_none() {
        b = b.plugin(tauri_plugin_single_instance::init(|app, _, _| if let Some(w) = app.get_webview_window(MAIN) { let _ = w.unminimize(); let _ = w.set_focus(); }));
    }
    let clerk: Arc<Mutex<Option<Box<dyn Fn(tauri::ipc::Invoke<Wry>) -> bool + Send + Sync>>>> = Arc::default();
    let at_work = clerk.clone();
    b.plugin(tauri_plugin_dialog::init())
        .register_asynchronous_uri_scheme_protocol("reel", |_, r, to| { std::thread::spawn(move || to.respond(page(r))); })
        .invoke_handler(move |i| at_work.lock().unwrap_or_else(|e| e.into_inner()).as_ref().is_some_and(|f| f(i)))
        .setup(move |app| {
            let h = app.handle();
            *clerk.lock().unwrap_or_else(|e| e.into_inner()) = Some(Box::new(desk_clerk(Around(h.clone()))));
            news(h);
            settings();
            build(h)?;
            std::thread::spawn(|| bus::send("claude.status", claude::check()));
            Ok(())
        })
        .build(tauri::generate_context!()).map_err(|e| e.to_string())?
        .run(|_, e| if let tauri::RunEvent::Exit = e { end() });
    Ok(())
}
