//! The drawing process. The studio starts copies of itself that only draw: one stays ready for checks, and an export uses
//! several side by side. Scenes therefore never run inside the studio's own process, and stopping one is just ending a process.
//! Jobs come in as lines on standard input. When that closes, the studio is gone and this process ends too.
use crate::canvas::{Page, begin};
use crate::encoder::Encoder;
use crate::fail::{Fail, Res, no};
use crate::js::{json as js_json, num};
use crate::picture::{Picture, difference, spread};
use crate::run::{command, ffmpeg};
use crate::timing::{THUMBS, thumb_time};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::io::{BufRead, Read, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::mpsc;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "do", rename_all = "lowercase")]
pub enum Job {
    /// Draws a run of frames and hands them to the encoder.
    Export { url: String, width: f64, height: f64, out: (f64, f64), fps: f64, first: u32, count: u32, file: PathBuf, encoder: Encoder },
    /// Draws one scene at twelve moments and reports what is wrong with it.
    Inspect { url: String, scene: String, width: f64, height: f64, duration: f64, fps: f64, kinetic: bool, out: PathBuf },
}
fn say(v: Value) { let mut o = std::io::stdout().lock(); let _ = writeln!(o, "{}", js_json(&v)); let _ = o.flush(); }

/// Same shape: a plain resize. Another shape: the whole picture, on a soft dark copy of itself.
pub fn fit(w: f64, h: f64, out: (f64, f64)) -> String {
    if (w, h) == out { return String::new() }
    let (ow, oh) = (num(out.0), num(out.1));
    if (w / h - out.0 / out.1).abs() < 0.01 { return format!("scale={ow}:{oh}:flags=lanczos,") }
    let small = [out.0, out.1].map(|v| num(crate::js::round(v / 8.0) * 2.0)).join(":");
    format!("split[a][b];[a]scale={small}:force_original_aspect_ratio=increase,crop={small},gblur=sigma=14,eq=brightness=-0.14:saturation=0.8,scale={ow}:{oh},format=bgra[back];[b]scale={ow}:{oh}:force_original_aspect_ratio=decrease:flags=lanczos[film];[back][film]overlay=(W-w)/2:(H-h)/2,")
}
#[allow(clippy::too_many_arguments)]
fn export(url: &str, size: (f64, f64), out: (f64, f64), fps: f64, first: u32, count: u32, file: &Path, encoder: &Encoder) -> Res {
    let (w, h) = (size.0 as usize, size.1 as usize);
    let mut page = Page::new(w, h)?;
    let info = page.open(url)?;
    if let Some(e) = info.errors.first() { return no(e.clone()) }
    let input = ["-f", "rawvideo", "-pix_fmt", "bgra", "-s", &format!("{w}x{h}"), "-r", &num(fps), "-i", "-"].map(String::from);
    let mut c = command(ffmpeg());
    c.args(encoder.arguments(&input, &fit(size.0, size.1, out), fps, file));
    let mut enc = c.stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().map_err(|e| format!("The encoder did not start. {e}"))?;
    let (Some(mut to), Some(mut err)) = (enc.stdin.take(), enc.stderr.take()) else { return no("The encoder did not start") };
    let words = std::thread::spawn(move || { let mut s = String::new(); let _ = err.read_to_string(&mut s); s });
    // The next frame is drawn while the last one is still on its way to the encoder.
    let (tx, rx) = mpsc::sync_channel::<Picture>(2);
    let feed = std::thread::spawn(move || { let mut n = 0u32; for p in rx { if to.write_all(&p.px[..w * h * 4]).is_err() { break } n += 1; say(if p.is_black(h) { json!({"frame": n, "dark": true}) } else { json!({"frame": n}) }); } });
    let drawn = page.run(first, count, |p| tx.send(p).is_ok());
    drop(tx);
    let _ = feed.join();
    let ok = enc.wait().is_ok_and(|s| s.success());
    let why = words.join().unwrap_or_default();
    // When the encoder stops, the drawing stops with it, so its own words come first.
    if !ok { return Err(Fail::Encoder(if why.trim().is_empty() { "The encoder stopped".to_string() } else { why.trim().to_string() })) }
    drawn
}
type Kept = Option<(Page, usize, usize)>;
#[allow(clippy::too_many_arguments)]
fn inspect(kept: &mut Kept, url: &str, scene: &str, w: f64, h: f64, duration: f64, fps: f64, kinetic: bool, out: &PathBuf) -> Res<(Vec<String>, Vec<String>)> {
    let (pw, ph) = (w as usize, h as usize);
    if !matches!(kept, Some((_, a, b)) if (*a, *b) == (pw, ph)) { *kept = None; *kept = Some((Page::new(pw, ph)?, pw, ph)) }
    let Some((page, ..)) = kept else { return no("The page engine did not start") };
    let info = page.open(url)?;
    let (mut errors, mut warnings) = (info.errors, vec![]);
    let built = &info.built[scene];
    if built.is_null() && errors.is_empty() { errors.push("The scene did not start".into()) }
    if !errors.is_empty() { return Ok((errors, warnings)) }
    let (natural, authored) = (built["natural"].as_f64().unwrap_or(0.0), built["authored"].as_f64().unwrap_or(0.0));
    if natural > authored + 0.12 { warnings.push(format!("Its motion lasts {} s but the scene is {} s, so the end is cut off", crate::js::fixed(natural, 1), crate::js::fixed(authored, 1))) }
    std::fs::create_dir_all(out)?;
    let mut looks: Vec<Vec<f32>> = vec![];
    let mut cut: Vec<(String, u32)> = vec![];
    for i in 0..THUMBS {
        let img = page.grab(crate::js::round(thumb_time(duration, fps, i) * fps) as u32)?.cut(ph);
        looks.push(img.grey());
        img.shrink(crate::js::round(w * 0.3) as usize).save_jpeg(&out.join(format!("{i:02}.jpg")), 82)?;
        if kinetic || i <= 3 { continue }
        for e in page.ask(&format!("return JSON.stringify(RM.elements({}))", js_json(scene)))?.as_array().unwrap_or(&vec![]) {
            // Notes on a scrapbook page leave the picture when the camera goes into a print. That is how it should be.
            if e["page"] == true { continue }
            let g = |k: &str| e[k].as_f64().unwrap_or(0.0);
            let outside = g("x") < -6.0 || g("y") < -6.0 || g("x") + g("w") > w + 6.0 || g("y") + g("h") > h + 6.0;
            if outside && g("w") > 0.0 && e["text"].as_str().is_some_and(|t| !t.trim().is_empty()) {
                let id = e["id"].as_str().unwrap_or("").to_string();
                match cut.iter_mut().find(|(k, _)| *k == id) { Some(c) => c.1 += 1, None => cut.push((id, 1)) }
            }
        }
    }
    let blank = looks.iter().filter(|l| spread(l) < 1.2).count();
    if blank == THUMBS { errors.push("Every frame is blank".into()) }
    else if blank > THUMBS / 2 { warnings.push("More than half of the scene is an empty frame".into()) }
    else if spread(&looks[0]) < 1.2 { warnings.push("The first frame is empty".into()) }
    if blank < THUMBS && looks.windows(2).map(|p| difference(&p[1], &p[0])).fold(0.0, f32::max) < 0.25 { warnings.push("Almost nothing moves".into()) }
    warnings.extend(cut.iter().filter(|(_, n)| *n >= 4).map(|(id, _)| format!("The text “{id}” runs outside the frame")));
    let mut seen: Vec<String> = vec![];
    for s in page.said() { if !s.contains("favicon") && !seen.contains(&s) && seen.len() < 3 { seen.push(s) } }
    warnings.extend(seen);
    Ok((errors, warnings))
}
/// What `reel-maker --draw` does.
pub fn serve() -> i32 {
    if let Err(e) = begin() { say(json!({"error": e.to_string()})); return 1 }
    let (tx, rx) = mpsc::channel::<String>();
    std::thread::spawn(move || { for l in std::io::stdin().lock().lines().map_while(Result::ok) { if tx.send(l).is_err() { break } } std::process::exit(0) });
    let mut kept: Kept = None;
    for line in rx {
        let r: Res<Value> = match serde_json::from_str::<Job>(&line) {
            Err(e) => no(e.to_string()),
            Ok(Job::Export { url, width, height, out, fps, first, count, file, encoder }) => match export(&url, (width, height), out, fps, first, count, &file, &encoder) {
                Err(Fail::Encoder(e)) => Ok(json!({"error": e, "encoder": true})),
                r => r.map(|_| json!({"done": true})),
            },
            Ok(Job::Inspect { url, scene, width, height, duration, fps, kinetic, out }) => {
                let r = inspect(&mut kept, &url, &scene, width, height, duration, fps, kinetic, &out);
                if r.is_err() { kept = None }
                r.map(|(errors, warnings)| json!({"done": true, "errors": errors, "warnings": warnings}))
            }
        };
        say(r.unwrap_or_else(|e| json!({"error": e.to_string()})));
    }
    0
}
