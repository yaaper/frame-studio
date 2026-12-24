// The last train: a cello alone on a platform, a harmonium far away.
RM.music((m) => {
  m.title('Last train').sound('far')
  m.band({ vc: 'cello', harm: { play: 'harmonium', level: -4 }, bell: { play: 'church-bells', level: -5 } })
  m.chord('harm', 0.1, 3.1, ['A2', 'E3'], 44); m.chord('harm', 3.3, 3, ['F2', 'C3'], 42)
  m.line('vc', 0.7, 0.5, [[0, 1.8, 'A3'], [2, 0.9, 'C4'], [3, 1.8, 'B3'], [6, 1.4, 'A3'], [7.6, 0.8, 'G3'], [8.6, 2.6, 'E3']], 66)
  m.note('bell', 3.3, 2, 'A3', 50)
})
