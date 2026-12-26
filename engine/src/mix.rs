//! The sound of an export, as one instruction to the encoder.
use crate::film::Clip;
use crate::js::{fixed, num, round};
use crate::timing::four;
use std::path::Path;

pub fn arguments(clips: &[Clip], dir: &Path, total: f64, out: &Path) -> Vec<String> {
    let mut a: Vec<String> = ["-v", "error", "-y"].map(String::from).into();
    for c in clips { a.extend(["-ss".into(), num(c.offset), "-t".into(), num(c.duration), "-i".into(), dir.join(&c.file).to_string_lossy().into_owned()]) }
    let chains: Vec<String> = clips.iter().enumerate().map(|(i, c)| {
        let mut f = vec!["aresample=48000".to_string(), "aformat=sample_fmts=fltp:channel_layouts=stereo".into()];
        if c.fade_in != 0.0 { f.push(format!("afade=t=in:st=0:d={}:curve=tri", num(c.fade_in))) }
        if c.fade_out != 0.0 { f.push(format!("afade=t=out:st={}:d={}:curve=tri", fixed((c.duration - c.fade_out).max(0.0), 4), num(c.fade_out))) }
        f.push(format!("volume={}", num(c.volume)));
        // To the sample: a voice that was cut in two has to go on without a gap.
        f.push(format!("adelay={}S:all=1", num(round(c.start * 48000.0))));
        if !c.duck.is_empty() { f.push(format!("asetnsamples=n=240:p=0,volume='{}':eval=frame", room(&c.duck))) }
        format!("[{i}:a]{}[a{i}]", f.join(","))
    }).collect();
    let all: String = (0..clips.len()).map(|i| format!("[a{i}]")).collect();
    a.extend(["-filter_complex".into(), format!("{};{all}amix=inputs={}:normalize=0:duration=longest,apad,atrim=0:{}[m]", chains.join(";"), clips.len(), num(total))]);
    a.extend(["-map", "[m]", "-c:a", "pcm_f32le"].map(String::from));
    a.push(out.to_string_lossy().into_owned());
    a
}
/// The curve of `Clip::duck` as a formula of the time. Each dip is four points: down, down there, up again, back.
fn room(duck: &[(f64, f64)]) -> String {
    let dips: Vec<String> = duck.chunks_exact(4).map(|d| format!("{}*clip((t-({}))/{},0,1)*clip(({}-t)/{},0,1)", num(four(1.0 - d[1].1)), num(d[0].0), num(four(d[1].0 - d[0].0)), num(d[3].0), num(four(d[3].0 - d[2].0)))).collect();
    format!("1-({})", dips.join("+"))
}
/// How far music lies under a voice, in dB, while someone speaks and in the pauses. Measured on films that sounded right.
const UNDER: f64 = 9.5;
const BETWEEN: f64 = 4.5;
/// The volume and the dip that put a track of this loudness under a voice of that loudness.
pub fn under_voice(voice: f64, music: f64) -> (f64, f64) { (crate::js::trim(10f64.powf((voice - BETWEEN - music) / 20.0).clamp(0.05, 1.0), 2), crate::js::trim(1.0 - 10f64.powf((BETWEEN - UNDER) / 20.0), 2)) }
/// “1080p” is the short side, whichever way the picture is turned.
pub fn out_size(width: f64, height: f64, short: f64, shape: &str) -> (f64, f64) {
    let (a, b) = match shape { "9:16" => (9.0, 16.0), "4:5" => (4.0, 5.0), "1:1" => (1.0, 1.0), "16:9" => (16.0, 9.0), _ => (width, height) };
    let even = |v: f64| round(v / 2.0) * 2.0;
    (even((a * short) / a.min(b)), even((b * short) / a.min(b)))
}
