// A lighthouse keeper, a second cup. A clock, one low bass, a glass bell that asks.
RM.music((m) => {
  m.title('Who drinks with me').sound('old')
  m.band({ clock: 'woodblock', bass: 'upright-bass', bell: 'celesta', cello: 'cello' })
  for (const [i, t] of [0.3, 0.95, 1.6, 2.25, 4.75, 5.4].entries()) m.note('clock', t, 0.08, i % 2 ? 'E5' : 'F5', 52 - i * 3)
  m.note('bass', 0.3, 0.9, 'D2', 76); m.note('bass', 1.6, 0.5, 'F2', 64); m.note('bass', 2.1, 0.6, 'E2', 60)
  m.chord('cello', 2.35, 0.7, ['D3', 'Eb3'], 50)
  m.run('bell', 3.15, 0.05, ['A5', 'Bb5', 'E6'], 66, 1.4)
  m.note('bass', 4.75, 1.2, 'Bb1', 80); m.note('bell', 5.2, 1, 'D6', 46)
})
