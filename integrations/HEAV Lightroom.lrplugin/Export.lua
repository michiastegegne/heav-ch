local LrApplication = import 'LrApplication'
local LrDialogs = import 'LrDialogs'
local LrExportSession = import 'LrExportSession'
local LrFileUtils = import 'LrFileUtils'
local LrPathUtils = import 'LrPathUtils'
local LrTasks = import 'LrTasks'

LrTasks.startAsyncTask(function()
  local catalog = LrApplication.activeCatalog()
  local photos = catalog:getTargetPhotos()
  if not photos or #photos == 0 then
    LrDialogs.message('HEAV', 'Bitte zuerst die Fotos in Lightroom Classic markieren.', 'warning')
    return
  end
  local folders = LrDialogs.runOpenPanel { title='HEAV Exportordner wählen', canChooseDirectories=true, canChooseFiles=false, allowsMultipleSelection=false }
  local folder = folders and folders[1]
  if not folder then return end
  local session = LrExportSession {
    photosToExport = photos,
    exportSettings = {
      LR_export_destinationType = 'specificFolder',
      LR_export_destinationPathPrefix = folder,
      LR_format = 'JPEG',
      LR_jpeg_quality = 0.85,
      LR_export_colorSpace = 'sRGB',
      LR_size_doConstrain = true,
      LR_size_resizeType = 'longEdge',
      LR_size_maxWidth = 2560,
      LR_size_maxHeight = 2560,
      LR_size_units = 'pixels',
      LR_renamingTokensOn = false,
      LR_collisionHandling = 'rename',
    },
  }
  local completed, failed = 0, 0
  for _, rendition in session:renditions() do
    local success, path = rendition:waitForRender()
    if success then
      local photo = rendition.photo
      local uuid = tostring(photo:getRawMetadata('uuid') or ''):lower():gsub('[^0-9a-f%-]', '')
      local original = tostring(photo:getFormattedMetadata('fileName') or 'Foto'):gsub('%.[^.]+$', '')
      local stem = original:gsub('[^%w%-_]', '-'):sub(1, 72)
      local name = 'heav-' .. uuid .. '--' .. stem .. '.jpg'
      if (#uuid == 32 or #uuid == 36) and LrFileUtils.move(path, LrPathUtils.child(folder,name)) then
        completed = completed + 1
      else
        failed = failed + 1
      end
    else
      failed = failed + 1
    end
  end
  LrDialogs.message('HEAV Export', tostring(completed) .. ' Fotos bereit. Lade die JPEGs im HEAV-Projekt hoch und veröffentliche sie. ' .. (failed > 0 and tostring(failed) .. ' konnten nicht exportiert werden.' or ''), failed > 0 and 'warning' or 'info')
end)
