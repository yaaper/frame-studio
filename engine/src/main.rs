#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
fn main() {
    if std::env::args().any(|a| a == "--draw") { std::process::exit(studio::draw::serve()) }
    if let Err(e) = studio::app::run() { eprintln!("{e}"); studio::app::sorry(&e); std::process::exit(1) }
}
