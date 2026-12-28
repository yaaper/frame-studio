// Two ships. An accordion that says everything was calm, a tear, and under it a bell that is struck twice.
RM.music((m) => {
  m.title('Two ships').sound('warm')
  m.band({ acc: 'accordion', hp: 'harp', bell: { play: 'church-bells', level: -5 }, deep: 'double-bass', dark: { play: 'slow-strings', level: -2 }, vc: 'cello' })
  // A slow waltz, swaying like the ship.
  for (const [i, k] of ['D3', 'G2'].entries()) { m.note('hp', 0.1 + i * 1.38, 1.1, k, 58); m.chord('hp', 0.56 + i * 1.38, 0.4, i ? ['B3', 'D4'] : ['A3', 'F#4'], 42); m.chord('hp', 1.02 + i * 1.38, 0.4, i ? ['B3', 'G4'] : ['A3', 'D4'], 40) }
  m.line('acc', 0.1, 0.46, [[0, 1.8, 'F#4'], [2, 0.9, 'A4'], [3, 1.7, 'G4'], [5, 0.72, 'B4']], 58)
  // First pull, second pull: the tune holds its breath.
  m.note('acc', 2.86, 0.22, 'A4', 38); m.note('deep', 3.17, 0.4, 'C#2', 60, 0.002)
  // The whole sheet.
  m.run('vc', 3.55, 0.07, ['D4', 'C4', 'A#3', 'G#3', 'F#3', 'E3'], 66, 0.1)
  m.note('deep', 4.0, 2.7, 'D1', 88, 0.002); m.chord('dark', 4.0, 2.7, ['D2', 'A2', 'F3'], 58)
  m.note('bell', 4.45, 2.0, 'D4', 62, 0.002); m.note('bell', 5.35, 1.4, 'D4', 74, 0.002)
  m.line('vc', 4.9, 0.6, [[0, 1.6, 'F3'], [1.6, 1.3, 'E3']], 62)
  // Above, somebody still plays.
  m.note('acc', 6.0, 0.7, 'F#4', 26)
})
