// Plucked notes that fall anywhere. Then one long shining tone slides over them, and they come out as a scale.
RM.music((m) => {
  m.title('Through the glass').sound('clean')
  m.band({ pz: 'pizzicato', vib: 'vibraphone', cel: 'celesta', pad: { play: 'warm-pad', level: -2 }, bass: 'fretless-bass', dr: { play: 'drums', level: -7 }, hp: 'harp' })
  // So much.
  const loose = ['F4', 'B4', 'Eb5', 'G4', 'C#5', 'A4', 'E5', 'Bb4', 'D5', 'F#4', 'C5', 'G#4']; const when = [0.02, 0.13, 0.31, 0.38, 0.54, 0.62, 0.74, 0.86, 0.94, 1.05, 1.14, 1.31]; when.forEach((t, i) => m.note('pz', t, 0.14, loose[i], 54 + (i * 7) % 18, 0.004))
  // The sheet comes.
  m.chord('pad', 1.2, 2.4, ['D3', 'A3', 'E4'], 50); m.note('bass', 1.2, 2.1, 'D2', 60)
  const row = ['D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5', 'B5']; row.forEach((k, i) => m.note('vib', 2.0 + i * 0.145, 0.5, k, 48 + i * 2.5, 0.003))
  // It stops.
  m.chord('vib', 3.45, 1.0, ['D4', 'A4', 'E5'], 66, 0.002); m.note('bass', 3.45, 0.9, 'G1', 72, 0.002)
  // The last ones slip under it.
  for (let i = 0; i < 9; i++) m.note('cel', 3.86 + i * 0.07, 0.3, ['A5', 'B5', 'D6', 'E6', 'D6', 'F#6', 'E6', 'A6', 'B6'][i], 46 + i * 2, 0.002)
  // Up into the light, and a click.
  m.chord('pad', 4.7, 2.2, ['G3', 'D4', 'F#4', 'B4'], 60); m.note('bass', 4.7, 0.9, 'G1', 72); m.run('hp', 4.75, 0.075, ['G3', 'B3', 'D4', 'F#4', 'A4', 'B4', 'D5', 'F#5', 'A5', 'B5'], 52, 0.8)
  m.note('dr', 5.7, 0.1, 'claves', 62, 0.002); m.chord('vib', 5.72, 1.2, ['D5', 'F#5', 'A5', 'D6'], 70, 0.002); m.note('cel', 5.72, 1.1, 'D6', 60, 0.002); m.note('bass', 5.72, 1.2, 'D2', 78, 0.002)
})
