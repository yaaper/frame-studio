// Almost nothing. One cello in the dark, a breath, and a ship's bell from very far away.
RM.music((m) => {
  m.title('The light on the shore').sound('far')
  m.band({ vc: 'cello', low: 'double-bass', pad: { play: 'sweep-pad', level: -3 }, sh: 'shakuhachi', ch: 'choir', harp: 'harp', bell: { play: 'church-bells', level: -9 } })
  // It catches.
  m.note('low', 0.26, 1.7, 'A1', 62, 0.002); m.note('vc', 0.3, 0.9, 'E3', 58); m.note('vc', 1.2, 0.78, 'C3', 54)
  // A breath, and it is dark.
  m.note('sh', 1.98, 0.75, 'E4', 60, 0.002)
  // The smoke rises and looks for its shape.
  m.chord('pad', 2.4, 3.4, ['A3', 'E4'], 40)
  const up = ['A3', 'C4', 'E4', 'G4', 'A4', 'B4', 'C5', 'E5', 'G5', 'A5', 'B5', 'C6']; up.forEach((k, i) => m.note('harp', 2.6 + 1.85 * (i / 11) ** 0.75, 1.1, k, 34 + i * 2.4, 0.012))
  m.line('vc', 3.1, 0.45, [[0, 1, 'A3'], [1, 1, 'B3'], [2, 1.1, 'C4']], 56)
  // The ship.
  m.chord('ch', 4.45, 1.35, ['A3', 'C4', 'E4', 'A4'], 62); m.note('low', 4.45, 1.4, 'F1', 66, 0.002); m.note('vc', 4.45, 1.2, 'E4', 64); m.note('bell', 4.6, 1.8, 'A4', 50); m.note('bell', 5.0, 1.6, 'A4', 38)
  // The draught.
  m.note('sh', 5.6, 0.9, 'D4', 46); m.note('low', 5.85, 1.1, 'A1', 50); m.note('vc', 5.7, 1.2, 'A2', 46)
})
