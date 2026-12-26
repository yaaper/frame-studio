//! Light and dark around the page: the ground under it, and what the system draws for it, such as lists and dialogs.
//! The page itself hears from the page engine whether the computer is dark. This asks the same places in the same way.
use crate::settings::{Settings, ground, opens_in, settings};
use tauri::window::Color;
use tauri::{Theme, WebviewWindow};

/// The choice in Settings, or nothing when the app goes with the computer.
pub fn chosen(s: &Settings) -> Option<Theme> { match s.theme.as_str() { "light" => Some(Theme::Light), "dark" => Some(Theme::Dark), _ => None } }
fn under(s: &Settings, w: Option<&WebviewWindow>) -> Color {
    let (r, g, b) = ground(opens_in(s), chosen(s).map_or_else(|| system::night(w), |t| t == Theme::Dark));
    Color(r, g, b, 255)
}
/// The colour the window is made with, before there is a page.
pub fn first_ground(s: &Settings) -> Color {
    system::name(chosen(s));
    under(s, None)
}
/// The page wears its colours from the first moment, before its own script has asked for the settings. A page that is loaded once more keeps the tone it had.
pub fn first_look(s: &Settings) -> String {
    let mode = match opens_in(s) { "last" => "localStorage.getItem('mode') ?? 'point'".to_string(), m => format!("'{m}'") };
    let tone = match s.theme.as_str() { "system" => "matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'".to_string(), t => format!("'{t}'") };
    format!("(() => {{ const wear = () => {{ const d = document.documentElement?.dataset; if (d) {{ d.mode = {mode}; d.tone = sessionStorage.getItem('tone') ?? ({tone}) }} return !!d }}; if (!wear()) new MutationObserver((_, o) => {{ if (wear()) o.disconnect() }}).observe(document, {{ childList: true }}) }})()")
}
/// Something else was chosen in Settings.
pub fn wear(w: &WebviewWindow) {
    let s = settings();
    system::name(chosen(&s));
    system::wish(w, chosen(&s));
    let _ = w.set_background_color(Some(under(&s, Some(w))));
}
/// The computer changed. An app that goes with it needs new ground, and one that does not says again what it wants.
pub fn follow(w: &WebviewWindow, now: Option<Theme>) {
    let s = settings();
    match chosen(&s) {
        None => { let _ = w.set_background_color(Some(under(&s, Some(w)))); }
        Some(c) if now.is_some_and(|t| t != c) => wear(w),
        Some(c) => system::keep(c),
    }
}
/// Hears about changes that the window library does not tell.
pub fn listen(w: &WebviewWindow) { system::listen(w) }

#[cfg(target_os = "linux")]
mod system {
    use gtk::{gio, prelude::*};
    use tauri::{Theme, WebviewWindow};

    /// What the desktop says when it is asked whether it is dark. Not every desktop has someone who answers.
    fn said() -> Option<bool> {
        let ask = ("org.freedesktop.appearance", "color-scheme").to_variant();
        let bus = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE).ok()?;
        let v = bus.call_sync(Some("org.freedesktop.portal.Desktop"), "/org/freedesktop/portal/desktop", "org.freedesktop.portal.Settings", "Read", Some(&ask), None, gio::DBusCallFlags::NONE, 1000, gio::Cancellable::NONE).ok()?;
        Some(v.child_value(0).as_variant()?.as_variant()?.get::<u32>()? == 1)
    }
    /// A theme can be dark by name. Its light sister has the same name without that word.
    fn sister(t: &gtk::Settings) -> Option<String> { let n = t.gtk_theme_name()?; n.strip_suffix("-dark").or_else(|| n.strip_suffix("-Dark")).map(String::from) }
    pub fn night(_: Option<&WebviewWindow>) -> bool {
        let Some(t) = gtk::Settings::default() else { return said() == Some(true) };
        // Someone who sets this variable wants every program to look like that, and it counts more than the name.
        let named = match std::env::var("GTK_THEME") { Ok(n) => n.ends_with(":dark"), Err(_) => sister(&t).is_some() };
        named || said().unwrap_or_else(|| t.is_gtk_application_prefer_dark_theme())
    }
    /// A theme that is dark by name stays dark whatever is asked of it, so a light app takes its sister. Where there is none, the system uses its plain light one.
    pub fn keep(c: Theme) { if let (Theme::Light, Some(t)) = (c, gtk::Settings::default()) { if let Some(n) = sister(&t) { t.set_gtk_theme_name(Some(&n)) } } }
    pub fn name(c: Option<Theme>) {
        if let Some(t) = gtk::Settings::default() { t.reset_property("gtk-theme-name") }
        if let Some(c) = c { keep(c) }
    }
    pub fn wish(w: &WebviewWindow, c: Option<Theme>) {
        // Where nobody answers, the window library takes "like the computer" for light. The computer's own files say it then.
        if c.is_some() || said().is_some() { let _ = w.set_theme(c); } else if let Some(t) = gtk::Settings::default() { t.reset_property("gtk-application-prefer-dark-theme") }
    }
    /// Desktops say light or dark first, and change the name of the theme a moment later.
    pub fn listen(w: &WebviewWindow) {
        let w = w.clone();
        if let Some(t) = gtk::Settings::default() { t.connect_gtk_theme_name_notify(move |_| super::follow(&w, None)); }
    }
}
#[cfg(not(target_os = "linux"))]
mod system {
    use tauri::{Theme, WebviewWindow};
    pub fn night(w: Option<&WebviewWindow>) -> bool { w.and_then(|w| w.theme().ok()) == Some(Theme::Dark) }
    pub fn keep(_: Theme) {}
    pub fn name(_: Option<Theme>) {}
    pub fn wish(w: &WebviewWindow, c: Option<Theme>) { let _ = w.set_theme(c); }
    /// Here the system can only be asked when there is a window.
    pub fn listen(w: &WebviewWindow) { super::follow(w, None) }
}
