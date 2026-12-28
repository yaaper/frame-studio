// Ten. A low string that does not move, a tick for the beam, one glass note for each echo. The tenth is wrong.
RM.music((m) => {
  m.title('Ten').sound('old')
  m.band({ low: 'double-bass', tick: 'woodblock', glass: 'vibraphone', pad: 'sweep-pad', high: 'tremolo-strings' })
  m.note('low', 0.05, 4.2, 'D1', 58); m.chord('pad', 0.05, 4.3, ['D3', 'A3'], 34)
  for (let i = 0; i < 11; i++) if (i !== 7) m.note('tick', 0.05 + i * 0.65, 0.05, i % 4 ? 'C6' : 'G6', i % 4 ? 30 : 42)
  // The beam meets one to five, then six to nine, twice.
  for (const round of [0, 2.6]) for (const [i, t] of [0.32, 0.51, 0.66, 0.85, 1.01, 2.09, 2.28, 2.43].entries()) if (t + round < 4.2) m.note('glass', t + round, 0.9, ['D5', 'E5', 'A5', 'D6', 'A5', 'E5', 'D5', 'A4'][i], 44, 0.002)
  m.note('glass', 4.4, 2.4, 'Ab5', 78, 0.002); m.note('low', 4.4, 2.5, 'Ab1', 84, 0.002)
  m.chord('high', 4.5, 2.4, ['D5', 'Eb5'], 38); m.note('low', 6.2, 0.75, 'D1', 74, 0.002)
})
