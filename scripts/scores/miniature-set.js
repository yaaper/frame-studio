// Nothing was broken. A lock that ticks, a low bass, a brass chord when the hall lights up.
RM.music((m) => {
  m.title('His own key').sound('old')
  m.band({ tick: 'woodblock', bass: 'upright-bass', vib: 'vibraphone', low: 'trombone' })
  for (let i = 0; i < 8; i++) m.note('tick', 1.55 + i * 0.12, 0.05, i % 3 ? 'C6' : 'F6', 40 + i * 3)
  m.walk('bass', 0.1, 0.48, ['D2', 'F2', 'E2'], 70); m.note('bass', 2.6, 1.2, 'Bb1', 78)
  m.chord('vib', 2.75, 1.3, ['D4', 'F4', 'A4', 'E5'], 52)
  m.chord('low', 4.15, 0.5, ['D2', 'Ab2', 'C3'], 84, 0.002); m.note('bass', 4.15, 1.6, 'D2', 88, 0.002)
  m.note('vib', 5.2, 1.2, 'Ab5', 40)
})
