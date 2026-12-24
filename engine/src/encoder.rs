//! What turns the drawn frames into video. Nearly every device has a chip made for this. It needs seconds where the processor
//! needs minutes, and leaves the processor free for drawing. Which chip there is, and whether its driver works, only shows by
//! trying: a candidate encodes a short test picture in the size of the film. The first one that gives it back right does the
//! export. The processor comes last, for devices whose chips do not answer.
use crate::files::{remove, text, uid};
use crate::js::{fixed, num, round};
use crate::run::{command, ffmpeg, finish};
use serde::{Deserialize, Serialize};
use std::path::Path;

/// How ffmpeg is called for one encoder.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Encoder {
    pub id: String,
    /// Where it sits, in words for the person.
    pub place: String,
    /// Options before the input. They open the device.
    pub open: Vec<String>,
    /// Follows the colour conversion, such as the way into the chip's own memory.
    pub filter: String,
    pub args: Vec<String>,
}
pub const PROCESSOR: &str = "processor";
/// The colours every film is written in.
const COLOURS: &str = "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p";
/// How many of these encoders old drivers allow at the same time.
pub const FEW: usize = 3;

/// Every encoder a system can have, the best picture first. The steps for draft, good and best were matched by measuring:
/// on each chip they look like the same step on the processor. Where a chip knows fewer options, a plainer call follows.
pub fn candidates(system: &str, nodes: &[String], quality: &str, size: (f64, f64), fps: f64) -> Vec<Encoder> {
    let step = |s: [u32; 3]| s[match quality { "draft" => 0, "best" => 2, _ => 1 }];
    // Without a limit of its own, one maker's chip never goes above 16 megabits, whatever quality is asked for.
    let cap = "-maxrate 60M -bufsize 75M";
    // For chips that only know a rate, not a quality.
    let rate = num(round(size.0 * size.1 * fps * f64::from(step([60, 160, 320])) / 1000.0));
    let mut all: Vec<Encoder> = vec![];
    let mut add = |id: &str, place: &str, open: &str, filter: &str, args: String| {
        let words = |s: &str| s.split_whitespace().map(String::from).collect::<Vec<_>>();
        all.push(Encoder { id: id.into(), place: place.into(), open: words(open), filter: filter.into(), args: words(&args) });
    };
    if system != "macos" {
        let q = step([33, 23, 16]);
        add("nvenc", "graphics card", "", "", format!("-c:v h264_nvenc -preset p5 -tune hq -rc vbr -cq {q} -b:v 0 {cap} -bf 3 -b_ref_mode middle -spatial-aq 1 -rc-lookahead 16"));
        add("nvenc", "graphics card", "", "", format!("-c:v h264_nvenc -rc vbr -cq {q} -b:v 0 {cap}"));
    }
    match system {
        "linux" => {
            let q = step([31, 22, 19]);
            for n in nodes {
                for low in ["", " -low_power 1"] { add("vaapi", "graphics chip", &format!("-vaapi_device {n}"), ",format=nv12,hwupload", format!("-c:v h264_vaapi -rc_mode CQP -qp {q}{low}")) }
            }
            add("v4l2", "video chip", "", "", format!("-c:v h264_v4l2m2m -b:v {rate}"));
        }
        "windows" => {
            let q = step([31, 22, 19]);
            add("qsv", "graphics chip", "", ",format=nv12", format!("-c:v h264_qsv -preset slower -global_quality {}", step([31, 22, 18])));
            add("amf", "graphics card", "", ",format=nv12", format!("-c:v h264_amf -usage transcoding -quality quality -rc cqp -qp_i {q} -qp_p {q} -qp_b {q}"));
            add("mf", "video chip", "", ",format=nv12", format!("-c:v h264_mf -hw_encoding 1 -rate_control quality -quality {}", step([50, 70, 85])));
        }
        "macos" => {
            add("videotoolbox", "video chip", "", "", format!("-c:v h264_videotoolbox -q:v {}", step([45, 65, 80])));
            add("videotoolbox", "video chip", "", "", format!("-c:v h264_videotoolbox -b:v {rate}"));
        }
        _ => {}
    }
    add(PROCESSOR, PROCESSOR, "", "", format!("-c:v libx264 -preset {} -crf {} -threads 4", if quality == "best" { "medium" } else { "veryfast" }, step([27, 19, 15])));
    all
}
/// The candidates on this device. REEL_ENCODER=<id> leaves only that one and the processor, for comparing and for tests.
pub fn here(quality: &str, size: (f64, f64), fps: f64) -> Vec<Encoder> {
    let mut nodes: Vec<String> = std::fs::read_dir("/dev/dri").into_iter().flatten().flatten().map(|e| text(&e.path())).filter(|p| p.contains("renderD")).collect();
    nodes.sort();
    let mut all = candidates(std::env::consts::OS, &nodes, quality, size, fps);
    if let Ok(only) = std::env::var("REEL_ENCODER") { all.retain(|e| e.id == only || e.id == PROCESSOR) }
    all
}
/// The first candidate from `from` on that works. The processor is the last and is taken without a try.
pub fn pick(all: &[Encoder], from: usize, size: (f64, f64), fps: f64) -> usize {
    (from..all.len()).find(|i| all[*i].id == PROCESSOR || all[*i].works(size, fps)).unwrap_or(all.len() - 1)
}

impl Encoder {
    pub fn is_chip(&self) -> bool { self.id != PROCESSOR }
    /// Everything after `ffmpeg`. `first` is a filter that ends with a comma, or nothing.
    pub fn arguments(&self, input: &[String], first: &str, fps: f64, file: &Path) -> Vec<String> {
        let own = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let filter = format!("{first}{COLOURS}{}", self.filter);
        [own(&["-v", "error", "-y"]), self.open.clone(), input.to_vec(), own(&["-vf", &filter]), self.args.clone(),
            own(&["-profile:v", "high", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-g", &num(fps * 2.0), &text(file)])].concat()
    }
    /// Encodes twelve moving frames with exactly the options of the export, and compares them with what they should show.
    /// A missing chip, an old driver, a size it cannot do and a wrong picture all end here, before anything is drawn.
    pub fn works(&self, size: (f64, f64), fps: f64) -> bool {
        let file = std::env::temp_dir().join(format!("reel-encoder-{}.mp4", uid(3)));
        let input: Vec<String> = ["-f", "lavfi", "-i", &format!("testsrc2=s={}x{}:r={}:d={},format=bgra", num(size.0), num(size.1), num(fps), fixed(12.0 / fps, 3))].map(String::from).into();
        let go = |a: &[String]| { let mut c = command(ffmpeg()); c.args(a); finish(c, "", 20) };
        let same = go(&self.arguments(&input, "", fps, &file)).code == 0 && {
            let back = ["-hide_banner", "-nostats", "-i", &text(&file)].map(String::from);
            let compare = ["-lavfi", &format!("[1:v]{COLOURS}[t];[0:v][t]ssim=shortest=1"), "-f", "null", "-"].map(String::from);
            likeness(&go(&[&back[..], &input[..], &compare[..]].concat()).err) > 0.9
        };
        if file.exists() { remove(&file) }
        same
    }
}
/// How alike two films are, from 0 to 1, out of what ffmpeg says.
fn likeness(said: &str) -> f64 { said.rsplit("All:").next().filter(|_| said.contains("All:")).and_then(|s| s.split_whitespace().next()).and_then(|s| s.parse().ok()).unwrap_or(0.0) }

#[cfg(test)]
mod tests {
    use super::*;
    const TALL: (f64, f64) = (1080.0, 1920.0);
    fn ids(system: &str, nodes: &[&str]) -> Vec<String> { let mut v: Vec<String> = candidates(system, &nodes.iter().map(|s| s.to_string()).collect::<Vec<_>>(), "good", TALL, 30.0).into_iter().map(|e| e.id).collect(); v.dedup(); v }
    #[test]
    fn every_system_has_its_chips_first_and_the_processor_last() {
        assert_eq!(ids("linux", &["/dev/dri/renderD128"]), ["nvenc", "vaapi", "v4l2", "processor"]);
        assert_eq!(ids("windows", &[]), ["nvenc", "qsv", "amf", "mf", "processor"]);
        assert_eq!(ids("macos", &[]), ["videotoolbox", "processor"]);
        assert_eq!(ids("another", &[]), ["nvenc", "processor"]);
    }
    #[test]
    fn a_better_quality_asks_for_more() {
        let value = |q: &str, id: &str, key: &str| { let all = candidates("linux", &["/dev/dri/renderD128".into()], q, TALL, 30.0); let e = all.iter().find(|e| e.id == id).unwrap(); let i = e.args.iter().position(|a| a == key).unwrap(); e.args[i + 1].parse::<f64>().unwrap() };
        for (id, key) in [("nvenc", "-cq"), ("vaapi", "-qp"), (PROCESSOR, "-crf")] { assert!(value("draft", id, key) > value("good", id, key) && value("good", id, key) > value("best", id, key), "{id}") }
        assert!(value("draft", "v4l2", "-b:v") < value("best", "v4l2", "-b:v"));
        assert_eq!(value("good", "v4l2", "-b:v"), 9_953_280.0);
    }
    #[test]
    fn the_command_opens_the_device_before_the_input_and_ends_with_the_file() {
        let e = candidates("linux", &["/dev/dri/renderD128".into()], "good", TALL, 30.0).remove(2);
        let a = e.arguments(&["-i".into(), "-".into()], "scale=2:2,", 30.0, Path::new("a.mp4")).join(" ");
        assert!(a.starts_with("-v error -y -vaapi_device /dev/dri/renderD128 -i - -vf scale=2:2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,format=nv12,hwupload -c:v h264_vaapi"), "{a}");
        assert!(a.ends_with("-color_range tv -g 60 a.mp4"), "{a}");
    }
    #[test]
    fn reads_how_alike_two_films_are() {
        assert_eq!(likeness("[Parsed_ssim_3 @ 0x1] SSIM Y:0.99 (20.1) U:0.98 (17.0) V:0.98 (17.2) All:0.987654 (19.1)"), 0.987654);
        assert_eq!(likeness("Conversion failed!"), 0.0);
    }
}
