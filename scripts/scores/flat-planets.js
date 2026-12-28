// A waltz for a slow planet. The days tick faster and faster, the band celebrates, and one bassoon knows better.
RM.music((m) => {
  m.title('Two hundred and twenty-five').sound('old')
  m.band({ acc: 'accordion', bass: 'upright-bass', br: { play: 'drums-brushes', level: -6 }, cl: 'clarinet', tick: { play: 'drums', level: -7 }, tr: 'muted-trumpet', bn: 'bassoon', gl: { play: 'glockenspiel', level: -4 } })
  // He stands there and lifts his hat.
  m.note('bass', 0.02, 0.4, 'G2', 70); m.chord('acc', 0.24, 0.4, ['B3', 'D4', 'F#4'], 52); m.note('cl', 0.3, 0.22, 'D5', 62); m.note('cl', 0.52, 0.2, 'F#5', 60)
  // Round and round: a bar of three takes 0.75 seconds.
  const bars = [['G2', ['B3', 'D4', 'G4']], ['E2', ['B3', 'E4', 'G4']], ['A2', ['C4', 'E4', 'G4']], ['D2', ['C4', 'F#4', 'A4']], ['G2', ['B3', 'D4', 'G4']]]
  bars.forEach(([b, c], i) => { const t = 0.8 + i * 0.75; m.note('bass', t, 0.3, b, 74, 0.004); for (const k of [1, 2]) { m.chord('acc', t + k * 0.25, 0.16, c, 46 + i * 3, 0.006); m.note('br', t + k * 0.25, 0.1, 'tap', 44) } })
  m.line('cl', 0.8, 0.25, [[0, 2, 'D5'], [2, 1, 'B4'], [3, 2, 'G5'], [5, 1, 'E5'], [6, 1, 'C5'], [7, 1, 'E5'], [8, 1, 'A5'], [9, 2, 'F#5'], [11, 1, 'D5'], [12, 1, 'G5'], [13, 1, 'A5'], [14, 1, 'B5']], 64)
  // The days.
  for (let i = 0; i < 40; i++) { const q = i / 39; m.note('tick', 0.85 + 3.85 * (q < 0.5 ? (q * 2) ** 0.62 / 2 : 1 - ((1 - q) * 2) ** 0.62 / 2), 0.05, i % 2 ? 'block-low' : 'block-high', 34 + 20 * Math.sin(q * 3.14), 0.002) }
  // A year is round.
  m.note('gl', 4.75, 1, 'G6', 84, 0.002); m.note('gl', 4.75, 1, 'D6', 74, 0.002); m.chord('tr', 4.75, 0.5, ['G4', 'B4', 'D5'], 84, 0.002); m.note('bass', 4.75, 0.4, 'G2', 88, 0.002); m.note('br', 4.75, 0.5, 'crash', 66, 0.002); m.run('gl', 4.88, 0.07, ['B5', 'D6', 'G6', 'B6'], 58, 0.3); m.chord('tr', 5.12, 0.32, ['B4', 'D5', 'G5'], 80)
  // But the day is not.
  m.line('bn', 5.72, 0.2, [[0, 1, 'D3'], [1, 1, 'C#3'], [2, 1, 'C3'], [3, 2.6, 'B2']], 78, 0.5); m.note('bass', 6.32, 0.6, 'E2', 66); m.chord('acc', 6.34, 0.6, ['G3', 'B3', 'E4'], 40)
})
