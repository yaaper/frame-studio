// One lamp, and then the others. A music box, a harp, a cello that comes home.
RM.music((m) => {
  m.title('One lamp')
  m.band({ harp: 'harp', box: 'celesta', vc: 'cello', cl: 'clarinet' })
  m.line('harp', 0.1, 0.4, [[0, 2, 'D3'], [1, 2, 'A3'], [2, 2, 'F#4'], [3, 1, 'E4'], [5, 2, 'B2'], [6, 2, 'F#3'], [7, 2, 'D4']], 56)
  m.line('cl', 0.5, 0.4, [[0, 1.5, 'A4'], [1.5, 0.5, 'B4'], [2, 1.5, 'F#4']], 48)
  for (const [i, t] of [2.05, 3.05, 3.75, 4.3].entries()) m.note('box', t, 1.4, ['D6', 'F#6', 'A6', 'D7'][i], 60 - i * 5, 0.002)
  m.note('vc', 3.05, 1.6, 'G3', 58); m.note('vc', 4.6, 1.9, 'D3', 60); m.chord('harp', 4.9, 1.5, ['D3', 'A3', 'D4', 'F#4'], 58)
})
