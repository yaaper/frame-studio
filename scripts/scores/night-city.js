// The town goes dark, and the band with it. One player after another stops, until a single bell is left for the window.
RM.music((m) => {
  m.title('One window').sound('far')
  m.band({ bass: 'upright-bass', ep: 'electric-piano', tp: { play: 'muted-trumpet', level: -3 }, brush: 'drums-brushes', bell: 'celesta', pad: 'warm-pad' })
  m.walk('bass', 0.1, 0.52, ['D2', 'F2', 'G2', 'A2', 'C3', 'A2'], 72)
  m.chord('ep', 0.1, 1.0, ['F3', 'C4', 'E4'], 50); m.chord('ep', 1.15, 0.9, ['Bb3', 'D4', 'A4'], 50)
  m.line('tp', 0.36, 0.52, [[0, 1, 'A4'], [1, 0.5, 'C5'], [1.5, 1.4, 'D5']], 58, 0.62)
  for (let i = 0; i < 6; i++) m.note('brush', 0.1 + i * 0.52, 0.2, i % 2 ? 'slap' : 'sweep', 44 - i * 4)
  m.note('ep', 2.85, 0.5, 'E4', 40, 0.002); m.note('bass', 3.3, 0.45, 'D2', 60)
  m.note('bass', 3.8, 1.8, 'Bb1', 82, 0.002); m.chord('pad', 3.9, 2.8, ['Bb2', 'F3', 'D4'], 40)
  m.line('bell', 4.75, 0.44, [[0, 1, 'A5'], [1, 1, 'F5'], [2, 2.6, 'C6']], 60)
})
