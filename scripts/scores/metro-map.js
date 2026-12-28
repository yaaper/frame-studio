// The wrong train. A bass that keeps to its rails, a clarinet that gets off, and everybody else comes along.
RM.music((m) => {
  m.title('The wrong train').sound('warm')
  m.band({ bass: 'upright-bass', brush: 'drums-brushes', pno: 'piano', cl: 'clarinet', acc: { play: 'accordion', level: -3 }, bell: { play: 'glockenspiel', level: -4 } })
  // Down the planned line: two notes, like wheels over the joints.
  m.walk('bass', 0.1, 0.3, ['C2', 'G2', 'C2', 'G2', 'A1', 'E2'], 68)
  for (let i = 0; i < 12; i++) m.note('brush', 0.1 + i * 0.15, 0.1, i % 2 ? 'tap' : 'sweep', i % 4 ? 38 : 50)
  m.line('pno', 0.1, 0.3, [[0, 1, 'E4'], [1, 1, 'E4'], [2, 1, 'G4'], [3, 1, 'E4'], [4, 2, 'C4']], 54)
  // Doors. One bar of air, two steps.
  m.note('pno', 1.95, 0.6, 'D4', 46); m.note('brush', 2.12, 0.1, 'stick', 56); m.note('brush', 2.36, 0.1, 'stick', 60)
  // The other train pulls out, in another key.
  m.walk('bass', 2.65, 0.3, ['F2', 'C3', 'A2', 'F2', 'D2', 'A2', 'G2', 'B2', 'C2', 'G2'], 78)
  for (let i = 0; i < 20; i++) m.note('brush', 2.65 + i * 0.15, 0.1, i % 4 === 2 ? 'slap' : i % 2 ? 'tap' : 'sweep', i % 4 === 2 ? 62 : 46)
  m.line('cl', 2.65, 0.3, [[0, 1.5, 'A4'], [1.5, 0.5, 'C5'], [2, 1, 'D5'], [3, 1, 'C5'], [4, 1.5, 'F5'], [5.5, 0.5, 'E5'], [6, 1, 'D5'], [7, 1, 'B4'], [8, 3, 'C5']], 66, 0.58)
  m.chord('acc', 3.75, 0.9, ['A3', 'C4', 'F4'], 52); m.chord('acc', 4.6, 0.8, ['B3', 'D4', 'G4'], 58)
  m.chord('acc', 5.6, 1.1, ['G3', 'C4', 'E4'], 62, 0.002); m.chord('pno', 5.6, 1.1, ['C3', 'G3', 'E4', 'C5'], 66, 0.002); m.note('bass', 5.6, 1.1, 'C2', 82, 0.002); m.note('bell', 5.6, 1.1, 'G6', 58, 0.002)
})
