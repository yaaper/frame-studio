// Six years. One plucked string, the same for every pin; a harmonium that breathes in the dark; and at the end the tune is a girl's.
RM.music((m) => {
  m.title('Six years').sound('old')
  m.band({ str: 'muted-guitar', bass: 'fretless-bass', har: { play: 'harmonium', level: -5 }, low: 'tremolo-strings', hum: { play: 'whistle', level: -4 }, brush: 'drums-brushes' })
  m.chord('har', 0.05, 3.6, ['A2', 'E3'], 40)
  // The bag, the town, the photograph: each pin plucks the string once, and the bass walks on.
  m.note('str', 0.1, 0.7, 'A3', 74, 0.002); m.note('str', 0.48, 0.4, 'C4', 50); m.note('str', 0.86, 0.4, 'B3', 46)
  m.note('bass', 1.18, 0.9, 'A1', 74); m.run('str', 1.3, 0.14, ['E3', 'A3', 'C4', 'E4'], 48, 0.2)
  m.note('str', 2.1, 0.6, 'F4', 74, 0.002); m.note('bass', 2.1, 0.6, 'F1', 72); m.run('str', 2.44, 0.14, ['F3', 'A3', 'C4', 'D#4'], 50, 0.2)
  m.note('str', 3.1, 0.6, 'E4', 78, 0.002); m.note('bass', 3.1, 0.6, 'E1', 76)
  for (let i = 0; i < 8; i++) m.note('brush', 1.18 + i * 0.32, 0.2, i % 2 ? 'tap' : 'sweep', 34 + i * 2)
  // Back from the wall: all the strings at once.
  m.chord('low', 3.7, 1.25, ['E3', 'G#3', 'B3', 'D4'], 46); m.run('str', 3.75, 0.13, ['E3', 'G#3', 'B3', 'D4', 'E4', 'G#4', 'B4', 'D5'], 58, 0.3)
  // The photograph turns. Nothing. Then one breath and a whistle.
  m.note('brush', 5.1, 0.1, 'stick', 46)
  m.note('bass', 5.42, 1.3, 'A1', 84, 0.002); m.chord('har', 5.42, 1.3, ['A2', 'E3', 'C4'], 50, 0.002); m.line('hum', 5.5, 0.31, [[0, 0.9, 'E5'], [1, 0.8, 'C5'], [2, 1.9, 'A4']], 58); m.note('str', 5.92, 0.7, 'A3', 66, 0.002)
})
