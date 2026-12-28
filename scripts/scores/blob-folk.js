// A crowd hums one note and marches in bassoon. One ocarina plays something else, and then it has company.
RM.music((m) => {
  m.title('The other way').sound('clean')
  m.band({ bsn: 'bassoon', tuba: { play: 'tuba', level: -2 }, hum: { play: 'choir', level: -3 }, oca: 'ocarina', rec: 'recorder', piz: 'pizzicato', kit: { play: 'drums', level: -4 }, hp: 'harp' })
  // Three hops. All feet at once.
  for (const [i, t] of [0.12, 0.78, 1.44].entries()) { m.note('bsn', t, 0.16, ['C3', 'C3', 'C3'][i], 74); m.note('bsn', t + 0.22, 0.16, 'G2', 66); m.note('tuba', t + 0.44, 0.18, 'C2', 92, 0.002); m.note('kit', t + 0.44, 0.1, 'tom-low', 78, 0.002); m.note('kit', t + 0.44, 0.05, 'slap', 40, 0.004) }
  m.chord('hum', 0.12, 1.75, ['C3', 'G3'], 58)
  // One does not hop. It looks round, and turns.
  m.note('oca', 1.86, 0.12, 'E5', 60, 0.002); m.note('oca', 2.12, 0.1, 'G5', 54, 0.002); m.line('oca', 2.42, 0.16, [[0, 0.9, 'A5'], [1, 0.9, 'C6'], [2, 1.5, 'B5']], 72)
  // Forty pairs of eyes, then forty bodies.
  m.run('piz', 3.12, 0.022, ['C4', 'Eb4', 'F#4', 'A4', 'C5', 'Eb5'], 74, 0.08); m.pulse('kit', 3.5, 3.95, 0.05, ['tap', 'tom-mid', 'tap'], 40, 66); m.chord('hum', 3.62, 1.05, ['C3', 'F#3', 'G3'], 78); m.note('tuba', 3.62, 0.9, 'C2', 84)
  m.pulse('oca', 3.78, 4.3, 0.085, ['E5', 'Eb5'], 40, 30)
  // A small hop, and a second voice.
  m.note('piz', 4.42, 0.08, 'G4', 60); m.note('piz', 4.78, 0.1, 'C5', 82, 0.002); m.note('rec', 4.95, 0.3, 'E5', 60)
  m.line('oca', 5.4, 0.2, [[0, 0.9, 'A5'], [1, 0.9, 'C6'], [2, 3.6, 'B5']], 74); m.line('rec', 5.4, 0.2, [[0, 0.9, 'F5'], [1, 0.9, 'A5'], [2, 3.6, 'G5']], 68)
  m.chord('hp', 5.4, 1.2, ['F3', 'C4', 'A4'], 60, 0.004); m.chord('hp', 5.8, 1, ['C3', 'G3', 'E4', 'B4'], 64, 0.004); m.chord('hum', 5.8, 1, ['C3', 'G3', 'E4'], 56); m.note('tuba', 5.8, 0.5, 'C2', 60)
})
