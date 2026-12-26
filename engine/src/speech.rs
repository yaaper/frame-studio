//! Finds where the words of a recording are, from its pauses alone. A pause nearly always lies where the text has a stop or a
//! comma, so the words are shared out over the stretches of speech in between. No speech model is needed, and it works for
//! every voice and every language that puts spaces between words.
use crate::js::trim;
use crate::media::samples;
use crate::model::{Span, Word};
use std::path::Path;

/// Loudness is measured a hundred times a second.
const RATE: f64 = 100.0;
/// This far below the loud parts, in dB, counts as silence.
const FLOOR: f64 = 30.0;
/// A shorter gap belongs to a word: the closed lips before a “p”.
const GAP: usize = 14;

/// What was found in a recording. Times are in seconds from the start of the file.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Heard { pub speech: Vec<Span>, pub said: Vec<Word>, pub ends: Vec<f64>, pub level: f64, pub loud: String }

fn decibels(pcm: &[i16]) -> Vec<f64> { pcm.chunks(80).map(|c| 10.0 * (c.iter().map(|x| f64::from(*x).powi(2)).sum::<f64>() / c.len() as f64 / 1_073_741_824.0 + 1e-12).log10()).collect() }
fn mean(l: impl Iterator<Item = f64>) -> f64 {
    let (n, sum) = l.fold((0.0, 0.0), |(n, s), x| (n + 1.0, s + 10f64.powf(x / 10.0)));
    if n > 0.0 { 10.0 * (sum / n).log10() } else { -120.0 }
}
/// The stretches where someone speaks.
fn stretches(db: &[f64]) -> Vec<(usize, usize)> {
    let mut sorted = db.to_vec();
    sorted.sort_by(f64::total_cmp);
    let Some(top) = sorted.get(sorted.len() * 95 / 100).copied().filter(|t| *t > -60.0) else { return vec![] };
    let mut out: Vec<(usize, usize)> = vec![];
    let mut i = 0;
    while i < db.len() {
        if db[i] <= top - FLOOR { i += 1; continue }
        let from = i;
        while i < db.len() && db[i] > top - FLOOR { i += 1 }
        match out.last_mut() { Some(l) if from - l.1 < GAP => l.1 = i, _ if i - from > 4 => out.push((from, i)), _ => {} }
    }
    out
}
/// How long a word takes to say, compared with others. A number takes as long as its words, not as its digits.
fn weight(w: &str) -> f64 {
    let (mut letters, mut digits) = (0.0, 0.0);
    for c in w.chars().filter(|c| c.is_alphanumeric()) { letters += 1.0; if c.is_ascii_digit() { digits += 1.0 } }
    1.6 + letters * 0.42 + digits * 1.6
}
#[derive(Clone, Copy, PartialEq)]
enum Stop { Full, Short, None }
fn stop(w: &str) -> Stop {
    match w.trim_end_matches(['"', '\'', '”', '’', '»', ')', ']']).chars().last() { Some('.' | '!' | '?' | '…') => Stop::Full, Some(',' | ';' | ':' | '—' | '–') => Stop::Short, _ => Stop::None }
}
/// What a pause of this length costs after a word. After a full stop it is expected. In the middle of a phrase it is odd, and
/// the longer it is, the odder. These numbers were found on five narrated films whose word times are known: chosen on four of
/// them, they also held on the fifth.
fn odd(after: Stop, pause: f64) -> f64 {
    let p = pause.min(1.5);
    match after { Stop::Full => 0.0, Stop::Short => 0.1 + 0.32 * (p - 0.5).max(0.0), Stop::None => 0.5 + 0.8 * p }
}
/// What it costs to read over a full stop without any pause.
const RUSHED: f64 = 0.4;
/// Shares the words out over the stretches of speech, so that each stretch holds about as many as fit into it.
fn place(words: &[&str], speech: &[Span]) -> Option<Vec<(f64, f64)>> {
    let (n, k) = (words.len(), speech.len());
    if n == 0 || k == 0 { return None }
    let mut before = vec![0.0];
    for w in words { before.push(before[before.len() - 1] + weight(w)) }
    let rate = speech.iter().map(|s| s.to - s.from).sum::<f64>() / before[n];
    let stops: Vec<Stop> = words.iter().map(|w| stop(w)).collect();
    let mut full = vec![0.0];
    for s in &stops { full.push(full[full.len() - 1] + f64::from(u8::from(*s == Stop::Full))) }
    let mut cost = vec![vec![f64::INFINITY; k + 1]; n + 1];
    let mut from = vec![vec![0usize; k + 1]; n + 1];
    cost[0][0] = 0.0;
    for (s, part) in speech.iter().enumerate() {
        let len = part.to - part.from;
        let pause = speech.get(s + 1).map_or(0.0, |x| x.from - part.to);
        for j in 0..=n {
            for i in 0..=j {
                if !cost[i][s].is_finite() { continue }
                // A stretch without any word is a breath or a click.
                let c = cost[i][s] + if i == j { len * 2.0 + 0.3 } else {
                    let want = (before[j] - before[i]) * rate;
                    let fit = 0.5 * ((want + 0.2) / (len + 0.2)).ln().abs() + 0.5 * (want - len).abs();
                    fit + RUSHED * (full[j - 1] - full[i]) + if j == n { 0.0 } else { odd(stops[j - 1], pause) }
                };
                if c < cost[j][s + 1] { cost[j][s + 1] = c; from[j][s + 1] = i }
            }
        }
    }
    let mut out = vec![(0.0, 0.0); n];
    let mut j = n;
    for s in (0..k).rev() {
        let i = from[j][s + 1];
        let scale = (speech[s].to - speech[s].from) / (before[j] - before[i]).max(1e-9);
        for q in i..j { out[q] = (speech[s].from + (before[q] - before[i]) * scale, speech[s].from + (before[q + 1] - before[i]) * scale) }
        j = i;
    }
    Some(out)
}
/// How often the loudness for mouths is noted, for each second.
pub const LOUD: f64 = 25.0;
/// How far a mouth is open while this is said. It opens fast and closes a little slower, and stays shut for breath and noise.
fn mouth(db: &[f64]) -> String {
    let mut sorted = db.to_vec();
    sorted.sort_by(f64::total_cmp);
    let Some(top) = sorted.get(sorted.len() * 95 / 100).copied().filter(|t| *t > -60.0) else { return String::new() };
    let mut open = 0.0f64;
    let all: Vec<f64> = db.iter().map(|d| { let want = ((d - top + 21.0) / 19.0).clamp(0.0, 1.0); open += (want - open) * if want > open { 0.55 } else { 0.28 }; open }).collect();
    all.chunks((RATE / LOUD) as usize).map(|c| char::from_digit((c.iter().sum::<f64>() / c.len() as f64 * 35.0).round() as u32, 36).unwrap_or('0')).collect()
}
fn listen(pcm: &[i16], text: &str) -> Heard {
    let db = decibels(pcm);
    let parts = stretches(&db);
    let level = mean(parts.iter().flat_map(|(a, b)| db[*a..*b].iter().copied()));
    let speech: Vec<Span> = parts.iter().map(|(a, b)| Span { from: *a as f64 / RATE, to: *b as f64 / RATE }).collect();
    let words: Vec<&str> = text.split_whitespace().collect();
    let at = place(&words, &speech).unwrap_or_default();
    Heard { said: words.iter().zip(&at).map(|(w, (a, _))| Word { text: crate::js::head(w, 80), at: trim(*a, 3) }).collect(), ends: at.iter().map(|(_, b)| trim(*b, 3)).collect(), loud: if speech.is_empty() { String::new() } else { mouth(&db) }, speech, level }
}
/// Listens to a recording of these words. Without words it still finds where someone speaks.
pub fn hear(file: &Path, text: &str) -> Heard { samples(file).map(|pcm| listen(&pcm, text)).unwrap_or_default() }
/// How loud a track is where it can be heard at all, on the same scale as `Heard::level`.
pub fn loudness(file: &Path) -> Option<f64> { let db = decibels(&samples(file).ok()?); let l = mean(db.iter().copied().filter(|x| *x > -60.0)); (l > -60.0).then_some(l) }

#[cfg(test)]
mod tests {
    use super::*;
    /// A voice made of noise: (seconds, does it speak).
    fn voice(parts: &[(f64, bool)]) -> Vec<i16> {
        let mut x = 7u32;
        parts.iter().flat_map(|(s, on)| std::iter::repeat_n(*on, (s * 8000.0) as usize)).map(|on| { x = x.wrapping_mul(1_103_515_245).wrapping_add(12345); let v = ((x >> 16) as i16) / 4; if on { v } else { v / 400 } }).collect()
    }
    #[test]
    fn pauses_put_the_words_in_their_place() {
        // Someone waits a second and a half after the first sentence. Counting letters would not know.
        let h = listen(&voice(&[(0.3, false), (1.0, true), (1.5, false), (2.0, true), (0.4, false)]), "Nobody found me. But somebody found all of this money here.");
        assert_eq!(h.speech.len(), 2);
        let at = |w: &str| h.said.iter().find(|x| x.text == w).unwrap().at;
        assert!((at("Nobody") - 0.3).abs() < 0.03, "{h:?}");
        assert!((at("But") - 2.8).abs() < 0.03, "{h:?}");
        assert!(at("me.") < 1.3 && at("here.") > 4.0 && *h.ends.last().unwrap() <= 4.85, "{h:?}");
        assert!(h.said.windows(2).all(|w| w[0].at < w[1].at));
    }
    #[test]
    fn a_pause_in_the_middle_of_a_phrase_does_not_mislead() {
        let h = listen(&voice(&[(0.9, true), (0.4, false), (0.6, true), (0.7, false), (1.6, true)]), "I took all of it, slowly. Then I walked out of the door.");
        let at = |w: &str| h.said.iter().find(|x| x.text == w).unwrap().at;
        assert!((at("Then") - 2.6).abs() < 0.03, "{h:?}");
    }
    #[test]
    fn a_mouth_is_open_while_someone_speaks_and_shut_in_the_pauses() {
        let h = listen(&voice(&[(0.4, false), (1.0, true), (0.8, false), (0.6, true)]), "Hello there. You.");
        assert_eq!(h.loud.len(), 70, "25 for each second");
        let at = |t: f64| (h.loud.as_bytes()[(t * LOUD) as usize] as char).to_digit(36).unwrap();
        assert!(at(0.2) < 3 && at(0.9) > 25 && at(1.9) < 3 && at(2.5) > 25, "{}", h.loud);
        assert_eq!(listen(&voice(&[(1.0, false)]).iter().map(|x| x / 40).collect::<Vec<_>>(), "").loud, "");
    }
    #[test]
    fn silence_and_odd_input_are_no_problem() {
        assert_eq!(listen(&voice(&[(2.0, false)]).iter().map(|x| x / 40).collect::<Vec<_>>(), "Hello there").said, vec![]);
        assert_eq!(listen(&[], "Hello"), Heard { level: -120.0, ..Heard::default() });
        let h = listen(&voice(&[(1.0, true)]), "");
        assert_eq!((h.said.len(), h.speech.len()), (0, 1));
        // More stretches than words: a word, a cough, a breath.
        assert_eq!(listen(&voice(&[(0.5, true), (0.5, false), (0.1, true), (0.5, false), (0.1, true)]), "Hello").said.len(), 1);
        assert!(weight("$200,000.") > 3.0 * weight("money"));
    }
}
