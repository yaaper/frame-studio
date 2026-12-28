// A hundred years in seven seconds. One guitar walks through them, the weather has the strings, and at night it nearly stops.
RM.music((m) => {
  m.title('Still here').sound('warm')
  m.band({ gt: 'steel-guitar', str: 'slow-strings', low: 'double-bass', horn: 'english-horn', timp: 'timpani', snow: { play: 'celesta', level: -5 }, trem: { play: 'tremolo-strings', level: -4 }, ch: { play: 'choir-pad', level: -2 }, vc: 'cello' })
  // Year 1.
  const pick = (t, keys, v) => keys.forEach((k, i) => m.note('gt', t + i * 0.155, Math.min(0.9, 6.95 - t - i * 0.155), k, v + (i === 0 ? 10 : 0), 0.008))
  m.note('low', 0.03, 1.2, 'D2', 54); pick(0.03, ['D3', 'A3', 'D4', 'F#4', 'A4', 'F#4', 'D4', 'A3'], 56)
  // Children, washing, a kite.
  m.note('low', 1.25, 1.1, 'G1', 58); pick(1.25, ['G3', 'B3', 'D4', 'G4', 'B4', 'D5', 'B4', 'G4'], 62); m.line('horn', 1.3, 0.3, [[0, 1, 'B4'], [1, 1, 'D5'], [2, 1.7, 'A5']], 58)
  // The storm.
  m.chord('trem', 2.42, 0.95, ['D3', 'F3', 'Bb3'], 66); m.note('timp', 2.67, 0.7, 'D2', 92, 0.002); m.pulse('timp', 2.8, 3.2, 0.07, ['D2'], 46, 20); m.note('low', 2.5, 0.9, 'Bb1', 72)
  // Snow, and one of them on the bench.
  m.chord('str', 3.42, 1.05, ['G3', 'D4', 'F4'], 42); for (let i = 0; i < 6; i++) m.note('snow', 3.45 + i * 0.15, 0.7, ['D6', 'A5', 'F6', 'D6', 'G5', 'A5'][i], 44 - i * 2, 0.012); m.note('vc', 3.6, 0.95, 'A3', 52)
  // Night. The last light goes out.
  m.note('low', 4.42, 0.8, 'E1', 48); m.note('vc', 4.5, 0.42, 'G3', 46); m.note('gt', 4.88, 0.5, 'E4', 40, 0.002)
  // Morning.
  m.chord('str', 5.35, 1.6, ['D3', 'A3', 'F#4', 'A4'], 70); m.chord('ch', 5.4, 1.55, ['D4', 'F#4', 'A4'], 60); m.note('low', 5.55, 1.4, 'D2', 74); pick(5.55, ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5', 'A5'], 66); m.line('horn', 5.7, 0.3, [[0, 1, 'D5'], [1, 1, 'E5'], [2, 2, 'F#5']], 64)
})
