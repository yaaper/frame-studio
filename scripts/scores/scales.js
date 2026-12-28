// Every piece is one step down. At nine the band holds its breath, and at twelve the low strings sink.
RM.music((m) => {
  m.title('Nine against nine').sound('warm')
  m.band({ reed: 'harmonium', pluck: 'pizzicato', low: 'double-bass', ring: { play: 'drums-orchestra', level: -8 }, viola: 'viola' })
  m.chord('reed', 0.1, 1.95, ['D3', 'A3', 'F4'], 44)
  m.note('low', 0.1, 1.8, 'D2', 58)
  for (const [i, t] of [0.6, 0.9, 1.2, 1.5, 1.8, 2.1].entries()) { m.note('pluck', t, 0.2, ['A4', 'G4', 'F4', 'E4', 'D4', 'C#4'][i], 58 + i * 4, 0.002); m.note('ring', t, 0.2, 'triangle', 34 + i * 3, 0.002) }
  // Level.
  m.note('viola', 2.2, 1.65, 'A4', 46)
  for (const [i, t] of [3.95, 4.2, 4.45].entries()) { m.note('pluck', t, 0.2, ['C4', 'Bb3', 'A3'][i], 78 + i * 6, 0.002); m.note('ring', t, 0.2, 'triangle', 50, 0.002) }
  m.note('low', 4.7, 1.9, 'D1', 88, 0.002); m.chord('reed', 4.7, 1.9, ['D3', 'A3', 'D4', 'F#4'], 60, 0.002)
  m.line('viola', 5.1, 0.42, [[0, 1, 'F#4'], [1, 1, 'E4'], [2, 1.6, 'D4']], 48)
})
