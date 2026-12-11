local LrApplication = import 'LrApplication'
local LrHttp = import 'LrHttp'
local LrPrefs = import 'LrPrefs'

local M = {}
local running = false
local endpoint = 'https://bkazlpqjvbuhwmjcwexn.supabase.co/functions/v1/lightroom-sync'

local function syncProject(catalog, photosById, token)
  local body = LrHttp.get(endpoint, {{field='Authorization', value='Bearer ' .. token}}, 30)
  if not body then return nil, 'Netzwerkverbindung fehlgeschlagen.' end
  local project = body:match('^HEAV%-LIGHTROOM%-1\t([0-9a-f%-]+)\n')
  if not project then return nil, 'Projektschlüssel widerrufen oder Verbindung nicht verfügbar.' end
  local wanted = {}
  for line in body:gmatch('[^\r\n]+') do
    if not line:match('^HEAV%-LIGHTROOM%-1\t') then
      local uuid = line:match('^([^\t]*)\t')
      if uuid and #uuid > 0 then wanted[uuid:lower()] = true end
    end
  end
  local selected, missing = {}, 0
  for uuid in pairs(wanted) do
    if photosById[uuid] then selected[#selected + 1] = photosById[uuid] else missing = missing + 1 end
  end
  local collectionName = 'HEAV Kundenauswahl ' .. project:sub(1, 8)
  catalog:withWriteAccessDo('HEAV Kundenauswahl aktualisieren', function()
    local collection = catalog:createCollection(collectionName, nil, true)
    local previous = {}
    for _, photo in ipairs(collection:getPhotos()) do previous[photo] = true end
    local keep, add = {}, {}
    for _, photo in ipairs(selected) do
      keep[photo] = true
      if not previous[photo] then add[#add + 1] = photo end
    end
    local remove = {}
    for photo in pairs(previous) do if not keep[photo] then remove[#remove + 1] = photo end end
    if #remove > 0 then collection:removePhotos(remove) end
    if #add > 0 then collection:addPhotos(add) end
  end)
  return #selected, tostring(#selected) .. ' in «' .. collectionName .. '»' .. (missing > 0 and (' · ' .. tostring(missing) .. ' nicht im Katalog') or '')
end

function M.run()
  if running then return 0, 'Synchronisation läuft bereits.' end
  local prefs = LrPrefs.prefsForPlugin()
  local tokens = tostring(prefs.tokens or prefs.token or '')
  if tokens == '' then return 0, 'Zuerst HEAV: Projekt verbinden wählen.' end
  running = true
  local ok, total, message = pcall(function()
    local catalog = LrApplication.activeCatalog()
    local photosById = {}
    for _, photo in ipairs(catalog:getAllPhotos()) do
      local uuid = photo:getRawMetadata('uuid')
      if uuid then photosById[tostring(uuid):lower()] = photo end
    end
    local count, results = 0, {}
    for token in tokens:gmatch('[a-fA-F0-9]+') do
      if #token == 64 then
        local synced, detail = syncProject(catalog, photosById, token:lower())
        if synced then count = count + synced end
        results[#results + 1] = detail
      end
    end
    return count, table.concat(results, '\n')
  end)
  running = false
  if not ok then return 0, tostring(total) end
  return total, message
end
return M
