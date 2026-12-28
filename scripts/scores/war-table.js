// Over the mountains. A skin drum, a low string, an oboe from the south.
RM.music((m) => {
  m.title('Over the Alps')
  m.band({ drum: 'taiko', cello: 'double-bass', oboe: 'oboe', horn: 'french-horn' })
  for (const [i, t] of [0.2, 0.75, 1.0, 1.75, 2.3, 2.55, 3.3, 3.85, 4.1].entries()) m.note('drum', t, 0.4, i % 3 ? 'D3' : 'D2', 60 + i * 4)
  m.note('cello', 0.2, 1.4, 'D2', 60); m.note('cello', 1.75, 1.4, 'F2', 64); m.note('cello', 3.3, 1.5, 'G2', 72)
  m.line('oboe', 1.0, 0.5, [[0, 1, 'A4'], [1, 0.5, 'Bb4'], [1.5, 0.5, 'C#5'], [2, 1.5, 'D5'], [4, 1, 'F5'], [5, 1.5, 'E5']], 60)
  m.chord('horn', 5.0, 1.3, ['D3', 'A3'], 84, 0.002); m.note('drum', 5.0, 0.9, 'D2', 110, 0.002)
})
