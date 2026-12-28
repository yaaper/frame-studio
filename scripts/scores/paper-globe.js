// Once around. Pizzicato fingers, a kalimba for every pin, a cello that ends on the note it began with.
RM.music((m) => {
  m.title('Once around').sound('warm')
  m.band({ pz: 'pizzicato', kal: 'kalimba', vc: 'cello', gtr: 'nylon-guitar', sh: { play: 'drums', level: -6 } })
  m.note('kal', 0.12, 0.8, 'D5', 62)
  // The globe is pushed, and runs on more slowly.
  for (const [i, t] of [0.42, 0.56, 0.71, 0.88, 1.07, 1.29, 1.54, 1.82].entries()) m.note('pz', t, 0.2, ['D4', 'F#4', 'A4', 'B4', 'D5', 'B4', 'A4', 'F#4'][i], 70 - i * 3)
  m.note('vc', 0.42, 1.6, 'D3', 58)
  m.note('kal', 2.14, 0.9, 'G5', 68, 0.002); m.note('sh', 2.14, 0.1, 'shaker', 50)
  for (const [i, t] of [2.5, 2.66, 2.85].entries()) m.note('pz', t, 0.2, ['G4', 'B4', 'E5'][i], 64); m.note('vc', 2.5, 0.75, 'E3', 58)
  m.note('kal', 3.19, 0.9, 'B5', 70, 0.002); m.note('sh', 3.19, 0.1, 'shaker', 52)
  for (let i = 0; i < 11; i++) m.note('pz', 3.36 + i * 0.15, 0.18, ['D4', 'F#4', 'A4', 'D5', 'E5', 'F#5', 'E5', 'D5', 'B4', 'A4', 'E4'][i], 60 + i)
  m.note('vc', 3.36, 0.85, 'G2', 62); m.note('vc', 4.22, 0.8, 'A2', 66)
  // The last pin stands beside the first: the same note again, and under it the chord it was waiting for.
  m.note('kal', 5.09, 1.5, 'D5', 78, 0.002); m.chord('gtr', 5.09, 1.6, ['D3', 'A3', 'D4', 'F#4'], 62, 0.004); m.note('vc', 5.09, 1.6, 'D3', 70, 0.002); m.note('sh', 5.09, 0.1, 'shaker', 56); m.note('kal', 5.75, 0.9, 'A5', 50)
})
