// One note goes down and its answer comes up, later each time. Then eleven steps, one semitone apart, that nobody expected.
RM.music((m) => {
  m.title('Uncharted').sound('far')
  m.band({ ping: 'vibraphone', back: { play: 'glockenspiel', level: -9 }, deep: 'double-bass', air: 'sweep-pad', step: 'pizzicato', voice: { play: 'choir', level: -4 }, drum: { play: 'timpani', level: -2 } })
  m.chord('air', 0.05, 2.7, ['E2', 'B2'], 40); m.note('deep', 0.05, 2.5, 'E1', 60)
  for (const [t, wait] of [[0.15, 0.45], [1.0, 0.5], [1.85, 0.55]]) { m.note('ping', t, 1.4, 'B5', 70, 0.002); m.note('back', t + wait, 0.8, 'B6', 44, 0.002) }
  // The shaft ends. Nothing comes back.
  m.note('ping', 3.2, 2.6, 'B4', 92, 0.002); m.note('ping', 3.2, 2.6, 'E4', 74, 0.002); m.note('drum', 3.2, 2.4, 'E2', 58)
  m.pulse('back', 3.8, 4.1, 0.07, ['G6', 'E6', 'B5'], 26, 34)
  // The steps.
  ;['E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4', 'C5', 'C#5', 'D5'].forEach((k, i) => m.note('step', 4.16 + i * 0.077, 0.16, k, 66 + i * 3, 0.002))
  m.chord('voice', 5.06, 1.9, ['E3', 'A#3', 'D#4'], 62, 0.002); m.note('drum', 5.06, 1.6, 'E2', 82, 0.002)
  // The door.
  m.note('deep', 5.75, 1.2, 'D#1', 84); m.note('deep', 5.9, 1.05, 'E1', 62); m.note('ping', 6.55, 0.4, 'B5', 46, 0.002)
})
