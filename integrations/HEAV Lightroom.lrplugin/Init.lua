local LrTasks = import 'LrTasks'
local LrPrefs = import 'LrPrefs'
LrTasks.startAsyncTask(function()
  while true do
    LrTasks.sleep(300)
    local prefs = LrPrefs.prefsForPlugin()
    if prefs.tokens or prefs.token then pcall(function() require('Sync').run() end) end
  end
end)
