//! News for the window. The engine does not know who listens.
use serde::Serialize;
use serde_json::Value;
use std::sync::RwLock;

type Listener = Box<dyn Fn(&str, Value) + Send + Sync>;
static TO: RwLock<Vec<Listener>> = RwLock::new(Vec::new());
pub fn listen(f: impl Fn(&str, Value) + Send + Sync + 'static) { TO.write().unwrap_or_else(|e| e.into_inner()).push(Box::new(f)) }
pub fn send(name: &str, what: impl Serialize) {
    let v = serde_json::to_value(what).unwrap_or(Value::Null);
    for f in TO.read().unwrap_or_else(|e| e.into_inner()).iter() { f(name, v.clone()) }
}
pub fn toast(text: impl Into<String>, bad: bool) { send("toast", serde_json::json!({"text": text.into(), "tone": if bad { "error" } else { "info" }})) }
