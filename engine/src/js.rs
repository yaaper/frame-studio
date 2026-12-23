//! Numbers and text the way the window's own language writes them, so files stay the same whoever wrote them.
use serde::Serialize;
use serde_json::Value;
use serde_json::ser::{Formatter, PrettyFormatter, Serializer};
use std::io;

/// Rounds halves up, also below zero.
pub fn round(x: f64) -> f64 {
    let low = x.floor();
    if x - low >= 0.5 { low + 1.0 } else { low }
}
/// A number with a fixed count of decimals. Halves go away from zero.
pub fn fixed(v: f64, places: usize) -> String {
    let exact = format!("{:.*}", places + 60, v.abs());
    let cut = exact.len() - 60;
    let up = exact.as_bytes()[cut] >= b'5';
    let mut digits: Vec<u8> = exact.as_bytes()[..cut].to_vec();
    if digits.last() == Some(&b'.') {
        digits.pop();
    }
    if up {
        let mut i = digits.len();
        loop {
            if i == 0 {
                digits.insert(0, b'1');
                break;
            }
            i -= 1;
            match digits[i] {
                b'.' => continue,
                b'9' => digits[i] = b'0',
                _ => {
                    digits[i] += 1;
                    break;
                }
            }
        }
    }
    let text = String::from_utf8(digits).unwrap_or_default();
    if v < 0.0 { format!("-{text}") } else { text }
}
/// Rounded to a count of decimals, as a number again.
pub fn trim(v: f64, places: usize) -> f64 {
    let n: f64 = fixed(v, places).parse().unwrap_or(v);
    if n == 0.0 { 0.0 } else { n }
}
pub fn num(v: f64) -> String {
    ryu_js::Buffer::new().format(v).to_string()
}
/// Length and cutting count the way the window counts, in UTF-16 units.
pub fn len(s: &str) -> usize {
    s.encode_utf16().count()
}
pub fn head(s: &str, max: usize) -> String {
    let mut n = 0;
    for (i, c) in s.char_indices() {
        n += c.len_utf16();
        if n > max {
            return s[..i].to_string();
        }
    }
    s.to_string()
}
pub fn tail(s: &str, max: usize) -> String {
    let skip = s.chars().count().saturating_sub(max);
    s.chars().skip(skip).collect()
}

struct Plain<F: Formatter>(F);
impl<F: Formatter> Formatter for Plain<F> {
    fn write_f64<W: ?Sized + io::Write>(&mut self, w: &mut W, v: f64) -> io::Result<()> {
        w.write_all(num(v).as_bytes())
    }
    fn begin_array<W: ?Sized + io::Write>(&mut self, w: &mut W) -> io::Result<()> { self.0.begin_array(w) }
    fn end_array<W: ?Sized + io::Write>(&mut self, w: &mut W) -> io::Result<()> { self.0.end_array(w) }
    fn begin_array_value<W: ?Sized + io::Write>(&mut self, w: &mut W, first: bool) -> io::Result<()> { self.0.begin_array_value(w, first) }
    fn end_array_value<W: ?Sized + io::Write>(&mut self, w: &mut W) -> io::Result<()> { self.0.end_array_value(w) }
    fn begin_object<W: ?Sized + io::Write>(&mut self, w: &mut W) -> io::Result<()> { self.0.begin_object(w) }
    fn end_object<W: ?Sized + io::Write>(&mut self, w: &mut W) -> io::Result<()> { self.0.end_object(w) }
    fn begin_object_key<W: ?Sized + io::Write>(&mut self, w: &mut W, first: bool) -> io::Result<()> { self.0.begin_object_key(w, first) }
    fn begin_object_value<W: ?Sized + io::Write>(&mut self, w: &mut W) -> io::Result<()> { self.0.begin_object_value(w) }
    fn end_object_value<W: ?Sized + io::Write>(&mut self, w: &mut W) -> io::Result<()> { self.0.end_object_value(w) }
}
struct Tight;
impl Formatter for Tight {}

pub fn json<T: Serialize + ?Sized>(v: &T) -> String {
    let mut out = Vec::new();
    let _ = v.serialize(&mut Serializer::with_formatter(&mut out, Plain(Tight)));
    String::from_utf8(out).unwrap_or_default()
}
pub fn pretty<T: Serialize + ?Sized>(v: &T) -> String {
    let mut out = Vec::new();
    let _ = v.serialize(&mut Serializer::with_formatter(&mut out, Plain(PrettyFormatter::new())));
    String::from_utf8(out).unwrap_or_default()
}
/// The same value with every whole number written as one, so two values can be compared.
pub fn same(a: &Value, b: &Value) -> bool {
    json(a) == json(b)
}
