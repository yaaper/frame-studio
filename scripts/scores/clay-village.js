// A dry well, one drop, and then the whole village. Kalimba on the way down, an ocarina when the water comes.
RM.music((m) => {
  m.title('Ada asks the well').sound('warm')
  m.band({ kal: 'kalimba', guitar: 'nylon-guitar', bass: 'upright-bass', oca: 'ocarina', shake: 'drums' })
  m.line('kal', 0.1, 0.27, [[0, 1, 'A4'], [1, 1, 'F4'], [2, 1, 'E4'], [3, 1, 'D4'], [4, 1, 'A3']], 58)
  m.note('bass', 1.45, 0.6, 'D2', 82, 0.002)
  // Nothing. Then something answers from below.
  m.note('kal', 2.6, 0.7, 'A5', 78, 0.002); m.note('kal', 2.72, 0.6, 'D6', 60)
  m.run('guitar', 2.95, 0.125, ['D3', 'F#3', 'A3', 'D4', 'E4', 'F#4', 'A4', 'B4'], 60, 0.3)
  for (let i = 0; i < 11; i++) m.note('shake', 4.05 + i * 0.21, 0.05, 'shaker', i % 2 ? 34 : 50)
  m.chord('guitar', 4.05, 0.8, ['D3', 'A3', 'D4', 'F#4'], 72, 0.004); m.chord('guitar', 4.9, 0.8, ['G3', 'B3', 'D4', 'G4'], 66); m.chord('guitar', 5.75, 0.8, ['D3', 'A3', 'D4', 'F#4'], 64)
  m.walk('bass', 4.05, 0.425, ['D2', 'A2', 'G2', 'D2', 'D2'], 76)
  m.line('oca', 4.1, 0.21, [[0, 1, 'F#5'], [1, 1, 'A5'], [2, 2, 'D6'], [4, 1, 'B5'], [5, 1, 'A5'], [6, 1, 'G5'], [7, 1, 'F#5'], [8, 3, 'A5']], 66)
})
