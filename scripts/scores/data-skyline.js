// Five dry notes, then floor after floor. The roof of July is the highest note, and the rain falls down from it.
RM.music((m) => {
  m.title('Four months of rain').sound('far')
  m.band({ kal: 'kalimba', bass: 'fretless-bass', harp: 'harp', horn: 'french-horn', drum: 'timpani', air: 'choir-pad' })
  m.chord('air', 0.1, 2.2, ['D3', 'A3'], 34)
  for (let i = 0; i < 5; i++) m.note('kal', 0.7 + i * 0.13, 0.3, ['D5', 'D5', 'C5', 'C5', 'F5'][i], 44 + i * 3)
  m.note('bass', 0.1, 1.9, 'D2', 60)
  // June, then July: the same climb, begun higher.
  m.run('harp', 2.35, 0.075, ['D3', 'F3', 'A3', 'C4', 'D4', 'F4', 'A4', 'C5', 'D5', 'F5', 'A5', 'C6'], 58, 0.4)
  m.note('bass', 2.35, 0.8, 'Bb1', 72); m.note('drum', 3.2, 1.2, 'D2', 74); m.note('drum', 3.28, 1, 'D2', 50)
  m.run('harp', 3.35, 0.08, ['F3', 'A3', 'C4', 'E4', 'F4', 'A4', 'C5', 'E5', 'F5', 'A5', 'C6', 'E6', 'F6', 'A6', 'C7'], 66, 0.4)
  m.note('bass', 3.3, 1.2, 'F1', 78)
  m.chord('horn', 4.62, 1.9, ['F3', 'C4', 'A4'], 80, 0.002); m.note('drum', 4.62, 1.2, 'F2', 96, 0.002); m.note('bass', 4.62, 1.9, 'F1', 84, 0.002)
  m.run('kal', 4.95, 0.13, ['A5', 'F5', 'C5', 'E5', 'C5', 'A4', 'F4', 'A4', 'E5', 'C5'], 46, 0.3)
})
