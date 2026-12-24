// A clerk and a missing suitcase: tiptoe strings, a dry remark of the trumpet.
RM.music((m) => {
  m.title('Claim ticket').sound('old')
  m.band({ pizz: 'pizzicato', bass: 'upright-bass', horn: 'muted-trumpet', brush: 'drums-brushes' })
  m.walk('bass', 0.2, 0.46, ['D2', null, 'F2', 'G2', 'G#2', null, 'A2'], 78)
  for (const [i, k] of ['F4', 'D4', 'E4', 'C#4', 'D4', 'F4'].entries()) m.note('pizz', 0.43 + i * 0.46, 0.16, k, 64 - i)
  for (let i = 0; i < 6; i++) m.note('brush', 0.2 + i * 0.46, 0.2, i % 2 ? 'sweep' : 'ride', 40 + (i % 2) * 8)
  m.line('horn', 3.6, 0.46, [[0, 0.4, 'A4', 70], [0.5, 0.4, 'C#5', 76], [1, 1.3, 'D5', 72]], 72, 0.64)
  m.walk('bass', 5.2, 0.46, ['D2', 'A2', null, 'D2'], 74); m.note('pizz', 6.6, 0.3, 'A4', 60)
})
