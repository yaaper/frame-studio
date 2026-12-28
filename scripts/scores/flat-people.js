// The music that a lift plays, for eleven years, to two people who do not listen. Then it stops too, and somebody starts again, softly.
RM.music((m) => {
  m.title('Between six and seven')
  m.band({ gtr: 'nylon-guitar', fl: 'flute', bass: 'fretless-bass', kit: { play: 'drums', level: -7 }, ep: 'electric-piano', cl: 'clarinet', low: { play: 'warm-pad', level: -5 } })
  // A bossa from a small speaker. Every floor is a click of the wheel.
  const chords = [['E4', 'G4', 'B4', 'D5'], ['E4', 'G4', 'Bb4', 'C#5'], ['D4', 'F4', 'A4', 'C5'], ['D4', 'F4', 'G4', 'B4']]
  for (let i = 0; i < 4; i++) { const t = 0.05 + i * 0.9; m.note('bass', t, 0.4, ['C2', 'A1', 'D2', 'G1'][i], 74); if (t + 0.68 < 3.5) m.note('bass', t + 0.68, 0.2, ['G2', 'E2', 'A2', 'D2'][i], 64)
    for (const k of [0, 0.34, 0.68]) if (t + k < 3.5) m.chord('gtr', t + k, 0.2, chords[i], 58 - k * 12) }
  m.pulse('kit', 0.05, 3.5, 0.1125, ['shaker', 'shaker', 'shaker', 'claves', 'shaker', 'shaker', 'claves', 'shaker'], 34, 40)
  m.line('fl', 0.28, 0.225, [[0, 1.6, 'G5'], [2, 0.8, 'E5'], [3, 2.4, 'B5'], [6, 0.8, 'A5'], [7, 1.4, 'G5'], [9, 0.8, 'F5'], [10, 2.4, 'A5']], 62, 0.56)
  // Steel on steel. The tune falls over, the light goes.
  m.note('kit', 3.55, 0.8, 'crash', 60, 0.002); m.note('kit', 3.55, 0.3, 'tom-low', 104, 0.002); m.note('bass', 3.55, 0.7, 'E1', 96, 0.002); m.run('fl', 3.6, 0.07, ['G5', 'F#5', 'F5', 'E5', 'D#5'], 50, 0.08)
  m.note('kit', 3.97, 0.05, 'block-low', 60, 0.002); m.note('low', 4.05, 1, 'C3', 46); m.note('low', 4.05, 1, 'F#3', 34)
  // One lamp. The same tune, slower, and now there are two who play it.
  m.note('kit', 5.05, 0.05, 'tap', 92, 0.002); m.chord('ep', 5.05, 1.5, ['C3', 'G3', 'E4', 'B4'], 66, 0.002)
  m.line('cl', 5.3, 0.3, [[0, 0.9, 'G4'], [1, 0.8, 'E4'], [2, 2.2, 'B4']], 60); m.line('fl', 5.6, 0.3, [[0, 0.8, 'G4'], [1, 2.2, 'D5']], 54); m.note('bass', 5.9, 0.7, 'C2', 60)
})
