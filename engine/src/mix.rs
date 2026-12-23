//! The sound of an export, as one instruction to the encoder.
use crate::film::Clip;
use crate::js::{fixed, num, round};
use std::path::Path;

pub fn arguments(clips: &[Clip], dir: &Path, total: f64, out: &Path) -> Vec<String> {
    let mut a: Vec<String> = ["-v", "error", "-y"].map(String::from).into();
    for c in clips { a.extend(["-ss".into(), num(c.offset), "-t".into(), num(c.duration), "-i".into(), dir.join(&c.file).to_string_lossy().into_owned()]) }
    let chains: Vec<String> = clips.iter().enumerate().map(|(i, c)| {
        let mut f = vec!["aresample=48000".to_string(), "aformat=sample_fmts=fltp:channel_layouts=stereo".into()];
        if c.fade_in != 0.0 { f.push(format!("afade=t=in:st=0:d={}:curve=tri", num(c.fade_in))) }
        if c.fade_out != 0.0 { f.push(format!("afade=t=out:st={}:d={}:curve=tri", fixed((c.duration - c.fade_out).max(0.0), 4), num(c.fade_out))) }
        f.push(format!("volume={}", num(c.volume)));
        f.push(format!("adelay={}:all=1", num(round(c.start * 1000.0))));
        format!("[{i}:a]{}[a{i}]", f.join(","))
    }).collect();
    let all: String = (0..clips.len()).map(|i| format!("[a{i}]")).collect();
    a.extend(["-filter_complex".into(), format!("{};{all}amix=inputs={}:normalize=0:duration=longest,apad,atrim=0:{}[m]", chains.join(";"), clips.len(), num(total))]);
    a.extend(["-map", "[m]", "-c:a", "pcm_f32le"].map(String::from));
    a.push(out.to_string_lossy().into_owned());
    a
}
/// “1080p” is the short side, whichever way the picture is turned.
pub fn out_size(width: f64, height: f64, short: f64, shape: &str) -> (f64, f64) {
    let (a, b) = match shape { "9:16" => (9.0, 16.0), "4:5" => (4.0, 5.0), "1:1" => (1.0, 1.0), "16:9" => (16.0, 9.0), _ => (width, height) };
    let even = |v: f64| round(v / 2.0) * 2.0;
    (even((a * short) / a.min(b)), even((b * short) / a.min(b)))
}
