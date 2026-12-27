//! Turns what Claude Code prints while it works into the few events the studio cares about.
use regex::Regex;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::LazyLock;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Event {
    Session { id: String },
    Tool { phase: &'static str, id: String, name: String, path: Option<String>, ok: bool },
    Text { text: String },
    Thinking,
    Result { ok: bool, text: String, reason: String, denied: Vec<String> },
    Limit { text: String },
}
struct Block { id: String, name: String, json: String, sent: bool }
#[derive(Default)]
pub struct Reader { blocks: HashMap<u64, Block>, known: HashMap<String, (String, Option<String>)> }

fn text(v: &Value) -> String { v.as_str().unwrap_or("").to_string() }
fn path_of(input: &Value) -> Option<String> { ["file_path", "skill", "path", "query"].iter().find_map(|k| input[*k].as_str().map(String::from)) }
impl Reader {
    fn start(&mut self, id: String, name: String, path: Option<String>) -> Vec<Event> {
        if self.known.contains_key(&id) { return vec![] }
        self.known.insert(id.clone(), (name.clone(), path.clone()));
        vec![Event::Tool { phase: "start", id, name, path, ok: true }]
    }
    fn stream(&mut self, e: &Value) -> Vec<Event> {
        static PATH: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#""file_path"\s*:\s*("(?:[^"\\]|\\.)*")"#).unwrap());
        match e["type"].as_str() {
            Some("message_start") => self.blocks.clear(),
            Some("content_block_start") => {
                let b = &e["content_block"];
                if b["type"] == "tool_use" { self.blocks.insert(e["index"].as_u64().unwrap_or(0), Block { id: text(&b["id"]), name: text(&b["name"]), json: String::new(), sent: false }); }
                if b["type"] == "thinking" { return vec![Event::Thinking] }
            }
            Some("content_block_delta") if e["delta"]["type"] == "input_json_delta" => {
                let Some(b) = self.blocks.get_mut(&e["index"].as_u64().unwrap_or(0)).filter(|b| !b.sent) else { return vec![] };
                b.json += e["delta"]["partial_json"].as_str().unwrap_or("");
                // The path arrives long before the file body, so the scene can show as being drawn at once.
                if let Some(p) = PATH.captures(&b.json).and_then(|c| serde_json::from_str::<String>(&c[1]).ok()) {
                    b.sent = true;
                    let (id, name) = (b.id.clone(), b.name.clone());
                    return self.start(id, name, Some(p));
                }
            }
            _ => {}
        }
        vec![]
    }
    pub fn line(&mut self, line: &str) -> Vec<Event> {
        let Ok(m) = serde_json::from_str::<Value>(line) else { return vec![] };
        let content = m["message"]["content"].as_array().cloned().unwrap_or_default();
        match m["type"].as_str() {
            Some("system") if m["subtype"] == "init" => vec![Event::Session { id: text(&m["session_id"]) }],
            Some("stream_event") => self.stream(&m["event"]),
            Some("assistant") => content.iter().flat_map(|c| match c["type"].as_str() {
                Some("tool_use") => self.start(text(&c["id"]), text(&c["name"]), path_of(&c["input"])),
                Some("text") if !text(&c["text"]).trim().is_empty() => vec![Event::Text { text: text(&c["text"]) }],
                _ => vec![],
            }).collect(),
            Some("user") => content.iter().filter(|c| c["type"] == "tool_result").map(|c| {
                let id = text(&c["tool_use_id"]);
                let (name, path) = self.known.get(&id).cloned().unwrap_or_default();
                Event::Tool { phase: "end", id, name, path, ok: !c["is_error"].as_bool().unwrap_or(false) }
            }).collect(),
            Some("rate_limit_event") if m["rate_limit_info"]["status"] == "rejected" => vec![Event::Limit { text: "Your Claude plan has reached its usage limit for now.".into() }],
            Some("result") => {
                let said = m["result"].as_str().map(String::from).or_else(|| m["errors"].as_array().map(|a| a.iter().map(text).collect::<Vec<_>>().join("\n"))).unwrap_or_default();
                let denied = m["permission_denials"].as_array().cloned().unwrap_or_default().iter().map(|d| format!("{} {}", text(&d["tool_name"]), path_of(&d["tool_input"]).unwrap_or_default()).trim().to_string()).collect();
                vec![Event::Result { ok: m["subtype"] == "success" && !m["is_error"].as_bool().unwrap_or(false), text: said, reason: text(&m["subtype"]), denied }]
            }
            _ => vec![],
        }
    }
}
