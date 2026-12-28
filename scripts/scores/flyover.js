// Twenty-two hours. A harp for the water, a horn for the cliffs, and strings when the ground falls away.
RM.music((m) => {
  m.title('The long way over')
  m.band({ harp: 'harp', horn: 'french-horn', str: 'strings', low: 'double-bass', fl: 'flute', dr: { play: 'taiko', level: -5 } })
  // Strokes: one, and a breath.
  const water = ['G3', 'D4', 'G4', 'B4', 'A4', 'D4', 'F#3', 'D4', 'F#4', 'A4', 'G4', 'D4']
  for (let i = 0; i < 12; i++) m.note('harp', 0.15 + i * 0.22, 0.5, water[i], 56 + (i % 6 === 0 ? 12 : 0))
  m.note('horn', 0.3, 1.3, 'D4', 52); m.note('horn', 1.6, 1.2, 'G4', 58); m.note('low', 0.15, 1.3, 'G1', 58); m.note('low', 1.48, 1.3, 'D2', 60)
  m.note('dr', 1.48, 0.4, 'D2', 44)
  // The camera climbs.
  m.run('harp', 2.8, 0.1, ['E3', 'G3', 'B3', 'E4', 'G4', 'B4', 'E5', 'G5', 'A5', 'B5', 'D6'], 60, 0.6)
  m.chord('str', 2.8, 1.25, ['E3', 'B3', 'G4'], 58); m.chord('str', 4.05, 1.15, ['C3', 'G3', 'E4', 'C5'], 70); m.note('low', 2.8, 1.25, 'E2', 66); m.note('low', 4.05, 1.15, 'C2', 72)
  m.line('fl', 3.2, 0.4, [[0, 1, 'B4'], [1, 1, 'D5'], [2, 1.5, 'E5'], [3.5, 1, 'G5']], 60)
  m.note('dr', 2.8, 0.5, 'D2', 60); m.note('dr', 4.05, 0.5, 'D2', 70)
  // Sand.
  m.chord('str', 5.2, 1.5, ['G3', 'D4', 'B4'], 76, 0.002); m.chord('horn', 5.2, 1.5, ['G3', 'D4'], 72, 0.002); m.note('low', 5.2, 1.5, 'G1', 80, 0.002); m.note('dr', 5.2, 0.8, 'D2', 84, 0.002); m.note('harp', 5.5, 1.2, 'D6', 54)
})
