//! Checks data that comes from outside: the window, project files, and files Claude writes.
//! A shape says what is allowed. Reading a value through it gives a clean copy, or a list of what is wrong and where.
use crate::js;
use regex::Regex;
use serde_json::{Map, Value, json};

pub enum Extra { Drop, Refuse, Keep }
pub enum Shape {
    Any,
    Num(f64, f64),
    Int(f64, f64),
    Text(usize, usize),
    /// Text with its own words for when it is too short.
    Say(usize, usize, &'static str),
    Match(usize, Regex, String),
    Path,
    Colour,
    Bool,
    Is(Value),
    /// One of a few fixed numbers.
    Of(&'static [f64]),
    One(Vec<String>),
    Obj(Vec<(&'static str, Shape)>, Extra),
    List(Box<Shape>, usize, usize),
    Named(Box<Shape>),
    OrNull(Box<Shape>),
    Maybe(Box<Shape>),
    Else(Box<Shape>, Value),
    /// Chosen by the value of one field.
    By(&'static str, Vec<(&'static str, Shape)>),
    /// Text from Claude: a list of sentences is joined, and long text is shortened.
    Words(usize, usize),
    /// A number from Claude, pulled into range.
    Near(f64, f64),
    /// Kept when it is text, otherwise left out.
    Loose(usize),
}
use Shape::*;

pub const ANY_LEN: usize = usize::MAX;
pub fn one(l: &[&str]) -> Shape { One(l.iter().map(|s| s.to_string()).collect()) }
pub fn text(max: usize) -> Shape { Text(0, max) }
pub fn maybe(s: Shape) -> Shape { Maybe(Box::new(s)) }
pub fn or_null(s: Shape) -> Shape { OrNull(Box::new(s)) }
pub fn list(s: Shape, min: usize, max: usize) -> Shape { List(Box::new(s), min, max) }
pub fn named(s: Shape) -> Shape { Named(Box::new(s)) }
pub fn otherwise(s: Shape, v: Value) -> Shape { Else(Box::new(s), v) }
pub fn obj(f: Vec<(&'static str, Shape)>) -> Shape { Obj(f, Extra::Drop) }
pub fn like(max: usize, re: &str) -> Shape { Match(max, Regex::new(re).expect("a fixed pattern"), re.replace(r"\A", "^").replace(r"\z", "$")) }
/// Every field may be left out, and nothing is filled in.
pub fn part(f: Vec<(&'static str, Shape)>) -> Vec<(&'static str, Shape)> {
    f.into_iter().map(|(k, s)| (k, match s { Else(inner, _) => Maybe(inner), Maybe(i) => Maybe(i), other => maybe(other) })).collect()
}

#[derive(Debug, Clone, PartialEq)]
pub struct Issue { pub path: String, pub message: String }
impl std::fmt::Display for Issue {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", if self.path.is_empty() { "file" } else { &self.path }, self.message)
    }
}
fn kind(v: Option<&Value>) -> &'static str {
    match v {
        None => "undefined", Some(Value::Null) => "null", Some(Value::Bool(_)) => "boolean", Some(Value::Number(_)) => "number",
        Some(Value::String(_)) => "string", Some(Value::Array(_)) => "array", Some(Value::Object(_)) => "object",
    }
}
/// A path inside a project: no way up, no absolute paths, no odd characters.
pub fn rel_path(s: &str) -> bool {
    !s.starts_with('/') && s.split('/').all(|p| p != "." && p != "..") && s.chars().all(|c| c.is_ascii_alphanumeric() || "_-./ ()".contains(c))
}
pub fn colour(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
}
struct Read { issues: Vec<Issue> }
impl Read {
    fn no(&mut self, path: &str, message: impl Into<String>) -> Option<Value> {
        self.issues.push(Issue { path: path.to_string(), message: message.into() });
        None
    }
    fn wrong(&mut self, path: &str, want: &str, v: Option<&Value>) -> Option<Value> {
        self.no(path, format!("Invalid input: expected {want}, received {}", kind(v)))
    }
    fn number(&mut self, path: &str, v: Option<&Value>) -> Option<f64> {
        match v.and_then(Value::as_f64) {
            Some(n) if n.is_finite() => Some(n),
            _ => { self.wrong(path, "number", v); None }
        }
    }
    fn string<'a>(&mut self, path: &str, v: Option<&'a Value>, min: usize, max: usize) -> Option<&'a str> {
        let Some(s) = v.and_then(Value::as_str) else { self.wrong(path, "string", v); return None };
        let n = js::len(s);
        if n < min { self.no(path, format!("Too small: expected string to have >={min} characters")); return None }
        if n > max { self.no(path, format!("Too big: expected string to have <={max} characters")); return None }
        Some(s)
    }
    fn within(&mut self, path: &str, n: f64, min: f64, max: f64) -> bool {
        if n < min { self.no(path, format!("Too small: expected number to be >={}", js::num(min))); return false }
        if n > max { self.no(path, format!("Too big: expected number to be <={}", js::num(max))); return false }
        true
    }
    fn fields(&mut self, path: &str, m: &Map<String, Value>, f: &[(&'static str, Shape)], extra: &Extra) -> Option<Value> {
        let before = self.issues.len();
        let mut out = Map::new();
        for (k, s) in f {
            let at = if path.is_empty() { k.to_string() } else { format!("{path}.{k}") };
            if let Some(v) = self.read(s, m.get(*k), &at) { out.insert(k.to_string(), v); }
        }
        let odd: Vec<&String> = m.keys().filter(|k| !f.iter().any(|(n, _)| n == k)).collect();
        match extra {
            Extra::Refuse if !odd.is_empty() => {
                let names = odd.iter().map(|k| format!("\"{k}\"")).collect::<Vec<_>>().join(", ");
                self.no(path, format!("Unrecognized key{}: {names}", if odd.len() > 1 { "s" } else { "" }));
            }
            Extra::Keep => for k in odd { out.insert(k.clone(), m[k].clone()); },
            _ => {}
        }
        (self.issues.len() == before).then_some(Value::Object(out))
    }
    fn read(&mut self, s: &Shape, v: Option<&Value>, path: &str) -> Option<Value> {
        match s {
            Any => v.cloned(),
            Num(min, max) => { let n = self.number(path, v)?; self.within(path, n, *min, *max).then(|| json!(n)) }
            Int(min, max) => {
                let n = self.number(path, v)?;
                if n.fract() != 0.0 { return self.no(path, "Invalid input: expected int, received number") }
                self.within(path, n, *min, *max).then(|| json!(n as i64))
            }
            Text(min, max) => self.string(path, v, *min, *max).map(|s| json!(s)),
            Say(min, max, why) => {
                let t = self.string(path, v, 0, *max)?;
                if js::len(t) < *min { return self.no(path, *why) }
                Some(json!(t))
            }
            Match(max, re, told) => {
                let t = self.string(path, v, 0, *max)?;
                if re.is_match(t) { Some(json!(t)) } else { self.no(path, format!("Invalid string: must match pattern /{told}/")) }
            }
            Path => { let t = self.string(path, v, 1, 240)?; if rel_path(t) { Some(json!(t)) } else { self.no(path, "Not a path inside the project") } }
            Colour => { let t = self.string(path, v, 0, ANY_LEN)?; if colour(t) { Some(json!(t)) } else { self.no(path, "Use a six-digit hex colour") } }
            Bool => match v { Some(Value::Bool(b)) => Some(json!(b)), _ => self.wrong(path, "boolean", v) },
            Is(want) => if v.is_some_and(|v| js::same(v, want)) { v.cloned() } else { self.no(path, format!("Invalid input: expected {}", js::json(want))) },
            Of(l) => match v.and_then(Value::as_f64) { Some(n) if l.contains(&n) => Some(json!(n)), _ => self.no(path, "Invalid input") },
            One(l) => match v.and_then(Value::as_str) {
                Some(t) if l.iter().any(|x| x == t) => Some(json!(t)),
                _ => self.no(path, format!("Invalid option: expected one of {}", l.iter().map(|x| format!("\"{x}\"")).collect::<Vec<_>>().join("|"))),
            },
            Obj(f, extra) => match v { Some(Value::Object(m)) => self.fields(path, m, f, extra), _ => self.wrong(path, "object", v) },
            List(item, min, max) => {
                let Some(Value::Array(a)) = v else { return self.wrong(path, "array", v) };
                let before = self.issues.len();
                let out: Vec<Value> = a.iter().enumerate().filter_map(|(i, x)| self.read(item, Some(x), &if path.is_empty() { i.to_string() } else { format!("{path}.{i}") })).collect();
                if a.len() < *min { self.no(path, format!("Too small: expected array to have >={min} items")); }
                if a.len() > *max { self.no(path, format!("Too big: expected array to have <={max} items")); }
                (self.issues.len() == before).then_some(Value::Array(out))
            }
            Named(item) => {
                let Some(Value::Object(m)) = v else { return self.wrong(path, "record", v) };
                let before = self.issues.len();
                let mut out = Map::new();
                for (k, x) in m { if let Some(x) = self.read(item, Some(x), &if path.is_empty() { k.clone() } else { format!("{path}.{k}") }) { out.insert(k.clone(), x); } }
                (self.issues.len() == before).then_some(Value::Object(out))
            }
            OrNull(s) => if matches!(v, Some(Value::Null)) { Some(Value::Null) } else { self.read(s, v, path) },
            Maybe(s) => { v?; self.read(s, v, path) }
            Else(s, d) => if v.is_none() { Some(d.clone()) } else { self.read(s, v, path) },
            By(key, l) => {
                let Some(Value::Object(m)) = v else { return self.wrong(path, "object", v) };
                let at = if path.is_empty() { key.to_string() } else { format!("{path}.{key}") };
                match m.get(*key).and_then(Value::as_str).and_then(|t| l.iter().find(|(n, _)| *n == t)) {
                    Some((_, s)) => self.read(s, v, path),
                    None => self.no(&at, format!("Invalid discriminator value. Expected {}", l.iter().map(|(n, _)| format!("'{n}'")).collect::<Vec<_>>().join(" | "))),
                }
            }
            Words(min, max) => {
                let whole = match v {
                    Some(Value::String(t)) => t.clone(),
                    Some(Value::Array(a)) if a.iter().all(Value::is_string) => a.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(". "),
                    _ => return self.no(path, "Invalid input"),
                };
                let t = js::head(&whole, *max);
                if js::len(&t) < *min { return self.no(path, format!("Too small: expected string to have >={min} characters")) }
                Some(json!(t))
            }
            Near(min, max) => self.number(path, v).map(|n| json!(n.max(*min).min(*max))),
            Loose(max) => v.and_then(Value::as_str).map(|t| json!(js::head(t, *max))),
        }
    }
}
impl Shape {
    /// A clean copy, or everything that is wrong with it.
    pub fn check(&self, v: Option<&Value>) -> Result<Value, Vec<Issue>> {
        let mut r = Read { issues: vec![] };
        let out = r.read(self, v, "");
        match out { Some(v) if r.issues.is_empty() => Ok(v), None if r.issues.is_empty() => Ok(Value::Null), _ => Err(std::mem::take(&mut r.issues)) }
    }
}
