// Tuesday's rag, very sure of itself. Then iron, four letters of lead, and the same tune on Wednesday.
RM.music((m) => {
  m.title('Late edition').sound('old')
  m.band({ pno: 'piano', tpt: 'muted-trumpet', dr: { play: 'drums', level: -4 }, bow: 'tremolo-strings', tuba: 'tuba' })
  const B = 0.24
  for (let i = 0; i < 4; i++) { m.note('pno', 0.08 + i * 2 * B, 0.18, ['F2', 'C2', 'F2', 'A1'][i], 80); m.chord('pno', 0.08 + (i * 2 + 1) * B, 0.12, ['A3', 'C4', 'F4'], 62) }
  m.line('pno', 0.08, B / 2, [[0, 1, 'C5'], [1, 2, 'A5'], [3, 1, 'C5'], [4, 2, 'A5'], [6, 1, 'G5'], [7, 1, 'F5'], [8, 1, 'D5'], [9, 2, 'F5'], [11, 1, 'A5'], [12, 3, 'C6']], 78)
  // The iron begins to sing at 1.95, breaks at 2.35 and is down at 2.9.
  m.chord('bow', 1.95, 0.95, ['E4', 'F4', 'B4'], 56, 0.002); m.note('pno', 1.95, 0.2, 'F5', 60, 0.002); m.note('pno', 2.15, 0.2, 'E5', 54, 0.002)
  m.run('pno', 2.4, 0.05, ['Bb4', 'A4', 'F4', 'Eb4', 'C4', 'A3', 'F3', 'Eb3', 'C3'], 78, 0.08); m.chord('pno', 2.9, 1.0, ['B1', 'C2', 'F#2'], 112, 0.001); m.note('dr', 2.9, 0.8, 'crash', 80, 0.001)
  // Out with four letters, in with four.
  for (const [i, t] of [4.28, 4.43, 4.58, 4.73].entries()) { m.note('dr', t, 0.08, 'block-low', 92 + i * 4, 0.001); m.note('pno', t, 0.1, ['C4', 'D4', 'Eb4', 'E4'][i], 60, 0.001) }
  // Wednesday: slower, and with a mute.
  m.note('tuba', 5.0, 0.4, 'F2', 78, 0.002); m.chord('pno', 5.0, 0.3, ['Ab3', 'C4', 'F4'], 62, 0.002); m.line('tpt', 5.0, 0.21, [[0, 1, 'C5'], [1, 1.6, 'Ab4'], [3.1, 1.4, 'Bb4'], [4.6, 1.2, 'G4'], [6, 3, 'F4']], 74)
  m.note('dr', 5.65, 0.08, 'block-high', 84, 0.001); m.note('tuba', 6.26, 0.6, 'F1', 76, 0.002); m.chord('pno', 6.26, 0.6, ['Ab3', 'C4', 'F4'], 58, 0.002)
})
