// Five pins, five plucked notes, and one that opens.
RM.music((m) => {
  m.title('Five pins').sound('clean')
  m.band({ piz: 'pizzicato', mar: 'marimba', bsn: 'bassoon' })
  m.pulse('bsn', 0.1, 0.9, 0.4, ['C2', 'G2'], 56, 62)
  for (const [i, t] of [0.95, 1.12, 1.27, 1.42, 1.6].entries()) m.note('piz', t, 0.2, ['C4', 'D4', 'Eb4', 'G4', 'Bb4'][i], 70 + i * 4, 0.002)
  m.chord('mar', 2.75, 0.4, ['C4', 'Eb4', 'G4'], 60); m.note('mar', 3.35, 0.4, 'D5', 58)
  m.note('bsn', 4.4, 0.7, 'G2', 70); m.chord('mar', 5.2, 0.9, ['C4', 'E4', 'G4', 'C5'], 84, 0.002); m.note('piz', 5.2, 0.4, 'C3', 92, 0.002)
})
