// Four notes for four people. At the table there is a fifth one, and upstairs it finds its chord.
RM.music((m) => {
  m.title('Laid for five').sound('warm')
  m.band({ box: 'music-box', piz: 'pizzicato', glo: { play: 'glockenspiel', level: -4 }, fl: 'flute', harp: 'harp', str: 'slow-strings' })
  m.line('box', 0.12, 0.21, [[0, 1, 'C5'], [1, 1, 'E5'], [2, 1, 'G5'], [3, 2.4, 'A5'], [6, 1, 'C5'], [7, 1, 'E5'], [8, 1, 'G5'], [9, 2.4, 'F5']], 66)
  for (const [i, k] of ['C3', 'G2', 'F2', 'G2'].entries()) { m.note('piz', 0.12 + i * 0.63, 0.2, k, 64); m.chord('piz', 0.33 + i * 0.63, 0.12, ['E3', 'G3'], 44); m.chord('piz', 0.54 + i * 0.63, 0.12, ['E3', 'G3'], 44) }
  m.note('glo', 2.9, 0.9, 'B5', 74, 0.002); m.note('piz', 2.9, 0.3, 'E3', 60, 0.002)
  m.run('harp', 3.2, 0.105, ['C3', 'E3', 'G3', 'B3', 'C4', 'E4', 'G4', 'B4', 'C5', 'E5', 'G5', 'B5'], 52, 0.6)
  m.chord('str', 4.65, 2.1, ['C3', 'G3', 'E4', 'B4'], 58, 0.002); m.note('piz', 4.65, 0.4, 'C2', 86, 0.002)
  m.line('box', 5.0, 0.24, [[0, 1, 'C5'], [1, 1, 'E5'], [2, 1, 'G5'], [3, 1, 'A5'], [4, 3, 'B5']], 68); m.note('fl', 5.96, 0.8, 'B4', 46)
})
