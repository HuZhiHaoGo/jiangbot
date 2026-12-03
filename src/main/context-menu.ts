import { Menu, type BrowserWindow } from 'electron'
import { buildTextEditingContextMenuTemplate, buildTextSelectionContextMenuTemplate } from './context-menu-template'
import { HARNESS_APP_URL } from './shell/harness-restart'

export function installContextMenu(
  window: BrowserWindow,
  locale: () => string
): void {
  const contents = window.webContents
  contents.on('context-menu', (_event, params) => {
    if (window.isDestroyed()) return
    const { frame } = params
    if (frame === null || frame !== contents.mainFrame || !frame.url.startsWith(HARNESS_APP_URL)) return

    const template = params.isEditable
      ? buildTextEditingContextMenuTemplate(params, locale())
      : buildTextSelectionContextMenuTemplate(params.selectionText, locale())
    if (template.length > 0) Menu.buildFromTemplate(template).popup({ window })
  })
}
