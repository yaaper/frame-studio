// For weeks almost nothing happens. Then the board runs out of room.
RM.music((m) => {
  m.title('It adds up').sound('clean')
  m.band({ piz: 'pizzicato', bsn: 'bassoon', tim: 'timpani', glk: 'glockenspiel' })
  for (const [i, t] of [0.2, 1.1, 1.9, 2.55].entries()) m.note('piz', t, 0.2, ['C3', 'C3', 'D3', 'E3'][i], 58 + i * 5)
  m.pulse('piz', 3.1, 5.3, 0.17, ['F3', 'A3', 'C4', 'D4', 'F4'], 56, 98); m.pulse('bsn', 3.1, 5.3, 0.34, ['F2', 'G2', 'A2', 'Bb2', 'C3', 'D3'], 60, 92)
  m.note('tim', 5.45, 0.9, 'F2', 104, 0.002); m.chord('piz', 5.45, 0.3, ['F3', 'A3', 'C4', 'F4'], 100, 0.002); m.note('glk', 5.75, 0.7, 'F6', 66)
})
