// Small feet. A kalimba for every step, and a tuba for what hangs above them.
RM.music((m) => {
  m.title('Small feet').sound('warm')
  m.band({ kal: 'kalimba', pad: 'choir-pad', tuba: 'tuba', horn: 'french-horn', bas: 'fretless-bass', pan: 'pan-flute' })
  // One note when a foot sets down: every 0.44 seconds, left and right.
  const tune = ['E4', 'B4', 'G4', 'D5', 'A4', 'E5', 'G4', 'B4', 'E4', 'B4', 'G4', 'D5', 'A4', 'E5', 'B4']
  tune.forEach((k, i) => { const t = 0.117 + i * 0.44; if (t < 6.6) { m.note('kal', t, 0.5, k, t < 3.5 ? 66 : 50, 0.002); if (i % 2) m.note('kal', t + 0.22, 0.3, 'E5', 34) } })
  m.chord('pad', 0.1, 3.4, ['E3', 'B3', 'G4'], 40); m.note('bas', 0.12, 1.6, 'E2', 58); m.note('bas', 1.88, 1.5, 'C2', 60)
  m.line('pan', 2.4, 0.44, [[0, 1, 'G4'], [1, 1, 'A4'], [2, 1.2, 'B4']], 40)
  // The load comes into the picture, larger and larger.
  m.run('horn', 3.7, 0.22, ['E3', 'B3', 'E4'], 58, 0.5)
  m.note('tuba', 4.5, 2.3, 'E1', 88, 0.003); m.chord('horn', 4.5, 2.2, ['E3', 'B3', 'G#4'], 66); m.chord('pad', 4.5, 2.3, ['E3', 'G#3', 'B3', 'F#4'], 56); m.note('tuba', 5.65, 1.1, 'B1', 62)
})
