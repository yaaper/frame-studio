// Still flying. Almost nothing: glass, and one long low string.
RM.music((m) => {
  m.title('Still flying').sound('far')
  m.band({ low: 'double-bass', pad: 'sweep-pad', glass: 'vibraphone', ch: 'choir-pad' })
  m.note('low', 0.1, 3, 'E1', 60); m.chord('pad', 0.1, 6.2, ['E3', 'B3'], 40)
  m.note('glass', 0.8, 1.8, 'B5', 46); m.note('glass', 2.1, 1.8, 'F#6', 40)
  m.chord('ch', 2.8, 3.6, ['E3', 'G#3', 'B3', 'D#4'], 56); m.note('low', 2.9, 3.4, 'C#2', 66); m.note('glass', 4.4, 2, 'G#5', 42)
})
