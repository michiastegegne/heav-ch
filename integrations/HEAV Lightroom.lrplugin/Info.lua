return {
  LrSdkVersion = 6.0,
  LrToolkitIdentifier = 'ch.heav.lightroom.proofing',
  LrPluginName = 'HEAV Kundenauswahl',
  LrInitPlugin = 'Init.lua',
  LrPluginInfoUrl = 'https://os.michiastegegne.com/studio?view=portal',
  LrLibraryMenuItems = {
    { title = 'HEAV: Projekt verbinden', file = 'Connect.lua' },
    { title = 'HEAV: Fotos für Portal exportieren', file = 'Export.lua' },
    { title = 'HEAV: Kundenauswahl jetzt synchronisieren', file = 'SyncNow.lua' },
  },
}
