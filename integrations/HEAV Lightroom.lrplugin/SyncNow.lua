local LrDialogs = import 'LrDialogs'
local LrTasks = import 'LrTasks'
LrTasks.startAsyncTask(function()
  local count, message = require('Sync').run()
  LrDialogs.message('HEAV Kundenauswahl', message, count > 0 and 'info' or 'warning')
end)
