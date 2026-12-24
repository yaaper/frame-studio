// Words that hit: 112 beats a minute, one bass, one snare, and holes to hear them.
RM.music((m) => {
  m.title('Start badly').sound('clean')
  m.band({ bass: 'finger-bass', kit: 'drums', stab: { play: 'brass', level: -2 } })
  const q = 60 / 112
  for (const b of [0, 1.5, 2, 4, 5.5, 6, 8, 9.5, 10]) m.note('bass', b * q, q * 0.4, b % 4 === 2 ? 'G2' : b >= 8 ? 'C2' : 'E2', 92, 0.003)
  for (const b of [0, 2, 4, 6, 8, 10]) m.note('kit', b * q, 0.2, 'kick', 104, 0.003)
  for (const b of [1, 3, 5, 9]) m.note('kit', b * q, 0.2, 'snare', 96, 0.003)
  for (let i = 0; i < 20; i++) if (i % 7 !== 3) m.note('kit', i * q * 0.5, 0.05, 'hat', 54 + (i % 2) * 14, 0.003)
  m.chord('stab', 7 * q, 0.16, ['E4', 'G4', 'B4'], 100, 0.002); m.chord('stab', 11.5 * q, 0.5, ['E3', 'B3', 'E4'], 108, 0.002)
})
