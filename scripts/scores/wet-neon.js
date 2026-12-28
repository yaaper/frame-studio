// A muted guitar that never stops for breath, a second engine that comes up from below, and a bicycle bell that ends the fear.
RM.music((m) => {
  m.title('It wants something').sound('clean')
  m.band({ run: 'muted-guitar', bass: 'finger-bass', air: 'sweep-pad', kit: { play: 'drums', level: -2 }, other: { play: 'tuba', level: -3 }, bell: { play: 'glockenspiel', level: -2 }, ep: 'electric-piano' })
  const e = 0.1172 // 128 beats a minute, four to the beat
  const bar = (at, ks, v) => ks.forEach((k, i) => k && m.note('run', at + i * e, 0.09, k, v + (i % 4 ? 0 : 12), 0.002))
  m.chord('air', 0, 2.3, ['E3', 'B3'], 44)
  bar(0.02, ['E3', null, 'E3', 'G3', 'E3', null], 66)
  // The parcel falls: one hole in the beat, and nobody hears it but us.
  m.note('kit', 0.75, 0.2, 'tom-low', 84, 0.002); m.note('kit', 1.26, 0.1, 'stick', 60, 0.002)
  bar(0.96, ['E3', 'E3', 'G3', 'E3', 'B3', 'E3', 'A3', 'E3', 'E3', 'E3', 'G3', 'E3', 'D4'], 68)
  for (let i = 0; i < 9; i++) m.note('kit', 0.96 + i * e * 4, 0.1, 'kick', 80 + i * 2, 0.002)
  // The light: a second engine, a semitone against the first.
  m.pulse('other', 1.6, 4.5, 0.2344, ['E1', 'E1', 'F1', 'E1'], 38, 96)
  bar(2.49, ['E3', 'G3', 'B3', 'E4', 'E3', 'G3', 'B3', 'D4', 'F3', 'A3', 'C4', 'E4', 'F3', 'A3', 'C4', 'F4', 'F#3', 'A3', 'C4', 'E4'], 78)
  m.walk('bass', 2.49, e * 4, ['E2', 'E2', 'F2', 'F2', 'F#2'], 84); m.pulse('kit', 2.49, 4.8, e, ['hat'], 40, 70)
  m.run('ep', 4.5, 0.05, ['E4', 'G4', 'A#4', 'C#5', 'E5', 'G5'], 70, 0.4)
  // It draws level. Twice on the bell, and the key turns to major.
  m.note('bell', 5.15, 0.5, 'B6', 96, 0.001); m.note('bell', 5.3, 0.9, 'B6', 84, 0.001)
  m.chord('ep', 5.62, 1.3, ['E3', 'G#3', 'B3', 'F#4'], 76, 0.002); m.note('bass', 5.62, 1.3, 'E2', 86, 0.002); m.note('kit', 5.62, 0.8, 'crash', 50, 0.002)
  bar(5.62, ['E3', null, 'G#3', 'B3', 'E4', null, 'B3', 'G#3', 'E4'], 62); m.note('bell', 6.7, 0.3, 'E6', 58, 0.002)
})
