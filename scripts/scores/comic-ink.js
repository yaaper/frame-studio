// A thief on tiptoe in fast swing. Every panel is a hit of the whole band, and the last note never lands.
RM.music((m) => {
  m.title('No fifth panel').sound('old')
  m.band({ bass: 'upright-bass', kit: 'drums-jazz', horns: 'brass', trem: 'tremolo-strings', bone: 'trombone', trp: 'muted-trumpet', bng: { play: 'drums', level: -3 }, timp: 'timpani', whi: 'whistle' })
  // The jump, and soft shoes.
  m.run('trp', 0.02, 0.09, ['D4', 'F4', 'G4', 'G#4', 'A4', 'C5', 'D5'], 74, 0.09); m.pulse('bng', 0.05, 0.85, 0.1, ['bongo', 'bongo', 'conga'], 46, 72)
  m.note('bass', 0.88, 0.2, 'D2', 92, 0.002); m.note('kit', 0.88, 0.2, 'kick', 80, 0.002)
  m.walk('bass', 1.06, 0.2, ['F2', 'G2'], 78)
  // Three panels slam. Between them he listens.
  const slam = (t, keys, v) => { m.chord('horns', t, 0.24, keys, v, 0.002); m.note('kit', t, 0.5, 'crash', v - 16, 0.002); m.note('kit', t, 0.2, 'kick', v, 0.002) }
  slam(1.51, ['D3', 'A3', 'C4', 'F4', 'B4'], 88)
  m.walk('bass', 1.66, 0.16, ['D2', 'C2', 'D2'], 72); slam(2.15, ['Eb3', 'Bb3', 'Db4', 'Gb4', 'C5'], 92)
  m.note('bng', 2.42, 0.05, 'claves', 112, 0.002); m.note('bng', 2.47, 0.05, 'block-high', 84, 0.002); m.note('trem', 2.5, 0.55, 'G#4', 60); m.note('trem', 2.5, 0.55, 'D5', 60)
  slam(3.07, ['D3', 'G#3', 'C4', 'F4', 'B4'], 102)
  // One foot on the edge.
  m.pulse('timp', 3.12, 3.84, 0.06, ['A2'], 34, 92); for (let i = 0; i < 6; i++) m.note('trp', 3.16 + i * 0.115, 0.1, i % 2 ? 'Eb5' : 'D5', 60 + i * 5)
  m.run('bone', 3.86, 0.055, ['A3', 'G#3', 'G3', 'F#3', 'F3', 'E3', 'Eb3', 'D3'], 84, 0.06)
  // He has it. For half a second everything hangs on one string.
  m.note('bass', 4.34, 0.55, 'D3', 104, 0.002); m.note('bng', 4.34, 0.05, 'block-low', 80, 0.002); m.pulse('kit', 4.42, 4.88, 0.115, ['hat'], 30, 44)
  slam(4.92, ['Db3', 'G3', 'B3', 'F4', 'Bb4'], 112); m.note('timp', 4.92, 0.6, 'D2', 104, 0.002)
  m.run('whi', 5.05, 0.105, ['D6', 'C#6', 'C6', 'B5', 'Bb5', 'A5', 'G#5', 'G5', 'F#5', 'F5', 'E5', 'Eb5', 'D5', 'C#5', 'C5'], 62, 0.13)
  m.pulse('bng', 5.1, 6.6, 0.1, ['conga', 'bongo'], 58, 22)
})
