// Your brain keeps the tape: a marimba that stumbles where you did.
RM.music((m) => {
  m.title('It still has the tape').sound('clean')
  m.band({ mar: 'marimba', low: 'bassoon', block: 'woodblock' })
  m.line('mar', 0.1, 0.34, [[0, 0.5, 'G4'], [0.5, 0.5, 'B4'], [1, 0.5, 'D5'], [1.5, 0.5, 'B4'], [2, 0.5, 'E5'], [3, 0.4, 'D5'], [3.5, 0.4, 'C5'], [4, 0.4, 'A4']], 70)
  m.line('low', 0.1, 0.34, [[0, 0.8, 'G2'], [2, 0.8, 'E2'], [4, 0.8, 'A2']], 74)
  m.run('mar', 2.3, 0.07, ['A4', 'G4', 'E4', 'C#4', 'A3'], 78, 0.3); m.note('block', 2.72, 0.1, 'C5', 90, 0.002)
  m.line('low', 3.4, 0.34, [[0, 0.7, 'G2'], [1, 0.4, 'F#2'], [2, 0.4, 'F2'], [3, 1.6, 'E2']], 70); m.line('mar', 3.57, 0.34, [[1, 0.4, 'B4'], [2, 0.4, 'B4'], [4, 1, 'G4']], 58)
})
