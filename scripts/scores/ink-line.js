// One small kindness: a guitar, a clarinet that waits its turn.
RM.music((m) => {
  m.title('Take mine')
  m.band({ gtr: 'nylon-guitar', cl: 'clarinet' })
  m.line('gtr', 0.15, 0.42, [[0, 2, 'A2'], [0.5, 1.5, 'E3'], [1, 1.5, 'C4'], [1.5, 1, 'B3'], [2, 1.5, 'E4'], [4, 2, 'F2'], [4.5, 1.5, 'C3'], [5, 1.5, 'A3'], [5.5, 1, 'E4'], [8, 2.5, 'G2'], [8.5, 2, 'D3'], [9, 2, 'B3'], [10, 2, 'E4']], 62)
  m.line('cl', 1.95, 0.42, [[0, 0.9, 'E5'], [1, 0.4, 'D5'], [1.5, 1.6, 'C5'], [4.5, 0.8, 'B4'], [5.5, 1.6, 'G4']], 58)
})
