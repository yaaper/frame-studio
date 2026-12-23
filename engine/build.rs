fn main() {
    // The window may ask for one thing by name, and only the main window may.
    let own = tauri_build::AppManifest::new().commands(&["studio"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(own)).expect("the app could not be described");
}
