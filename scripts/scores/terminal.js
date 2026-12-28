// Four thousand and eighteen days. The hum of a room nobody was in, a few electric keys, and a horn over the water.
RM.music((m) => {
  m.title('North light').sound('warm')
  m.band({ hum: { play: 'warm-pad', level: -3 }, key: 'electric-piano', horn: 'french-horn', sea: { play: 'sweep-pad', level: -6 }, sub: 'double-bass' })
  m.chord('hum', 0.05, 3.5, ['E2', 'B2'], 38); m.chord('sea', 0.4, 3.0, ['E4', 'B4'], 24)
  // The question goes up and is left there.
  for (const [t, k, v] of [[0.14, 'E4', 46], [0.86, 'G4', 50], [1.27, 'A4', 48], [1.86, 'B4', 58]]) m.note('key', t, 0.8, k, v, 0.004)
  // It wakes, stops at two thirds, and wakes on.
  m.run('key', 2.22, 0.09, ['E3', 'B3', 'E4', 'F#4'], 38, 0.2); m.run('key', 3.0, 0.07, ['G4', 'B4', 'D5'], 40, 0.3)
  // Yes.
  m.note('key', 3.72, 0.9, 'E4', 66, 0.002); m.note('key', 3.92, 0.9, 'B4', 56); m.note('sub', 3.72, 0.8, 'E2', 58)
  m.line('key', 4.62, 0.17, [[0, 1, 'C5'], [1, 1, 'B4'], [2, 1, 'G4'], [3, 1.6, 'A4']], 54)
  // The lamp.
  m.note('horn', 5.45, 1.5, 'E2', 92, 0.002); m.note('horn', 5.45, 1.5, 'B2', 78, 0.002); m.note('sub', 5.45, 1.5, 'E1', 84, 0.002); m.chord('hum', 5.45, 1.5, ['G3', 'B3', 'E4', 'F#4'], 62); m.note('key', 6.1, 0.85, 'G#5', 40); m.note('key', 6.35, 0.6, 'B5', 34)
})
