// A room full of steps. Every line between two people is one plucked note, and two of them find the same one.
RM.music((m) => {
  m.title('Two of twenty-three').sound('clean')
  m.band({ koto: 'koto', kal: 'kalimba', sh: { play: 'drums', level: -6 }, cl: 'clarinet', bass: 'fretless-bass', ch: { play: 'choir', level: -4 } })
  // They stand, then they walk: many small feet.
  m.note('bass', 0.05, 1.2, 'A1', 66); m.chord('kal', 0.05, 0.6, ['A4', 'E5'], 56)
  m.pulse('sh', 0.6, 1.85, 0.075, ['shaker', 'tap', 'shaker', 'sweep'], 30, 58)
  m.line('cl', 0.6, 0.31, [[0, 1, 'E4'], [1, 1, 'G4'], [2, 1, 'A4'], [3, 1, 'C5']], 58)
  // The lines, one person after the other, quicker and quicker.
  const scale = ['A3', 'C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5']
  for (let i = 1; i < 23; i++) { const t = 1.95 + 1.1 * ((i * (i - 1)) / 2 / 253); m.note('koto', t, 0.2, scale[(i * 3) % 11], 50 + i * 1.6, 0.003) }
  m.pulse('bass', 1.95, 3.1, 0.29, ['A1', 'A1', 'C2', 'D2'], 60, 76)
  // The same day.
  m.chord('kal', 3.35, 0.9, ['E5', 'E6'], 92, 0.002); m.chord('ch', 3.35, 0.95, ['A3', 'C#4', 'E4'], 74, 0.002); m.note('bass', 3.35, 0.8, 'A1', 88, 0.002)
  // Back, and one room after the other answers.
  m.line('cl', 4.15, 0.2, [[0, 1, 'E5'], [1, 1, 'D5'], [2, 1, 'B4'], [3, 1, 'A4']], 54)
  const bells = ['E5', 'A5', 'C#6', 'E6', 'B5', 'F#5', 'A5', 'C#6']
  for (let i = 0; i < 16; i++) m.note('kal', 4.82 + 0.95 * (i / 15) ** 0.8, 0.3, bells[(i * 3) % 8], 48 + i * 2.4, 0.006)
  m.pulse('sh', 4.8, 5.8, 0.075, ['shaker', 'tap'], 28, 52)
  m.chord('ch', 5.85, 1.1, ['A3', 'E4', 'A4', 'C#5'], 72, 0.002); m.note('bass', 5.85, 1.1, 'A1', 84, 0.002); m.chord('koto', 5.85, 1, ['A3', 'E4', 'C#5'], 66, 0.004)
})
