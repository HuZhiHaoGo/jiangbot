import { EventEmitter } from 'node:events'
import { BrowserWindow, Menu } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installContextMenu } from '../src/main/context-menu'
import {
  buildContextMenuTemplate,
  buildTextEditingContextMenuTemplate,
  isExternalWebUrl,
  type ContextMenuActions,
  type ContextMenuState
} from '../src/main/context-menu-template'

const { popup } = vi.hoisted(() => ({ popup: vi.fn() }))
vi.mock('electron', () => ({
  BrowserWindow: class {
    webContents = Object.assign(new EventEmitter(), { mainFrame: { url: 'dsh-app://app/' } })
    isDestroyed = vi.fn(() => false)
  },
  Menu: { buildFromTemplate: vi.fn(() => ({ popup })) }
}))

function state(overrides: Partial<ContextMenuState> = {}): ContextMenuState {
  return {
    isEditable: false,
    selectionText: '',
    linkURL: '',
    hasImageContents: false,
    editFlags: {
      canUndo: false,
      canRedo: false,
      canCut: false,
      canCopy: false,
      canPaste: false,
      canSelectAll: true
    },
    ...overrides
  }
}

function actions(): ContextMenuActions {
  return {
    openLink: vi.fn(),
    copyLink: vi.fn(),
    copyImage: vi.fn()
  }
}

describe('conversation context menu', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('offers four native editing commands with localized labels and shortcuts', () => {
    const emptyDraft = state({ isEditable: true })
    const clipboardAvailable = { ...emptyDraft, editFlags: { ...emptyDraft.editFlags, canPaste: true } }
    const items = buildTextEditingContextMenuTemplate(clipboardAvailable, 'zh')

    expect(items.map(({ label, role, enabled, accelerator }) => [label, role, enabled, accelerator])).toEqual([
      ['剪切', 'cut', false, 'CmdOrCtrl+X'],
      ['复制', 'copy', false, 'CmdOrCtrl+C'],
      ['粘贴', 'paste', true, 'CmdOrCtrl+V'],
      ['全选', 'selectAll', true, 'CmdOrCtrl+A']
    ])
    expect(items.every(item => item.registerAccelerator === false)).toBe(true)
    expect(buildTextEditingContextMenuTemplate(emptyDraft, 'en').find(item => item.role === 'paste')?.enabled).toBe(false)

    const selection = { selectionText: 'draft', editFlags: { ...emptyDraft.editFlags, canCut: true } }
    expect(buildTextEditingContextMenuTemplate(selection, 'en').slice(0, 2)).toMatchObject([
      { label: 'Cut', enabled: true },
      { label: 'Copy', enabled: true }
    ])
  })

  it('opens the editable menu only in the owned application frame and reads the current locale', () => {
    const window = new BrowserWindow()
    const { webContents } = window
    const frame = webContents.mainFrame
    let locale = 'en'
    installContextMenu(window, () => locale)
    const editing = { ...state(), isEditable: true }

    webContents.emit('context-menu', {}, { ...state(), frame })
    webContents.emit('context-menu', {}, { ...editing, frame: null })
    webContents.emit('context-menu', {}, { ...editing, frame: { url: frame.url } })
    Object.assign(frame, { url: 'file:///splash.html' })
    webContents.emit('context-menu', {}, { ...editing, frame })
    expect(popup).not.toHaveBeenCalled()

    Object.assign(frame, { url: 'dsh-app://app/session' })
    locale = 'zh'
    webContents.emit('context-menu', {}, { ...editing, frame })
    expect(Menu.buildFromTemplate).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ role: 'paste', label: '粘贴' })
    ]))
    expect(popup).toHaveBeenCalledExactlyOnceWith({ window })

    vi.mocked(window.isDestroyed).mockReturnValue(true)
    webContents.emit('context-menu', {}, { ...editing, frame })
    expect(popup).toHaveBeenCalledOnce()
  })

  it.each([
    ['选中的用户消息片段', 'zh', '复制'],
    ['selected assistant reply fragment', 'en', 'Copy']
  ])('offers only Copy for read-only message text %s', (selectionText, locale, label) => {
    const window = new BrowserWindow()
    const { webContents } = window
    const frame = webContents.mainFrame
    installContextMenu(window, () => locale)

    webContents.emit('context-menu', {}, { ...state({ selectionText }), frame: { url: frame.url } })
    webContents.emit('context-menu', {}, { ...state({ selectionText: ' \n ' }), frame })
    expect(popup).not.toHaveBeenCalled()

    webContents.emit('context-menu', {}, { ...state({ selectionText }), frame })
    expect(Menu.buildFromTemplate).toHaveBeenCalledExactlyOnceWith([
      { label, role: 'copy', accelerator: 'CmdOrCtrl+C', registerAccelerator: false }
    ])
    expect(popup).toHaveBeenCalledExactlyOnceWith({ window })
  })

  it('offers copy for selected conversation text', () => {
    const template = buildContextMenuTemplate(
      state({ selectionText: '选中的回答' }),
      'zh',
      actions()
    )

    expect(template).toEqual([
      { label: '复制', role: 'copy' },
      { label: '全选', role: 'selectAll' }
    ])
  })

  it('offers the standard editing commands inside the composer', () => {
    const template = buildContextMenuTemplate(
      state({
        isEditable: true,
        selectionText: 'draft',
        editFlags: {
          canUndo: true,
          canRedo: false,
          canCut: true,
          canCopy: true,
          canPaste: true,
          canSelectAll: true
        }
      }),
      'en',
      actions()
    )

    expect(template.map((item) => item.role ?? item.type)).toEqual([
      'undo',
      'redo',
      'separator',
      'cut',
      'copy',
      'paste',
      'separator',
      'selectAll'
    ])
    expect(template[1]?.enabled).toBe(false)
  })

  it('opens safe web links externally and can copy their address', () => {
    const callbacks = actions()
    const template = buildContextMenuTemplate(
      state({ linkURL: 'https://example.com/docs' }),
      'en',
      callbacks
    )

    template[0]?.click?.({} as never, undefined, {} as never)
    template[1]?.click?.({} as never, undefined, {} as never)
    expect(callbacks.openLink).toHaveBeenCalledWith('https://example.com/docs')
    expect(callbacks.copyLink).toHaveBeenCalledWith('https://example.com/docs')
  })

  it('never offers to open non-web link schemes externally', () => {
    const callbacks = actions()
    const template = buildContextMenuTemplate(
      state({ linkURL: 'javascript:alert(1)' }),
      'en',
      callbacks
    )

    expect(template[0]?.label).toBe('Copy Link Address')
    expect(template.some((item) => item.label === 'Open Link in Browser')).toBe(false)
  })

  it('supports copying rendered images', () => {
    const callbacks = actions()
    const template = buildContextMenuTemplate(
      state({ hasImageContents: true }),
      'en',
      callbacks
    )

    template[0]?.click?.({} as never, undefined, {} as never)
    expect(callbacks.copyImage).toHaveBeenCalledOnce()
  })

  it('recognizes only HTTP and HTTPS as external web URLs', () => {
    expect(isExternalWebUrl('https://example.com')).toBe(true)
    expect(isExternalWebUrl('http://example.com')).toBe(true)
    expect(isExternalWebUrl('http://127.0.0.1:43127/session')).toBe(false)
    expect(isExternalWebUrl('http://localhost:43127/settings')).toBe(false)
    expect(isExternalWebUrl('file:///tmp/report.html')).toBe(false)
    expect(isExternalWebUrl('not a URL')).toBe(false)
  })
})
