// Every night at three. An electric piano that has been left running.
RM.music((m) => {
  m.title('Pump two').sound('old')
  m.band({ ep: 'electric-piano', pad: 'warm-pad', bass: 'fretless-bass' })
  m.chord('pad', 0, 3, ['F#2', 'C#3', 'A3'], 46); m.chord('pad', 3, 3.3, ['D2', 'A2', 'F#3'], 48)
  m.line('ep', 0.3, 0.44, [[0, 1.5, 'C#5'], [1.5, 1, 'A4'], [2.5, 1.5, 'E5'], [4.5, 2, 'G#4']], 54)
  m.note('bass', 3.0, 1.4, 'D2', 70)
  m.note('ep', 4.6, 1.6, 'F5', 62, 0.002); m.note('bass', 4.6, 1.5, 'C#2', 74, 0.002)
})
