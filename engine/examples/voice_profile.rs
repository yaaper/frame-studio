//! Measures a voice the way the app uses it: the same command, started fresh for every recording.
//! cargo run --example voice_profile -- '<voice command with {out}>' [where to write the numbers]
use serde_json::{Value, json};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::time::{Duration, Instant};
use studio::{files, media, run};

/// The app stops a voice after this many seconds, see `media::speak`.
const LIMIT: u64 = 180;
const SCENES: [&str; 7] = [
    "Okay. St. Louis, 1904. The strangest Olympic marathon... ever run.",
    "Ninety degrees. Dust. And almost no water.",
    "So Fred Lorz cramps up, and he rides eleven miles. In a car!",
    "Then this Cuban postman, Félix Carvajal, stops for apples, falls asleep, and still finishes fourth!",
    "Thomas Hicks is fading. So his trainers give him brandy... and strychnine.",
    "They literally hold him up across the line. And he wins gold!",
    "Today, marathons draw tens of thousands of runners. And, you know... plenty of water.",
];

#[derive(Clone, Copy, Default)]
struct Card { mb: f64, busy: f64, heat: f64, watts: f64 }
#[derive(Default)]
struct Load { cards: Vec<Card>, memory: f64 }

/// The first NVIDIA card, or nothing when there is none.
fn card() -> Option<Card> {
    let r = run::run("nvidia-smi", &["--id=0", "--query-gpu=memory.used,utilization.gpu,temperature.gpu,power.draw", "--format=csv,noheader,nounits"]);
    let t = r.text();
    // A value the card does not report counts as zero.
    let v: Vec<f64> = t.trim().split(',').map(|x| x.trim().parse().unwrap_or(0.0)).collect();
    (r.code == 0 && v.len() == 4).then(|| Card { mb: v[0], busy: v[1], heat: v[2], watts: v[3] })
}
/// Memory really in use, in MB, by everything this program started. Linux only; zero elsewhere.
fn memory() -> f64 {
    let Ok(all) = std::fs::read_dir("/proc") else { return 0.0 };
    let mut under: HashMap<u32, Vec<u32>> = HashMap::new();
    for pid in all.flatten().filter_map(|e| e.file_name().to_string_lossy().parse::<u32>().ok()) {
        let Ok(s) = std::fs::read_to_string(format!("/proc/{pid}/stat")) else { continue };
        let parent = s.rsplit_once(") ").and_then(|(_, r)| r.split(' ').nth(1)?.parse().ok());
        if let Some(p) = parent { under.entry(p).or_default().push(pid) }
    }
    let (mut todo, mut kb) = (under.remove(&std::process::id()).unwrap_or_default(), 0.0);
    while let Some(p) = todo.pop() {
        todo.extend(under.remove(&p).unwrap_or_default());
        let s = std::fs::read_to_string(format!("/proc/{p}/smaps_rollup")).unwrap_or_default();
        kb += s.lines().find_map(|l| l.strip_prefix("Pss:")?.split_whitespace().next()?.parse::<f64>().ok()).unwrap_or(0.0);
    }
    kb / 1024.0
}
/// Watches the load while something runs.
fn watched<T>(work: impl FnOnce() -> T) -> (T, Load) {
    let on = Arc::new(AtomicBool::new(true));
    let still = on.clone();
    let eye = std::thread::spawn(move || {
        let mut l = Load::default();
        while still.load(SeqCst) {
            l.memory = l.memory.max(memory());
            l.cards.extend(card());
            std::thread::sleep(Duration::from_millis(400));
        }
        l
    });
    let r = work();
    on.store(false, SeqCst);
    (r, eye.join().unwrap_or_default())
}
fn round(v: f64, places: i32) -> f64 { let k = 10f64.powi(places); (v * k).round() / k }

/// One recording, started and ended like `media::speak` does it. Gives the seconds of speech.
fn speak(parts: &[String], words: &str, out: &Path) -> Result<f64, String> {
    let _ = std::fs::remove_file(out);
    let all: Vec<String> = parts.iter().map(|x| x.replace("{out}", &out.to_string_lossy()).replace("{text}", words)).collect();
    let mut c = run::command(&all[0]);
    c.args(&all[1..]);
    let r = run::finish(c, words, LIMIT);
    let d = if out.exists() { run::sound_length(out) } else { 0.0 };
    if d > 0.0 { Ok(d) } else { Err(format!("The voice made no sound. {}", r.err.chars().rev().take(400).collect::<Vec<_>>().into_iter().rev().collect::<String>())) }
}
fn measure(what: &str, texts: &[&str], parts: &[String], out: &Path) -> Result<Value, String> {
    let t = Instant::now();
    let (said, l) = watched(|| texts.iter().map(|x| speak(parts, x, out)).sum::<Result<f64, String>>());
    let (speech, took) = (said?, t.elapsed().as_secs_f64());
    let top = |f: fn(&Card) -> f64| l.cards.iter().map(f).fold(0.0, f64::max);
    let mean = |f: fn(&Card) -> f64| l.cards.iter().map(f).sum::<f64>() / l.cards.len().max(1) as f64;
    let words: usize = texts.iter().map(|x| x.split_whitespace().count()).sum();
    let v = json!({
        "what": what, "recordings": texts.len(), "words": words, "speech": round(speech, 1), "took": round(took, 1), "perSecond": round(took / speech, 2),
        "memoryMb": l.memory.round(),
        "card": (!l.cards.is_empty()).then(|| json!({"mb": top(|c| c.mb), "busy": mean(|c| c.busy).round(), "heat": top(|c| c.heat), "watts": mean(|c| c.watts).round()})),
    });
    println!("{v}");
    Ok(v)
}
fn main() -> Result<(), String> {
    let mut args = std::env::args().skip(1);
    let cmd = args.next().ok_or("Give the voice command, with {out} where the WAV file goes")?;
    let parts = media::split_command(&cmd);
    if !parts.iter().any(|x| x.contains("{out}")) { return Err("The voice command needs {out} where the WAV file goes".into()) }
    let out = std::env::temp_dir().join(format!("voice-profile-{}.wav", files::uid(4)));
    let before = card();
    let busy = std::fs::read_to_string("/proc/loadavg").ok().and_then(|t| t.split(' ').next()?.parse::<f64>().ok());
    let whole = SCENES.join(" ");
    let pair = SCENES[2..4].join(" ");
    let plan: [(&str, Vec<&str>, usize); 5] = [
        ("One word", vec!["Okay."], 2), ("One scene", vec![SCENES[2]], 3), ("Two scenes in one recording", vec![&pair], 2),
        ("Whole film in one recording", vec![&whole], 2), ("Whole film, scene by scene, as the app does it", SCENES.to_vec(), 1),
    ];
    let mut runs = vec![];
    let mut bad = None;
    'all: for (what, texts, times) in &plan {
        for _ in 0..*times { match measure(what, texts, &parts, &out) { Ok(v) => runs.push(v), Err(e) => { bad = Some(format!("{what}: {e}")); break 'all } } }
    }
    let _ = std::fs::remove_file(&out);
    if let Some(e) = bad { return Err(e) }
    let cpu = std::fs::read_to_string("/proc/cpuinfo").ok().and_then(|t| Some(t.lines().find(|l| l.starts_with("model name"))?.split_once(": ")?.1.to_string()));
    let name = run::run("nvidia-smi", &["--id=0", "--query-gpu=name,memory.total", "--format=csv,noheader"]);
    let all = json!({
        "when": run::run("date", &["+%F"]).text().trim(), "cpu": cpu, "threads": std::thread::available_parallelism().map_or(0, |n| n.get()),
        "graphics": (name.code == 0).then(|| name.text().trim().to_string()), "cardMbBefore": before.map(|c| c.mb),
        "loadBefore": busy, "runs": runs,
    });
    let text = serde_json::to_string_pretty(&all).map_err(|e| e.to_string())? + "\n";
    match args.next() { Some(f) => std::fs::write(&f, text).map_err(|e| format!("{f}: {e}")), None => { print!("{text}"); Ok(()) } }
}
