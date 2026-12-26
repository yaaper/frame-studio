import type { Settings } from '../../../shared/api'
import { attempt } from './bridge'
import { takeSettings } from './store'
import type { IconName } from '../ui/icons'

type Theme = Settings['theme']
/** The three choices: short in Settings, and as something to do in Find. */
export const THEMES: { id: Theme; name: string; does: string; icon: IconName }[] = [
  { id: 'system', name: 'System', does: 'Colours like my computer', icon: 'screen' },
  { id: 'light', name: 'Light', does: 'Light colours', icon: 'sun' },
  { id: 'dark', name: 'Dark', does: 'Dark colours', icon: 'moon' }
]
export async function wearTheme(theme: Theme) { const s = await attempt('settings.set', { theme }); if (s) takeSettings(s) }
