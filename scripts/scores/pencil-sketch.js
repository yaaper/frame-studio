// A drawing that thinks: a music box with a missing tooth, one viola.
RM.music((m) => {
  m.title('A line, and another')
  m.band({ box: 'music-box', vla: 'viola' })
  m.line('box', 0.1, 0.4, [[0, 1, 'E5'], [1, 1, 'G5'], [2, 1, 'B5'], [4, 1, 'A5'], [5, 1, 'F#5'], [8, 1, 'E5'], [9, 1, 'G5'], [11, 1, 'D5'], [13, 2, 'E5']], 60)
  m.line('vla', 1.3, 0.4, [[0, 3, 'E4'], [4, 2.5, 'D4'], [8, 4, 'B3']], 50)
})
