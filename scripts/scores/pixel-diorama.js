// He whistles two notes and goes. The year plays the same small phrase four times, every season on another instrument, and then the two notes come back.
RM.music((m) => {
  m.title('Wait here').sound('clean')
  m.band({ call: { play: 'whistle', level: -3 }, spring: 'recorder', summer: 'nylon-guitar', autumn: 'clarinet', winter: 'celesta', low: 'bassoon', pluck: { play: 'pizzicato', level: -2 }, tap: { play: 'drums', level: -6 } })
  // Spring, and he leaves.
  m.line('call', 0.12, 0.2, [[0, 0.9, 'D5'], [1, 1.6, 'A5']], 74)
  m.walk('pluck', 0.12, 0.33, ['D3', 'A3', 'F#3', 'A3'], 60)
  m.line('spring', 0.75, 0.165, [[0, 0.9, 'F#5'], [1, 0.9, 'E5'], [2, 0.9, 'D5'], [3, 1.4, 'A4']], 58)
  // Summer: quick and high.
  m.note('low', 1.45, 0.5, 'G2', 70, 0.002); m.line('summer', 1.45, 0.165, [[0, 0.9, 'B4'], [1, 0.9, 'A4'], [2, 0.9, 'G4'], [3, 0.9, 'D5'], [4, 0.9, 'B4'], [5, 1.2, 'G4']], 74); m.pulse('tap', 1.45, 2.4, 0.165, ['shaker'], 44, 56)
  // Autumn: a third lower, and it rains.
  m.note('low', 2.5, 0.8, 'E2', 72, 0.002); m.line('autumn', 2.5, 0.165, [[0, 0.95, 'G4'], [1, 0.95, 'F#4'], [2, 0.95, 'E4'], [3, 2.4, 'B3']], 68); m.run('pluck', 2.85, 0.083, ['B4', 'G4', 'E4', 'B3', 'G3', 'E3'], 46, 0.12)
  // Winter: the phrase at half the speed, and nothing under it.
  m.line('winter', 3.55, 0.3, [[0, 1, 'F#5'], [1, 1, 'E5'], [2, 1, 'D5'], [3, 1.6, 'A4']], 56)
  // The two notes. Then everybody.
  m.line('call', 5.0, 0.17, [[0, 0.9, 'D5'], [1, 1.8, 'A5']], 84)
  const home = 5.55; m.note('low', home, 0.6, 'D2', 82, 0.002); m.note('low', home + 0.66, 0.9, 'D2', 78)
  m.chord('pluck', home, 0.3, ['D3', 'A3', 'F#4'], 76, 0.002); m.line('spring', home, 0.16, [[0, 0.9, 'F#5'], [1, 0.9, 'E5'], [2, 0.9, 'D5'], [3, 0.9, 'A5'], [4, 0.9, 'F#5'], [6, 2.2, 'D6']], 74); m.line('summer', home, 0.16, [[0, 0.9, 'D4'], [1, 0.9, 'A4'], [2, 0.9, 'F#4'], [3, 0.9, 'A4'], [4, 0.9, 'D4'], [6, 2.4, 'D4']], 70); m.pulse('tap', home, 6.5, 0.16, ['shaker', 'shaker', 'tambourine', 'shaker'], 46, 60)
})
