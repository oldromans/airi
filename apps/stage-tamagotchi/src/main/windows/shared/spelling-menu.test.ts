import { describe, expect, it, vi } from 'vitest'

import { spellingMenuItems } from './spelling-menu'

vi.mock('electron', () => ({ Menu: { buildFromTemplate: vi.fn() } }))

function actions() {
  return { replace: vi.fn(), addWord: vi.fn(), addWordLabel: 'Add to dictionary', noSuggestionsLabel: 'No spelling suggestions' }
}

describe('spellingMenuItems', () => {
  it('offers suggestions for a misspelled word and replaces it on click', () => {
    const act = actions()
    const items = spellingMenuItems({ isEditable: true, misspelledWord: 'helo', dictionarySuggestions: ['hello', 'help'] }, act)
    expect(items.slice(0, 3).map(item => item.label)).toEqual(['hello', 'help', 'Add to dictionary'])
    items[0].click?.({} as never, undefined, {} as never)
    expect(act.replace).toHaveBeenCalledWith('hello')
    items[2].click?.({} as never, undefined, {} as never)
    expect(act.addWord).toHaveBeenCalledWith('helo')
    expect(items.map(item => item.role).filter(Boolean)).toEqual(['cut', 'copy', 'paste', 'selectAll'])
  })

  it('says so when there is no suggestion', () => {
    const items = spellingMenuItems({ isEditable: true, misspelledWord: 'qwzx', dictionarySuggestions: [] }, actions())
    expect(items[0]).toEqual({ label: 'No spelling suggestions', enabled: false })
  })

  it('gives only edit actions for a correct word', () => {
    const items = spellingMenuItems({ isEditable: true, misspelledWord: '', dictionarySuggestions: [] }, actions())
    expect(items.map(item => item.role ?? item.type)).toEqual(['cut', 'copy', 'paste', 'separator', 'selectAll'])
  })

  it('leaves other right-clicks alone', () => {
    expect(spellingMenuItems({ isEditable: false, misspelledWord: '', dictionarySuggestions: [] }, actions())).toEqual([])
  })
})
