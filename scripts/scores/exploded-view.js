// Seven parts. Every part is one note on its way out, the ball is the smallest one, and the click ends it.
RM.music((m) => {
  m.title('One click').sound('clean')
  m.band({ ep: 'electric-piano', bass: 'finger-bass', tick: { play: 'drums', level: -4 }, cel: 'celesta' })
  const out = ['D3', 'A3', 'D4', 'F#4', 'A4', 'C#5', 'E5']
  m.note('bass', 0.1, 0.24, 'A1', 70); m.run('ep', 0.35, 0.06, out, 74, 1.1); m.note('bass', 0.35, 0.9, 'D2', 88, 0.002)
  // They hang there, and a small groove walks round them.
  m.pulse('tick', 1.25, 2.95, 0.225, ['stick', 'tap', 'claves', 'tap'], 48, 58)
  m.line('bass', 1.25, 0.45, [[0, 0.5, 'D2'], [0.75, 0.2, 'D2'], [1, 0.5, 'F#2'], [2, 0.5, 'G2'], [2.75, 0.2, 'G2'], [3, 0.7, 'A2']], 74)
  m.chord('ep', 1.25, 0.34, ['F#4', 'A4', 'C#5'], 62); m.chord('ep', 1.75, 0.34, ['F#4', 'B4', 'D5'], 62)
  // Down to the ball: everything else is silent.
  m.run('ep', 3.05, 0.13, ['C#5', 'A4', 'F#4', 'E4', 'D4', 'A3'], 54, 0.3)
  m.note('cel', 4.02, 0.8, 'A6', 66, 0.002); m.note('cel', 4.4, 0.5, 'E6', 44)
  m.run('ep', 4.95, 0.09, out.slice().reverse(), 70, 0.24); m.pulse('bass', 4.95, 5.55, 0.18, ['A1', 'B1', 'C#2', 'E2'], 66, 86)
  // The click.
  m.note('tick', 6.0, 0.05, 'stick', 104, 0.001); m.note('tick', 6.0, 0.7, 'triangle', 60, 0.002); m.chord('ep', 6.0, 0.9, ['D4', 'F#4', 'A4', 'D5'], 84, 0.002); m.note('bass', 6.0, 0.9, 'D2', 90, 0.002)
})
