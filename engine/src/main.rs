#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
fn main() {
    if std::env::args().any(|a| a == "--draw") { std::process::exit(studio::draw::serve()) }
}
