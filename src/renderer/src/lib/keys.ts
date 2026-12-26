import type { DirectorMode } from '../../../shared/api'
import type { IconName } from '../ui/icons'

/** The three ways to direct, in the order they stand on the screen. */
export const MODE_LIST: { id: DirectorMode; name: string; icon: IconName; keys: string; what: string }[] = [
  { id: 'script', name: 'Marked Script', icon: 'script', keys: 'Ctrl+1', what: 'Read the film and mark what should change' },
  { id: 'cutting', name: 'Cutting Room', icon: 'cutting', keys: 'Ctrl+2', what: 'See the rhythm, and move and cut scenes by hand' },
  { id: 'point', name: 'Point and Say', icon: 'point', keys: 'Ctrl+3', what: 'Click what bothers you and say what should change' }
]
/** Every shortcut, for Settings. The labels on buttons use the same words. */
export const KEYS: [string, [string, string[]][]][] = [
  ['Everywhere', [['Find anything', ['Ctrl', 'K']], ['New film', ['Ctrl', 'N']], ['Settings', ['Ctrl', ',']], ['Fold the side bar', ['Ctrl', 'B']], ['Close a menu, a note or full screen', ['Esc']]]],
  ['In a film', [['Play or pause', ['Space']], ['Marked Script', ['Ctrl', '1']], ['Cutting Room', ['Ctrl', '2']], ['Point and Say', ['Ctrl', '3']], ['Studio', ['Ctrl', '4']], ['Undo', ['Ctrl', 'Z']], ['Redo', ['Ctrl', 'Shift', 'Z']], ['Go to the start', ['Home']], ['Full screen', ['F']], ['Export', ['Ctrl', 'E']]]],
  ['Director', [['Scene before, next scene', ['←', '→']], ['Write a note', ['N']], ['Hand all notes to Claude', ['Ctrl', 'Enter']]]],
  ['Marked Script', [['Mark the selected words', ['N']], ['Find a word in the script', ['Ctrl', 'F']]]],
  ['Cutting Room', [['Take the scissors', ['C']], ['Cut at the playhead', ['S']], ['Move a scene', ['Alt', '← →']], ['Into the bin', ['Delete']]]],
  ['Studio', [['One frame back or on', ['←', '→']], ['One second back or on', ['Shift', '← →']], ['Go to the end', ['End']], ['Split at the playhead', ['S']], ['Duplicate what is selected', ['Ctrl', 'D']], ['Copy and paste a clip', ['Ctrl', 'C / V']], ['Move a clip by a frame', ['Alt', '← →']], ['Move a clip by half a second', ['Alt', 'Shift', '← →']], ['Move a part in the picture', ['Arrows']], ['Remove what is selected', ['Delete']], ['Write a caption or title in place', ['Double-click']], ['Zoom the timeline', ['Ctrl', 'Wheel']]]]
]
