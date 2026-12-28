// Ten blocks land, ten blocks find their place.
RM.music((m) => {
  m.title('All set').sound('clean')
  m.band({ mar: 'marimba', kal: 'kalimba', bass: 'finger-bass', ep: 'electric-piano' })
  for (let i = 0; i < 10; i++) m.note('kal', 0.25 + i * 0.06, 0.3, ['G4', 'B4', 'D5', 'A4', 'E5', 'F#4', 'B4', 'D5', 'G5', 'A5'][i], 62)
  m.note('bass', 1.4, 0.8, 'E2', 72); m.chord('ep', 1.4, 1, ['G3', 'B3', 'D4', 'F#4'], 56)
  for (let i = 0; i < 10; i++) m.note('mar', 2.85 + i * 0.15, 0.2, ['G4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'G5', 'A5', 'B5', 'D6'][i], 56 + i * 3, 0.002)
  m.note('bass', 2.85, 0.7, 'C2', 72); m.note('bass', 3.6, 0.7, 'D2', 74); m.note('bass', 4.5, 1.6, 'G1', 80, 0.002); m.chord('ep', 4.5, 1.7, ['B3', 'D4', 'F#4', 'G4'], 66, 0.002)
})
