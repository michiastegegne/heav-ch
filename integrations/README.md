# Lightroom Classic × HEAV

Das installierte Adobe Lightroom (Cloud) unterstützt dieses Classic-Zusatzmodul nicht. Die Fotoauswahl im HEAV-Kundenportal und die CSV-Auswahlliste funktionieren unabhängig davon. Die CSV enthält je Bild einen Suchbegriff, mit dem es sich in Lightroom (Cloud) finden lässt. Eine automatische Rückschreibung in die Cloud-App benötigt eine Adobe-Partnerintegration; die Adobe-API ist nicht frei für beliebige Apps zugänglich.

1. Den Ordner `HEAV Lightroom.lrplugin` in Lightroom Classic über **Datei → Zusatzmodul-Manager → Hinzufügen** installieren.
2. Fotos auswählen und **Bibliothek → Zusatzmoduloptionen → HEAV: Fotos für Portal exportieren** nutzen. Die JPEGs enthalten eine dauerhafte Lightroom-ID im Namen. Die Originaldateien bleiben unverändert.
3. Im HEAV CRM das Kundenprojekt öffnen, die JPEGs als Bilder hochladen und veröffentlichen. Der Kunde kann sie im Portal auswählen.
4. Im selben HEAV-Projekt **Lightroom verbinden** anklicken und den einmal angezeigten Projektschlüssel kopieren. In Lightroom **HEAV: Projekt verbinden** öffnen und den Schlüssel einfügen.
5. Die Auswahl erscheint nach **HEAV: Kundenauswahl jetzt synchronisieren** oder spätestens fünf Minuten später in einer eigenen Lightroom-Sammlung. Normale Flaggen, Sterne und andere Sammlungen werden nicht verändert.

Ein Schlüssel gilt pro Projekt und Lightroom-Installation. Ein neu erzeugter Schlüssel widerruft den bisherigen; im CRM kann die Verbindung jederzeit getrennt werden. Bereits hochgeladene Bilder ohne HEAV-ID können weiterhin im Portal ausgewählt werden, sind aber nicht eindeutig mit einem Lightroom-Original verknüpft. Diese Bilder bitte mit dem Zusatzmodul erneut exportieren und hochladen.
