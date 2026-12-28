// The same four notes, five times. A piccolo, an oboe, a cello, an organ, and then the lowest thing in the band.
RM.music((m) => {
  m.title('Ten kilometres')
  m.band({ pic: 'piccolo', ob: 'oboe', vc: 'cello', org: 'organ', bass: 'double-bass', tim: 'timpani', tk: 'taiko', tb: 'trombone', cr: { play: 'drums-orchestra', level: -4 }, hp: 'harp' })
  const four = (who, at, beat, keys, vel) => m.line(who, at, beat, [[0, 0.9, keys[0]], [1, 0.9, keys[1]], [2, 0.9, keys[2]], [3, 1.6, keys[3]]], vel)
  // 5 mm.
  four('pic', 0.05, 0.16, ['D6', 'F6', 'E6', 'A6'], 50)
  // Each pull back is a harp that runs down, and what comes is an octave lower.
  const down = (at, keys, v) => m.run('hp', at, 0.055, keys, v, 0.35)
  down(0.92, ['A6', 'F6', 'D6', 'A5', 'F5', 'D5', 'A4'], 54); four('ob', 1.4, 0.15, ['D5', 'F5', 'E5', 'A5'], 62); m.note('bass', 1.4, 0.6, 'D2', 58)
  down(2.17, ['A5', 'F5', 'D5', 'A4', 'F4', 'D4', 'A3'], 58); four('vc', 2.66, 0.16, ['D3', 'F3', 'E3', 'A3'], 78); m.note('bass', 2.66, 0.7, 'D2', 68)
  down(3.52, ['A4', 'F4', 'D4', 'A3', 'F3', 'D3', 'A2'], 62); m.line('org', 4.0, 0.15, [[0, 0.9, 'D3'], [1, 0.9, 'F3'], [2, 0.9, 'E3'], [3, 1.4, 'A3']], 76); m.chord('org', 4.45, 0.3, ['D2', 'A2', 'D3'], 66)
  // Further than before, and nothing there. Something is coming down.
  down(4.78, ['D4', 'A3', 'F3', 'D3', 'A2', 'F2', 'D2'], 64); m.pulse('tim', 5.1, 5.6, 0.05, ['D2'], 30, 88)
  // It lands.
  m.note('tk', 5.62, 1.2, 'C2', 116, 0.002); m.note('tim', 5.62, 1.2, 'D2', 108, 0.002); m.chord('tb', 5.62, 1.25, ['D2', 'A2', 'D3', 'Eb3'], 92, 0.002); m.note('bass', 5.62, 1.3, 'D1', 104, 0.002); m.chord('org', 5.62, 1.3, ['D2', 'D3'], 80, 0.002); m.note('cr', 5.62, 1, 'crash', 84, 0.002)
  m.note('pic', 6.55, 0.35, 'A6', 40)
})
