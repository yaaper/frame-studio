//! Frames as plain pixels: making them smaller, measuring them, saving them.
use crate::fail::Res;
use std::path::Path;

/// Four bytes for each pixel: blue, green, red, and one that is not used.
#[derive(Clone)]
pub struct Picture { pub w: usize, pub h: usize, pub px: Vec<u8> }
impl Picture {
    pub fn cut(&self, h: usize) -> Picture { Picture { w: self.w, h: h.min(self.h), px: self.px[..self.w * h.min(self.h) * 4].to_vec() } }
    /// Every new pixel is the average of exactly the area it covers.
    pub fn shrink(&self, w: usize) -> Picture {
        let w = w.clamp(1, self.w);
        let h = (self.h * w).div_ceil(self.w).max(1).min(self.h);
        let spans = |from: usize, to: usize| -> Vec<Vec<(usize, f32)>> {
            let k = from as f32 / to as f32;
            (0..to).map(|i| { let (a, b) = (i as f32 * k, (i + 1) as f32 * k); (a as usize..(b.ceil() as usize).min(from)).map(|x| (x, (b.min(x as f32 + 1.0) - a.max(x as f32)).max(0.0) / k)).collect() }).collect()
        };
        let (cols, rows) = (spans(self.w, w), spans(self.h, h));
        let mut px = vec![0u8; w * h * 4];
        let mut line = vec![0f32; w * 3];
        for (y, row) in rows.iter().enumerate() {
            line.fill(0.0);
            for (sy, ky) in row {
                let src = &self.px[sy * self.w * 4..(sy + 1) * self.w * 4];
                for (x, col) in cols.iter().enumerate() { for (sx, kx) in col { let k = kx * ky; let p = &src[sx * 4..sx * 4 + 3]; let o = &mut line[x * 3..x * 3 + 3]; for c in 0..3 { o[c] += k * f32::from(p[c]) } } }
            }
            for x in 0..w { let o = (y * w + x) * 4; for c in 0..3 { px[o + c] = (line[x * 3 + c] + 0.5) as u8 } px[o + 3] = 255 }
        }
        Picture { w, h, px }
    }
    pub fn save_jpeg(&self, file: &Path, quality: u8) -> Res {
        let mut out = vec![];
        jpeg_encoder::Encoder::new(&mut out, quality).encode(&self.px, self.w as u16, self.h as u16, jpeg_encoder::ColorType::Bgra).map_err(|e| e.to_string())?;
        crate::files::write(file, out)
    }
    /// Whether the first `h` lines are as good as black, looked at in every eighth point.
    pub fn is_black(&self, h: usize) -> bool {
        let (mut dark, mut all) = (0u32, 0u32);
        for line in self.px.chunks_exact(self.w * 4).take(h).step_by(8) {
            for p in line.chunks_exact(4).step_by(8) { all += 1; dark += u32::from(u32::from(p[0]) * 11 + u32::from(p[1]) * 59 + u32::from(p[2]) * 30 < 2550) }
        }
        f64::from(dark) >= f64::from(all) * 0.995
    }
    /// A tiny grey copy, to tell whether a frame is empty and whether anything moves.
    pub fn grey(&self) -> Vec<f32> { self.shrink(48).px.chunks_exact(4).map(|p| f32::from(p[0]) * 0.11 + f32::from(p[1]) * 0.59 + f32::from(p[2]) * 0.3).collect() }
}
pub fn spread(a: &[f32]) -> f32 { let n = a.len() as f32; let m = a.iter().sum::<f32>() / n; (a.iter().map(|y| (y - m) * (y - m)).sum::<f32>() / n).sqrt() }
pub fn difference(a: &[f32], b: &[f32]) -> f32 { a.iter().zip(b).map(|(x, y)| (x - y).abs()).sum::<f32>() / a.len() as f32 }
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn averages_what_it_covers() {
        let p = Picture { w: 4, h: 2, px: [0u8, 100, 200, 100].iter().cycle().take(8).flat_map(|v| [*v, *v, *v, 255]).collect() };
        let s = p.shrink(2);
        assert_eq!((s.w, s.h, s.px[0], s.px[4]), (2, 1, 50, 150));
        assert!(spread(&p.grey()) > 10.0);
    }
    #[test]
    fn knows_a_black_picture_without_the_strip_under_it() {
        let mut p = Picture { w: 320, h: 96, px: [20u8, 20, 20, 255].repeat(320 * 80).into_iter().chain([255u8; 320 * 16 * 4]).collect() };
        assert!(p.is_black(80) && !p.is_black(96));
        p.px[320 * 4 * 16..320 * 4 * 24].fill(200);
        assert!(!p.is_black(80));
    }
}
