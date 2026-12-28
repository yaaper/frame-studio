// Five ships. A guitar and a skin drum go out together, then a rest, and one recorder comes home.
RM.music((m) => {
  m.title('Five ships')
  m.band({ gtr: 'nylon-guitar', drum: 'tom', rec: 'recorder', vdg: 'viola', low: 'cello' })
  m.line('gtr', 0.1, 0.36, [[0, 1, 'D3', 72], [0.5, 0.5, 'A3'], [1, 0.5, 'D4'], [1.5, 0.5, 'F4'], [2, 1, 'C3', 68], [2.5, 0.5, 'G3'], [3, 0.5, 'C4'], [3.5, 0.5, 'E4'], [4, 1, 'Bb2', 72], [4.5, 0.5, 'F3'], [5, 0.5, 'Bb3'], [5.5, 0.5, 'D4'], [6, 1, 'A2', 76], [6.5, 0.5, 'E3'], [7, 0.5, 'A3'], [7.5, 0.5, 'C#4']], 60)
  for (const [i, t] of [0.1, 0.46, 0.82, 1.54, 1.9, 2.26, 2.62].entries()) m.note('drum', t, 0.3, i % 3 ? 'A2' : 'D2', 50 + i * 5)
  m.line('vdg', 0.82, 0.36, [[0, 1.5, 'A4'], [1.5, 0.5, 'G4'], [2, 1, 'F4'], [3, 1, 'D4'], [4, 1.6, 'E4']], 54)
  // The hull breaks, and the picture is empty.
  m.note('low', 3.1, 0.9, 'A1', 82, 0.002); m.note('drum', 3.1, 0.6, 'D2', 96, 0.002)
  m.line('rec', 4.1, 0.38, [[0, 1, 'D5'], [1, 0.5, 'E5'], [1.5, 0.5, 'F5'], [2, 1, 'E5'], [3, 0.5, 'D5'], [3.5, 0.5, 'C#5'], [4, 1.5, 'D5']], 62)
  m.chord('gtr', 4.86, 0.7, ['Bb2', 'F3', 'D4'], 48); m.chord('gtr', 5.62, 1.1, ['D3', 'A3', 'D4', 'F#4'], 58, 0.002); m.note('low', 5.62, 1.1, 'D2', 60)
})
