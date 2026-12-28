// The flight of Mr. Pell. A small wind machine that huffs, four proud metres, a cough, a pond, and a cow.
RM.music((m) => {
  m.title('Four metres').sound('old')
  m.band({ box: 'harmonium', bn: 'bassoon', pic: { play: 'piccolo', level: -3 }, piz: 'pizzicato', dr: { play: 'drums-orchestra', level: -5 }, tim: 'timpani' })
  // The engine: it gets faster until the wheels leave the grass at 1.35.
  let t = 0.08; for (let i = 0; t < 2.95; i++) { m.note('bn', t, 0.1, i % 2 ? 'G2' : 'C2', 70 + Math.min(20, i * 2), 0.003); m.chord('box', t + 0.09, 0.08, i % 2 ? ['F3', 'B3', 'D4'] : ['E3', 'G3', 'C4'], 58, 0.003); t += Math.max(0.17, 0.3 - i * 0.02) }
  m.run('pic', 1.35, 0.085, ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'], 70, 0.09)
  m.line('pic', 2.05, 0.17, [[0, 1, 'E6'], [1, 1, 'D6'], [2, 1, 'E6'], [3, 2, 'G6']], 74)
  // Three coughs, a fall, the water.
  for (const [i, at] of [3.0, 3.13, 3.3].entries()) m.note('bn', at, 0.07, ['C2', 'B1', 'Bb1'][i], 84 - i * 10, 0.002)
  m.run('pic', 3.36, 0.042, ['G6', 'F6', 'E6', 'D6', 'C6', 'B5', 'A5', 'G5', 'F5'], 70, 0.06)
  m.note('tim', 3.75, 0.7, 'C2', 106, 0.001); m.note('dr', 3.75, 0.9, 'crash', 78, 0.001)
  // He comes up. The hat comes down. The cow has the last word.
  m.run('piz', 4.75, 0.09, ['G3', 'C4', 'E4'], 62, 0.2); m.note('dr', 5.35, 0.5, 'triangle', 66, 0.001)
  m.note('bn', 5.85, 0.75, 'F2', 74, 0.002); m.chord('box', 6.62, 0.36, ['C3', 'E3', 'G3', 'C4'], 60, 0.002); m.note('piz', 6.62, 0.3, 'C3', 78, 0.002)
})
