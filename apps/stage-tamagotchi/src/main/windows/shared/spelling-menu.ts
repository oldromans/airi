import type { BrowserWindow, ContextMenuParams, MenuItemConstructorOptions } from 'electron'

import type { I18n } from '../../libs/i18n'

import { Menu } from 'electron'

/** The menu shows at most this many spelling suggestions. */
const MAX_SUGGESTIONS = 5

/**
 * Builds the right-click menu of a text field: spelling suggestions first, then the edit actions.
 * Returns an empty list outside text fields, so other right-click menus of the page stay as they are.
 *
 * @example
 * spellingMenuItems({ isEditable: true, misspelledWord: 'helo', dictionarySuggestions: ['hello'] }, actions)
 * // => [{ label: 'hello', click }, { label: 'Add to dictionary', click }, separator, cut, copy, paste, select all]
 */
export function spellingMenuItems(
  params: Pick<ContextMenuParams, 'isEditable' | 'misspelledWord' | 'dictionarySuggestions'>,
  actions: { replace: (word: string) => void, addWord: (word: string) => void, addWordLabel: string, noSuggestionsLabel: string },
): MenuItemConstructorOptions[] {
  if (!params.isEditable)
    return []
  const items: MenuItemConstructorOptions[] = []
  if (params.misspelledWord) {
    const suggestions = params.dictionarySuggestions.slice(0, MAX_SUGGESTIONS)
    items.push(...suggestions.map(word => ({ label: word, click: () => actions.replace(word) })))
    if (!suggestions.length)
      items.push({ label: actions.noSuggestionsLabel, enabled: false })
    items.push({ label: actions.addWordLabel, click: () => actions.addWord(params.misspelledWord) })
    items.push({ type: 'separator' })
  }
  items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { type: 'separator' }, { role: 'selectAll' })
  return items
}

/**
 * Opens the spelling menu on right-click in a text field of the window.
 *
 * Use when:
 * - A window has text fields, for example the chat. Electron underlines misspelled words, but offers no menu by itself.
 */
export function setupSpellingMenu(window: BrowserWindow, i18n: I18n) {
  window.webContents.on('context-menu', (_event, params) => {
    const items = spellingMenuItems(params, {
      replace: word => window.webContents.replaceMisspelling(word),
      addWord: word => window.webContents.session.addWordToSpellCheckerDictionary(word),
      addWordLabel: i18n.t('tamagotchi.electron.spelling.add-to-dictionary'),
      noSuggestionsLabel: i18n.t('tamagotchi.electron.spelling.no-suggestions'),
    })
    if (items.length)
      Menu.buildFromTemplate(items).popup({ window })
  })
}
