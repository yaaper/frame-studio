// One sentence, and what it cost. An english horn that speaks in his rhythm, a bass that knows better, and one wrong note for the ear.
RM.music((m) => {
  m.title('I never saw that man').sound('far')
  m.band({ horn: 'english-horn', bass: 'double-bass', vib: { play: 'vibraphone', level: -3 }, viola: 'viola', tick: { play: 'drums-brushes', level: -8 } })
  m.note('bass', 0.1, 0.8, 'D2', 54)
  // The sentence, syllable by syllable.
  m.line('horn', 0.95, 0.27, [[0, 0.8, 'A4'], [0.5, 0.9, 'D5', 72], [1.9, 0.8, 'C5'], [2.5, 0.8, 'Bb4'], [3, 0.9, 'A4'], [4, 1.6, 'F4', 66]], 64)
  for (const [i, t] of [0.95, 1.46, 2.02].entries()) m.note('bass', t, 0.35, ['D2', 'F2', 'A1'][i], 62)
  // Nobody says anything. Somebody counts.
  for (const t of [2.65, 3.0, 3.35]) m.note('tick', t, 0.1, 'tap', 46, 0.002)
  m.line('viola', 3.4, 0.4, [[0, 1, 'F4'], [1, 1, 'E4'], [2, 0.5, 'Eb4']], 48)
  // The red: two notes that lie too close together, and spread.
  m.note('vib', 4.4, 2.0, 'D5', 62, 0.002); m.note('vib', 4.52, 1.9, 'Eb5', 56, 0.002); m.run('vib', 4.9, 0.21, ['A5', 'Bb5', 'D6'], 40, 1.2)
  m.note('bass', 4.4, 1.9, 'D1', 70, 0.002); m.note('viola', 5.0, 1.4, 'F#4', 42)
})
