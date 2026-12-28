// Before sunrise. The robin has the melody, on a piccolo, in three short phrases that never repeat. The band only holds the branch.
RM.music((m) => {
  m.title('Twelve past five').sound('clean')
  m.band({ bird: { play: 'piccolo', level: -4 }, harp: 'harp', strings: { play: 'slow-strings', level: -4 }, low: 'cello', oboe: 'oboe', drop: { play: 'celesta', level: -5 } })
  m.chord('strings', 0.05, 2.9, ['D3', 'A3', 'E4'], 44); m.note('low', 0.05, 2.7, 'D2', 52)
  // Outside, far away.
  for (const [t, k, l] of [[0.2, 'E7', 0.08], [0.31, 'C#7', 0.08], [0.42, 'F#7', 0.14], [0.95, 'D7', 0.07], [1.04, 'F#7', 0.07], [1.13, 'A6', 0.16]]) m.note('bird', t, l, k, 36, 0.002)
  // The twig, then the bird.
  m.run('harp', 1.45, 0.07, ['A3', 'D4', 'E4', 'F#4', 'A4', 'C#5'], 54, 0.9); m.note('drop', 1.85, 0.7, 'A6', 70, 0.002); m.run('harp', 1.87, 0.055, ['D4', 'F#4', 'A4', 'D5', 'E5', 'F#5', 'A5', 'D6'], 66, 0.5)
  m.chord('harp', 3.0, 1.4, ['G3', 'B3', 'D4', 'F#4'], 66, 0.002); m.note('low', 3.0, 1.9, 'G2', 66, 0.002); m.chord('strings', 3.0, 2.0, ['B3', 'F#4'], 42)
  // Three phrases, close.
  for (const [t, k, l] of [[3.3, 'B6', 0.08], [3.4, 'D7', 0.08], [3.5, 'F#7', 0.08], [3.6, 'E7', 0.07], [3.7, 'A7', 0.12], [3.95, 'F#6', 0.09], [4.05, 'A6', 0.07], [4.13, 'F#6', 0.12], [4.35, 'E7', 0.06], [4.43, 'F#7', 0.06], [4.51, 'E7', 0.06], [4.59, 'F#7', 0.06], [4.67, 'D7', 0.07], [4.77, 'B6', 0.16]]) m.note('bird', t, l, k, 78, 0.002)
  m.note('oboe', 3.85, 1.0, 'D5', 48)
  // Home, and the name stays.
  m.run('harp', 5.05, 0.075, ['A5', 'F#5', 'E5', 'D5', 'A4', 'F#4', 'E4', 'D4'], 58, 0.4); m.note('drop', 5.72, 0.7, 'D6', 74, 0.002)
  m.chord('harp', 6.04, 0.9, ['D3', 'A3', 'F#4', 'D5'], 70, 0.002); m.note('low', 6.04, 0.95, 'D2', 68, 0.002); m.chord('strings', 6.04, 0.95, ['A3', 'F#4'], 46); m.note('oboe', 6.04, 0.9, 'A4', 50)
})
