//! The band. It plays the notes of a film's score on sampled instruments, each player on their own, then puts them into one room.
use crate::fail::{Res, no};
use crate::js::trim;
use crate::settings::resources;
use rustysynth::{SoundFont, Synthesizer, SynthesizerSettings};
use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, LazyLock};

pub const RATE: usize = 48000;
/// name, bank, programme, place from left to right, level in dB while playing. The levels were set by measuring a mix that sounded right.
pub const PLAYERS: &[(&str, i32, i32, f64, f64)] = &[
    ("piano", 0, 0, -0.28, -24.5), ("electric-piano", 0, 4, -0.2, -25.0), ("celesta", 0, 8, 0.3, -26.0), ("glockenspiel", 0, 9, 0.35, -28.0), ("music-box", 0, 10, 0.2, -26.0), ("vibraphone", 0, 11, 0.34, -23.0), ("marimba", 0, 12, -0.22, -23.5), ("xylophone", 0, 13, -0.25, -26.0), ("church-bells", 0, 14, 0.1, -27.0),
    ("organ", 0, 19, 0.0, -26.0), ("harmonium", 0, 20, -0.1, -25.5), ("accordion", 0, 21, 0.2, -25.0), ("harmonica", 0, 22, 0.15, -25.0),
    ("nylon-guitar", 0, 24, -0.2, -22.5), ("steel-guitar", 0, 25, 0.2, -23.0), ("jazz-guitar", 0, 26, 0.22, -23.0), ("muted-guitar", 0, 28, 0.25, -24.0), ("upright-bass", 0, 32, 0.0, -20.5), ("finger-bass", 0, 33, 0.0, -20.5), ("fretless-bass", 0, 35, 0.0, -20.5),
    ("violin", 0, 40, -0.25, -22.0), ("viola", 0, 41, -0.1, -22.5), ("cello", 0, 42, 0.15, -21.5), ("double-bass", 0, 43, -0.08, -22.0), ("tremolo-strings", 0, 44, 0.0, -24.0), ("pizzicato", 0, 45, -0.1, -20.0), ("harp", 0, 46, -0.25, -21.0), ("timpani", 0, 47, 0.0, -19.5), ("strings", 0, 48, 0.0, -22.5), ("slow-strings", 0, 49, 0.0, -23.0), ("choir", 0, 52, 0.0, -24.0),
    ("trumpet", 0, 56, 0.2, -20.5), ("trombone", 0, 57, 0.25, -21.0), ("tuba", 0, 58, 0.1, -21.0), ("muted-trumpet", 0, 59, 0.2, -19.0), ("french-horn", 0, 60, -0.2, -21.5), ("brass", 0, 61, 0.1, -21.5), ("soprano-sax", 0, 64, 0.15, -21.5), ("alto-sax", 0, 65, 0.15, -21.5), ("tenor-sax", 0, 66, 0.15, -21.0),
    ("oboe", 0, 68, -0.12, -22.5), ("english-horn", 0, 69, -0.12, -22.5), ("bassoon", 0, 70, 0.12, -22.0), ("clarinet", 0, 71, 0.08, -22.0), ("piccolo", 0, 72, 0.2, -26.0), ("flute", 0, 73, -0.15, -23.0), ("recorder", 0, 74, -0.15, -24.0), ("pan-flute", 0, 75, 0.1, -24.0), ("shakuhachi", 0, 77, 0.1, -24.0), ("whistle", 0, 78, 0.1, -26.0), ("ocarina", 0, 79, 0.1, -25.0),
    ("warm-pad", 0, 89, 0.0, -27.0), ("choir-pad", 0, 91, 0.0, -27.0), ("sweep-pad", 0, 95, 0.0, -28.0), ("sitar", 0, 104, 0.2, -23.0), ("banjo", 0, 105, 0.2, -24.0), ("shamisen", 0, 106, 0.2, -23.0), ("koto", 0, 107, -0.2, -23.0), ("kalimba", 0, 108, 0.2, -23.0), ("fiddle", 0, 110, -0.2, -22.5), ("shanai", 0, 111, 0.1, -25.0),
    ("steel-drums", 0, 114, 0.2, -24.0), ("woodblock", 0, 115, 0.22, -27.0), ("taiko", 0, 116, 0.0, -20.0), ("tom", 0, 117, 0.0, -21.0), ("drums", 128, 0, 0.12, -23.0), ("drums-brushes", 128, 40, 0.12, -23.5), ("drums-jazz", 128, 32, 0.12, -23.0), ("drums-orchestra", 128, 48, 0.0, -21.0),
];
#[derive(Clone, Debug)]
pub struct Note { pub at: f64, pub len: f64, pub key: i32, pub vel: i32 }
#[derive(Clone, Debug)]
pub struct Part { pub play: String, pub level: f64, pub pan: Option<f64>, pub notes: Vec<Note> }
pub type Stereo = (Vec<f32>, Vec<f32>);

static BANK: LazyLock<Option<Arc<SoundFont>>> = LazyLock::new(|| { let mut f = std::fs::File::open(resources("band/band.sf2")).ok()?; SoundFont::new(&mut f).ok().map(Arc::new) });

/// One filter of second order, in place.
fn filter(x: &mut [f32], f: f64, high: bool) {
    let w = std::f64::consts::TAU * f / RATE as f64;
    let (c, a) = (w.cos(), w.sin() / std::f64::consts::SQRT_2);
    let (b0, b1) = if high { ((1.0 + c) / 2.0, -(1.0 + c)) } else { ((1.0 - c) / 2.0, 1.0 - c) };
    let (mut x1, mut x2, mut y1, mut y2) = (0.0, 0.0, 0.0, 0.0);
    for v in x { let i = f64::from(*v); let y = (b0 * i + b1 * x1 + b0 * x2 + 2.0 * c * y1 - (1.0 - a) * y2) / (1.0 + a); (x2, x1, y2, y1) = (x1, i, y1, y); *v = y as f32 }
}
fn play(p: &Part, seconds: f64) -> Res<Stereo> {
    let Some(bank) = BANK.as_ref() else { return no("The instruments are missing") };
    let Some(&(_, b, programme, place, level)) = PLAYERS.iter().find(|x| x.0 == p.play) else { return no(format!("Nobody here plays “{}”", p.play)) };
    let mut set = SynthesizerSettings::new(RATE as i32);
    set.enable_reverb_and_chorus = false;
    let mut s = Synthesizer::new(bank, &set).map_err(|e| format!("The band could not start. {e:?}"))?;
    let ch = if b == 128 { 9 } else { 0 };
    s.process_midi_message(ch, 0xC0, programme, 0);
    let mut ev: Vec<(usize, bool, i32, i32)> = p.notes.iter().flat_map(|n| { let a = (n.at * RATE as f64) as usize; [(a, true, n.key, n.vel), (a + ((n.len * RATE as f64) as usize).max(480), false, n.key, 0)] }).collect();
    ev.sort_by_key(|e| (e.0, e.1));
    let n = (seconds * RATE as f64) as usize;
    let (mut l, mut r) = (vec![0f32; n], vec![0f32; n]);
    let mut at = 0;
    for (t, on, k, v) in ev {
        let t = t.min(n);
        if t > at { s.render(&mut l[at..t], &mut r[at..t]); at = t }
        if on { s.note_on(ch, k, v) } else { s.note_off(ch, k) }
    }
    if at < n { s.render(&mut l[at..], &mut r[at..]) }
    if p.play.ends_with("bass") {
        // Phones cannot play the low notes, so their overtones are brought out.
        for x in [&mut l, &mut r] {
            let top = x.iter().fold(1e-9f32, |m, v| m.max(v.abs()));
            let mut h: Vec<f32> = x.iter().map(|v| (v / top * 3.2).tanh()).collect();
            filter(&mut h, 170.0, true);
            filter(&mut h, 1500.0, false);
            for (v, o) in x.iter_mut().zip(&h) { *v = *v / top * 0.8 + o * 0.55 }
        }
    }
    // Every player has a level while playing, whatever the instrument was recorded at.
    let blocks: Vec<f64> = l.chunks(4800).zip(r.chunks(4800)).map(|(a, b)| (a.iter().zip(b).map(|(x, y)| f64::from((x + y) / 2.0).powi(2)).sum::<f64>() / a.len() as f64).sqrt()).collect();
    let top = blocks.iter().copied().fold(0.0, f64::max);
    let loud: Vec<f64> = blocks.into_iter().filter(|b| *b > top * 0.12).collect();
    if top < 1e-6 || loud.is_empty() { return Ok((l, r)) }
    let g = 10f64.powf((level + p.level.clamp(-12.0, 9.0)) / 20.0) / (loud.iter().map(|b| b * b).sum::<f64>() / loud.len() as f64).sqrt();
    let a = (p.pan.unwrap_or(place).clamp(-1.0, 1.0) + 1.0) * std::f64::consts::FRAC_PI_4;
    let (gl, gr) = ((a.cos() * 1.414 * g) as f32, (a.sin() * 1.414 * g) as f32);
    for (x, y) in l.iter_mut().zip(r.iter_mut()) { let m = (*x + *y) / 2.0; let d = (*x - m) * 0.5 * g as f32; (*x, *y) = (m * gl + d, m * gr - d) }
    Ok((l, r))
}
/// A small room: eight echoes that feed themselves, then four that blur them.
fn room(x: &[f32], wet: f32, size: f32, shift: usize) -> Vec<f32> {
    let mut acc = vec![0f32; x.len()];
    for base in [1214, 1293, 1390, 1476, 1548, 1623, 1695, 1760] {
        let mut d = vec![0f32; base + shift];
        let (mut p, mut lp) = (0, 0f32);
        for (v, a) in x.iter().zip(acc.iter_mut()) { let y = d[p]; lp = y * 0.6 + lp * 0.4; d[p] = v * 0.03 + lp * size; *a += y; p = (p + 1) % d.len() }
    }
    for base in [605, 480, 371, 245] {
        let mut d = vec![0f32; base + shift];
        let mut p = 0;
        for a in acc.iter_mut() { let b = d[p]; let v = *a; *a = b - v; d[p] = v + b * 0.5; p = (p + 1) % d.len() }
    }
    x.iter().zip(&acc).map(|(v, a)| v * (1.0 - wet * 0.4) + a * wet * 3.0).collect()
}
/// How the recording itself sounds: warm, old like a worn tape, clean, or far away in another room.
fn tape(x: &mut Vec<f32>, kind: &str) {
    let (lo, hi, wow) = match kind { "old" => (70.0, 7000.0, 0.00042), "far" => (180.0, 2600.0, 0.0002), "clean" => (35.0, 16000.0, 0.0), _ => (45.0, 10500.0, 0.00012) };
    filter(x, lo, true);
    filter(x, hi, false);
    if wow > 0.0 {
        let src = x.clone();
        for (i, v) in x.iter_mut().enumerate() { let t = i as f64 / RATE as f64; let p = (i as f64 + wow * RATE as f64 * (std::f64::consts::TAU * 0.7 * t).sin()).max(0.0); let j = p as usize; let f = (p - j as f64) as f32; let at = |k: usize| src.get(k).copied().unwrap_or(0.0); *v = at(j) * (1.0 - f) + at(j + 1) * f }
    }
}
/// Plays a whole score. Every player has a thread, so a minute of music takes a second or two.
pub fn perform(parts: &BTreeMap<String, Part>, seconds: f64, kind: &str) -> Res<Stereo> {
    let n = (seconds * RATE as f64) as usize;
    let done: Vec<Res<Stereo>> = std::thread::scope(|t| { let l: Vec<_> = parts.values().filter(|p| !p.notes.is_empty()).map(|p| t.spawn(move || play(p, seconds))).collect(); l.into_iter().map(|h| h.join().unwrap_or_else(|_| no("A player stopped"))).collect() });
    let (mut l, mut r) = (vec![0f32; n], vec![0f32; n]);
    for d in done { let (a, b) = d?; for (x, y) in l.iter_mut().zip(&a) { *x += y } for (x, y) in r.iter_mut().zip(&b) { *x += y } }
    let (wet, size) = match kind { "clean" => (0.10, 0.70), "far" => (0.45, 0.86), _ => (0.17, 0.78) };
    let finish = |x: &[f32], shift: usize| { let mut y = room(x, wet, size, shift); tape(&mut y, kind); y };
    let (mut l, mut r) = std::thread::scope(|t| { let a = t.spawn(|| finish(&l, 0)); let b = finish(&r, 23); (a.join().unwrap_or_default(), b) });
    // The loudest moments set the level, and the few above them are rounded off instead of clipped.
    let mut all: Vec<f32> = l.iter().chain(&r).step_by(7).map(|v| v.abs()).collect();
    all.sort_by(f32::total_cmp);
    let top = all.get(all.len() * 997 / 1000).copied().unwrap_or(0.0).max(1e-6);
    for v in l.iter_mut().chain(r.iter_mut()) { *v = (*v / top * 0.62).tanh() * 0.95 }
    // The film may end in the middle of a sound.
    let f = (RATE / 50).min(n);
    for i in 0..f { let g = i as f32 / f as f32; l[n - 1 - i] *= g; r[n - 1 - i] *= g }
    Ok((l, r))
}
/// 16-bit stereo.
pub fn write_wav(file: &Path, pcm: &[u8]) -> Res {
    if let Some(d) = file.parent() { std::fs::create_dir_all(d)? }
    let (rate, n) = (RATE as u32, pcm.len() as u32);
    let mut b = Vec::with_capacity(pcm.len() + 44);
    b.extend_from_slice(b"RIFF"); b.extend_from_slice(&(36 + n).to_le_bytes()); b.extend_from_slice(b"WAVEfmt "); b.extend_from_slice(&16u32.to_le_bytes());
    b.extend_from_slice(&1u16.to_le_bytes()); b.extend_from_slice(&2u16.to_le_bytes()); b.extend_from_slice(&rate.to_le_bytes()); b.extend_from_slice(&(rate * 4).to_le_bytes()); b.extend_from_slice(&4u16.to_le_bytes()); b.extend_from_slice(&16u16.to_le_bytes());
    b.extend_from_slice(b"data"); b.extend_from_slice(&n.to_le_bytes()); b.extend_from_slice(pcm);
    Ok(std::fs::write(file, b)?)
}
pub fn bytes((l, r): &Stereo) -> Vec<u8> { l.iter().zip(r).flat_map(|(a, b)| { let v = |x: f32| ((x.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes(); let (a, b) = (v(*a), v(*b)); [a[0], a[1], b[0], b[1]] }).collect() }
pub fn seconds(pcm: usize) -> f64 { trim(pcm as f64 / 4.0 / RATE as f64, 4) }

#[cfg(test)]
mod tests {
    use super::*;
    fn note(at: f64, len: f64, key: i32) -> Note { Note { at, len, key, vel: 90 } }
    #[test]
    fn everybody_in_the_band_can_be_heard() {
        let one = |x: &'static str| { let drums = x.starts_with("drums"); let low = ["tuba", "taiko", "timpani", "bassoon", "trombone", "tom", "cello"].contains(&x) || x.ends_with("bass"); Part { play: x.into(), level: 0.0, pan: None, notes: vec![note(0.1, 0.5, if drums { 38 } else if low { 43 } else { 67 })] } };
        std::thread::scope(|t| for all in PLAYERS.chunks(12) { t.spawn(move || for p in all { let (l, r) = play(&one(p.0), 0.8).unwrap(); let top = l.iter().chain(&r).fold(0f32, |m, v| m.max(v.abs())); assert!(top > 0.004, "{} is silent: {top}", p.0); assert!(l[..4000].iter().all(|v| v.abs() < 1e-3), "{} plays too early", p.0) }); });
    }
    #[test]
    fn a_score_is_as_long_as_the_film_and_never_clips() {
        let mut parts = BTreeMap::new();
        parts.insert("bass".into(), Part { play: "upright-bass".into(), level: 0.0, pan: None, notes: (0..8).map(|i| note(f64::from(i) * 0.4, 0.35, 38 + i)).collect() });
        parts.insert("horn".into(), Part { play: "muted-trumpet".into(), level: 3.0, pan: Some(0.5), notes: vec![note(1.0, 2.6, 74)] });
        for kind in ["warm", "old", "clean", "far"] {
            let (l, r) = perform(&parts, 3.5, kind).unwrap();
            assert_eq!((l.len(), r.len()), (168_000, 168_000));
            let top = l.iter().chain(&r).fold(0f32, |m, v| m.max(v.abs()));
            assert!(top > 0.2 && top < 1.0, "{kind}: {top}");
            assert!(l.iter().all(|v| v.is_finite()) && l[l.len() - 1] == 0.0);
        }
        parts.insert("x".into(), Part { play: "kazoo".into(), level: 0.0, pan: None, notes: vec![note(0.0, 1.0, 60)] });
        assert!(perform(&parts, 1.0, "warm").is_err());
    }
}
