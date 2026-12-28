// It was only the wind. Glass that breathes, one bang, and a bass that follows the heart in the picture, beat for beat.
RM.music((m) => {
  m.title('Only the wind').sound('clean')
  m.band({ pad: 'warm-pad', heart: 'double-bass', harp: 'harp', str: 'tremolo-strings', fl: 'flute', tim: 'timpani' })
  const BANG = 1.45
  m.chord('pad', 0.1, 1.35, ['F3', 'C4', 'A4'], 44); m.note('harp', 0.5, 0.9, 'C5', 46); m.note('harp', 0.95, 0.5, 'A4', 42)
  // The same sum as in the scene: slow, then twice as fast within half a second.
  const beats = (t) => { const k = Math.min(Math.max(0, t - 1.8), 0.6); return 1.1 * t + (k * k) / 1.2 + Math.max(0, t - 2.4) }
  let last = -1; for (let t = 0.1; t < 6.8; t += 0.005) { const n = Math.floor(beats(t) - 0.12); if (n > last) { if (last >= -1 && t > 0.12) { m.note('heart', t, 0.14, 'F1', t < 2 ? 52 : t < 5 ? 82 : 70, 0.002); m.note('heart', t + (t < 2 ? 0.24 : 0.13), 0.1, 'C2', t < 2 ? 38 : 58, 0.002) } last = n } }
  m.note('tim', BANG, 0.9, 'C2', 104, 0.001); m.chord('str', BANG, 0.8, ['B3', 'C4', 'F#4'], 82, 0.002)
  m.run('harp', 1.62, 0.045, ['F5', 'E5', 'C5', 'B4', 'G4', 'E4', 'C4', 'B3'], 62, 0.25)
  m.chord('str', 2.3, 2.3, ['Ab3', 'C4', 'F4'], 56)
  m.note('harp', 2.3, 0.7, 'F4', 60); m.run('harp', 2.95, 0.07, ['Ab4', 'C5', 'Eb5', 'G5', 'Bb5'], 56, 0.7); m.note('harp', 3.7, 0.9, 'Db3', 60)
  // Nobody was there. The strings know, the bass does not.
  m.chord('pad', 4.7, 2.1, ['F3', 'C4', 'A4'], 50); m.line('fl', 4.8, 0.42, [[0, 1, 'C5'], [1, 1, 'A4'], [2, 2.4, 'F4']], 50)
})
