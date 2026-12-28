// Two metres short. A careful bass and brushes, a clarinet that is sure of itself, and a wrong note in red.
RM.music((m) => {
  m.title('Two metres short').sound('old')
  m.band({ bass: 'upright-bass', brush: { play: 'drums-brushes', level: -2 }, cl: 'clarinet', tr: 'muted-trumpet', piano: 'piano' })
  m.walk('bass', 0.1, 0.4, ['G1', 'Bb1', 'C2', 'Db2', 'D2', 'F2'], 76)
  m.pulse('brush', 0.1, 2.3, 0.2, ['sweep', 'tap', 'sweep', 'slap'], 44, 54)
  m.line('cl', 0.5, 0.4, [[0, 0.5, 'G3'], [0.5, 0.5, 'Bb3'], [1, 0.8, 'D4'], [2, 0.5, 'C4'], [2.5, 0.5, 'Bb3'], [3, 1, 'G3']], 60)
  // The stamp.
  m.note('brush', 2.42, 0.2, 'tom-low', 98, 0.001); m.chord('piano', 2.42, 0.4, ['G2', 'D3', 'Bb3'], 82, 0.002)
  // The red pencil: round, round, and through.
  m.note('tr', 2.95, 0.24, 'Db5', 62); m.note('tr', 3.2, 0.24, 'C5', 58); m.note('tr', 3.55, 0.6, 'F#4', 74, 0.002)
  for (const [i, t] of [3.95, 4.03, 4.12, 4.2].entries()) m.note('piano', t, 0.12, ['D5', 'Eb5', 'E5', 'F5'][i], 50 + i * 5)
  m.walk('bass', 4.78, 0.18, ['G1', 'A1', 'Bb1', 'C2'], 80)
  // Under the chair.
  m.chord('piano', 5.52, 0.7, ['G1', 'Db2', 'G2', 'C#4'], 92, 0.002); m.note('brush', 5.52, 0.1, 'kick', 90, 0.001); m.note('cl', 5.72, 0.12, 'F#5', 66); m.note('cl', 5.88, 0.12, 'G5', 58)
  m.note('bass', 6.3, 0.6, 'G1', 66); m.note('tr', 6.3, 0.6, 'Bb4', 44)
})
