// On time. 120 beats a minute, dry as a ruler. One bar too few, two beats of nothing, and then all seven.
RM.music((m) => {
  m.title('On time').sound('clean')
  m.band({ xy: 'xylophone', org: { play: 'organ', level: -4 }, bass: 'finger-bass', kit: 'drums' })
  const q = 0.5; const row = ['C5', 'E5', 'G5', 'B5', 'C5', 'E5', 'G5', 'B5']
  // Every step a click, and between the steps the machine.
  for (let b = 0; b <= 5; b++) { m.note('kit', b * q + 0.001, 0.1, b === 5 ? 'kick' : 'stick', b === 5 ? 96 : 78, 0.001); m.note('bass', b * q + 0.001, 0.14, b % 2 ? 'G1' : 'C2', 84, 0.001) }
  for (let i = 0; i < 20; i++) if (i % 4 !== 3) m.note('xy', i * q / 4 + 0.001, 0.06, row[i % 8], i % 4 ? 48 : 66, 0.001)
  m.chord('org', 2.5, 0.12, ['C4', 'E4', 'B4'], 74, 0.001)
  // They wait, foot by foot.
  for (let i = 0; i < 6; i++) m.note('kit', 2.98 + i * 0.05, 0.03, 'tap', 34 + i * 3, 0.001)
  // Somebody runs, in no time at all.
  for (const [i, t] of [3.18, 3.31, 3.41, 3.56, 3.64, 3.79, 3.87].entries()) m.note('xy', t, 0.06, ['F#4', 'G4', 'A4', 'A#4', 'C5', 'C#5', 'D5'][i], 58 + i * 3, 0.006)
  m.note('kit', 4.03, 0.1, 'kick', 92, 0.001); m.chord('org', 4.03, 0.14, ['C4', 'E4', 'G4', 'B4'], 78, 0.001)
  // Now it is complete: the same machine with the seventh note in it.
  const all = ['C5', 'E5', 'G5', 'B5', 'D6', 'B5', 'G5']
  for (let i = 0; i < 14; i++) m.note('xy', 4.5 + i * q / 4, 0.07, all[i % 7], i % 7 === 3 ? 84 : 58, 0.001)
  for (let b = 9; b < 13; b++) { m.note('kit', b * q, 0.1, b % 2 ? 'kick' : 'stick', 84, 0.001); m.note('bass', b * q, 0.2, ['C2', 'G1', 'A1', 'C2'][b - 9], 88, 0.001); if (b < 12) m.note('kit', b * q + 0.25, 0.04, 'hat', 50, 0.001) }
  m.chord('org', 6.0, 0.42, ['C4', 'E4', 'G4', 'D5'], 82, 0.001)
})
