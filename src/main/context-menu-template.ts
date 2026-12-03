import type { MenuItemConstructorOptions } from 'electron'
import { desktopMenuMessages } from './shell/menu-messages'

export interface ContextMenuState {
  isEditable: boolean
  selectionText: string
  linkURL: string
  hasImageContents: boolean
  editFlags: {
    canUndo: boolean
    canRedo: boolean
    canCut: boolean
    canCopy: boolean
    canPaste: boolean
    canSelectAll: boolean
  }
}

export interface ContextMenuActions {
  openLink: (url: string) => void
  copyLink: (url: string) => void
  copyImage: () => void
}

interface ContextMenuLabels {
  openLink: string
  copyLink: string
  copyImage: string
  undo: string
  redo: string
  copy: string
  selectAll: string
}

const labels: Record<'en' | 'zh', ContextMenuLabels> = {
  en: {
    openLink: 'Open Link in Browser',
    copyLink: 'Copy Link Address',
    copyImage: 'Copy Image',
    undo: 'Undo',
    redo: 'Redo',
    copy: 'Copy',
    selectAll: 'Select All'
  },
  zh: {
    openLink: '在浏览器中打开链接',
    copyLink: '复制链接地址',
    copyImage: '复制图片',
    undo: '撤销',
    redo: '重做',
    copy: '复制',
    selectAll: '全选'
  }
}

export function isExternalWebUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl)
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.hostname !== '127.0.0.1' &&
      url.hostname !== 'localhost'
    )
  } catch {
    return false
  }
}

function appendSection(
  template: MenuItemConstructorOptions[],
  section: MenuItemConstructorOptions[]
): void {
  if (section.length === 0) return
  if (template.length > 0) template.push({ type: 'separator' })
  template.push(...section)
}

function copyTextItem(label: string): MenuItemConstructorOptions {
  return { label, role: 'copy', accelerator: 'CmdOrCtrl+C', registerAccelerator: false }
}

export function buildTextSelectionContextMenuTemplate(
  selectionText: string,
  locale: string
): MenuItemConstructorOptions[] {
  if (selectionText.trim() === '') return []
  return [copyTextItem(desktopMenuMessages(locale).copyAction)]
}

export function buildTextEditingContextMenuTemplate(
  { editFlags, selectionText }: Pick<ContextMenuState, 'editFlags' | 'selectionText'>,
  locale: string
): MenuItemConstructorOptions[] {
  const text = desktopMenuMessages(locale)
  return [
    { label: text.cut, role: 'cut', enabled: editFlags.canCut, accelerator: 'CmdOrCtrl+X', registerAccelerator: false },
    {
      ...copyTextItem(text.copyAction),
      enabled: editFlags.canCopy || selectionText.trim().length > 0
    },
    { label: text.paste, role: 'paste', enabled: editFlags.canPaste, accelerator: 'CmdOrCtrl+V', registerAccelerator: false },
    { label: text.selectAll, role: 'selectAll', enabled: editFlags.canSelectAll, accelerator: 'CmdOrCtrl+A', registerAccelerator: false }
  ]
}

export function buildContextMenuTemplate(
  state: ContextMenuState,
  locale: 'en' | 'zh',
  actions: ContextMenuActions
): MenuItemConstructorOptions[] {
  const text = labels[locale]
  const template: MenuItemConstructorOptions[] = []
  const hasSelection = state.selectionText.trim().length > 0

  if (state.linkURL) {
    const linkItems: MenuItemConstructorOptions[] = []
    if (isExternalWebUrl(state.linkURL)) {
      linkItems.push({
        label: text.openLink,
        click: () => actions.openLink(state.linkURL)
      })
    }
    linkItems.push({
      label: text.copyLink,
      click: () => actions.copyLink(state.linkURL)
    })
    appendSection(template, linkItems)
  }

  if (state.hasImageContents) {
    appendSection(template, [
      {
        label: text.copyImage,
        click: actions.copyImage
      }
    ])
  }

  if (state.isEditable) {
    const editing = buildTextEditingContextMenuTemplate(state, locale)
    appendSection(template, [
      { label: text.undo, role: 'undo', enabled: state.editFlags.canUndo },
      { label: text.redo, role: 'redo', enabled: state.editFlags.canRedo },
      { type: 'separator' },
      ...editing.slice(0, -1),
      { type: 'separator' },
      ...editing.slice(-1)
    ])
  } else {
    const contentItems: MenuItemConstructorOptions[] = []
    if (hasSelection) {
      contentItems.push({ label: text.copy, role: 'copy' })
    }
    contentItems.push({ label: text.selectAll, role: 'selectAll' })
    appendSection(template, contentItems)
  }

  return template
}
