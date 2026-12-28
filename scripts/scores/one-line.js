// Four dollars. A guitar that keeps walking, then runs.
RM.music((m) => {
  m.title('Four dollars').sound('clean')
  m.band({ gtr: 'muted-guitar', mar: 'marimba', bass: 'finger-bass', bell: 'glockenspiel' })
  m.pulse('gtr', 0.1, 3.0, 0.24, ['E3', 'B3', 'G3', 'B3'], 58, 70); m.note('bass', 0.1, 0.8, 'E2', 66); m.note('bass', 2.0, 0.8, 'C2', 70)
  m.pulse('mar', 3.0, 4.85, 0.12, ['E4', 'G4', 'A4', 'B4', 'D5', 'E5', 'G5'], 48, 92); m.pulse('bass', 3.0, 4.8, 0.24, ['C2', 'D2', 'E2', 'G2'], 66, 88)
  m.chord('gtr', 4.95, 1, ['E3', 'B3', 'E4', 'G#4'], 88, 0.002); m.note('bass', 4.95, 1.1, 'E2', 90, 0.002); m.note('bell', 5.2, 1, 'B6', 60)
})
