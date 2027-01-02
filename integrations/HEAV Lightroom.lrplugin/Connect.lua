local LrBinding = import 'LrBinding'
local LrDialogs = import 'LrDialogs'
local LrFunctionContext = import 'LrFunctionContext'
local LrPrefs = import 'LrPrefs'
local LrView = import 'LrView'

LrFunctionContext.callWithContext('heavConnect', function(context)
  local prefs = LrPrefs.prefsForPlugin()
  local props = LrBinding.makePropertyTable(context)
  props.token = ''
  local f = LrView.osFactory()
  local view = f:column {
    bind_to_object = props,
    spacing = f:control_spacing(),
    f:static_text { title = 'Kopiere den Projektschlüssel aus HEAV → Kunde → Projekt → Lightroom.' },
    f:edit_field { value = LrView.bind('token'), width_in_chars = 68, password = true },
    f:static_text { title = 'Jedes Projekt hat einen eigenen Schlüssel. Du kannst mehrere Projekte verbinden.' },
  }
  if LrDialogs.presentModalDialog { title = 'HEAV mit Lightroom verbinden', contents = view, actionVerb = 'Verbinden' } == 'ok' then
    local token = tostring(props.token or ''):gsub('%s+', '')
    if token:match('^[a-fA-F0-9]+$') and #token == 64 then
      local known = tostring(prefs.tokens or prefs.token or '')
      if not known:find(token:lower(), 1, true) then
        prefs.tokens = (known == '' and '' or known .. '\n') .. token:lower()
      end
      prefs.token = nil
      LrDialogs.message('HEAV', 'Verbunden. Die Auswahl wird bei geöffnetem Lightroom regelmässig synchronisiert.', 'info')
    else
      LrDialogs.message('HEAV', 'Bitte den 64-stelligen Projektschlüssel aus HEAV einfügen.', 'warning')
    end
  end
end)
