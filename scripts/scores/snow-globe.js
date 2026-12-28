// A music box that nearly stops, one shake, and the same tune with somebody beside it.
RM.music((m) => {
  m.title('One winter in a glass').sound('old')
  m.band({ box: 'music-box', cel: 'celesta', harp: 'harp', str: 'slow-strings', low: 'cello' })
  m.line('box', 0.1, 0.3, [[0, 1, 'E5'], [1, 1, 'G5'], [2, 1, 'B5'], [3, 2, 'A5'], [5, 1, 'G5'], [6, 1.4, 'E5'], [7.5, 1.4, 'D5'], [9.1, 1.8, 'B4']], 56)
  m.note('low', 0.1, 1.5, 'E2', 46); m.note('low', 1.7, 1.6, 'C2', 48)
  // The shake.
  m.run('harp', 3.55, 0.05, ['B3', 'D4', 'E4', 'G4', 'A4', 'B4', 'D5', 'E5', 'G5', 'A5', 'B5', 'D6'], 66, 0.4)
  m.run('cel', 4.1, 0.07, ['E6', 'B5', 'G5', 'D6', 'A5', 'E5'], 50, 0.3)
  m.note('low', 4.62, 0.5, 'D2', 70, 0.002)
  // The window is lit.
  m.chord('str', 5.0, 1.7, ['G3', 'D4', 'B4'], 58, 0.004); m.note('low', 5.0, 1.7, 'G2', 62)
  m.line('box', 5.0, 0.26, [[0, 1, 'G5'], [1, 1, 'B5'], [2, 1, 'D6'], [3, 3, 'B5']], 64); m.line('cel', 5.13, 0.26, [[0, 1, 'B4'], [1, 1, 'D5'], [2, 1, 'G5'], [3, 2.6, 'G5']], 44)
})
