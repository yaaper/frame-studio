// Three orders fall like weights. One no. Then the needle goes down and it is her own song, a hundred beats a minute.
RM.music((m) => {
  m.title('Her way').sound('clean')
  m.band({ low: 'trombone', tim: 'timpani', brass: 'brass', bass: 'finger-bass', dr: 'drums', org: { play: 'organ', level: -4 }, sing: 'alto-sax' })
  // The words land at 0, 0.78 and 1.36, each one lower.
  m.note('org', 0.05, 2.1, 'D3', 36); m.note('tim', 0.05, 0.6, 'D2', 60, 0.002); m.note('low', 0.05, 0.5, 'D3', 62, 0.002)
  m.note('tim', 0.78, 0.5, 'C2', 88, 0.002); m.note('low', 0.78, 0.45, 'C3', 76, 0.002)
  m.note('tim', 1.36, 0.6, 'Bb1', 104, 0.002); m.chord('low', 1.36, 0.5, ['Bb2', 'E3'], 88, 0.002)
  // Nothing for half a second. Then no.
  const NO = 2.4; m.chord('brass', NO, 0.42, ['D4', 'F#4', 'A4', 'C5'], 118, 0.001); m.note('dr', NO, 0.6, 'crash', 100, 0.001); m.note('dr', NO, 0.2, 'kick', 116, 0.001); m.note('bass', NO, 0.5, 'D2', 104, 0.001)
  m.note('tim', NO + 0.5, 0.5, 'D2', 60); m.pulse('dr', 3.45, 4.1, 0.1, ['tap'], 26, 62)
  // The record, from the needle on.
  const T = 4.2; const B = 0.6
  for (let i = 0; i < 4; i++) { m.note('dr', T + i * B, 0.1, i % 2 ? 'stick' : 'kick', 96, 0.002); m.note('dr', T + (i + 0.5) * B, 0.1, 'hat', 62, 0.004); m.note('dr', T + i * B, 0.1, 'hat', 72, 0.004) }
  m.line('bass', T, B, [[0, 0.45, 'D2'], [0.75, 0.2, 'D2'], [1, 0.45, 'F2'], [1.5, 0.45, 'G2'], [2, 0.45, 'D2'], [2.75, 0.2, 'C2'], [3, 0.45, 'D2'], [3.5, 0.6, 'F2']], 96)
  for (const i of [0.5, 1.5, 2.5, 3.5]) m.chord('brass', T + i * B, 0.12, ['D4', 'F4', 'A4', 'C5'], 78, 0.002)
  m.line('sing', T + 0.1, B, [[0, 1.1, 'A5'], [1.3, 0.4, 'G5'], [1.7, 0.9, 'A5'], [2.6, 0.4, 'C6'], [3, 1.3, 'A5']], 92)
})
