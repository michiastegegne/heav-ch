# HEAV CRM: Kunden, Projekte und Portale

Stand: 9. Dezember 2026

## Entscheidung

Die Beziehung gehört zum Kunden, die konkrete Arbeit zum Projekt. Das Portal ist die freigegebene Kundensicht auf beides. Uploads werden im gewählten Kunden oder Projekt als Entwurf angelegt. Ein Klick auf „Veröffentlichen“ entscheidet über Sichtbarkeit und Benachrichtigung; Upload allein verschickt keine E-Mail.

## Navigation und Reihenfolge

1. **Übersicht:** offene Arbeit, fällige Rechnungen und aktuelle Projekte. Von hier direkt zum Projekt.
2. **Kunden:** durchsuchbares Verzeichnis. Klick auf einen Kunden öffnet dessen Bereich. Kontakt, Projekte, offene Rechnungen, Dateien und Zugänge liegen dort zusammen. „Kundenakte“ öffnet die ausführlichen Stammdaten und Historie.
3. **Projekte:** Arbeitsliste und Board. Jedes Projekt gehört zu genau einem Kunden. Von der Projektliste direkt in den Projektbereich; „Projektablauf“ zeigt Tasks und Deliverables.
4. **Rechnungen / Offerten:** globale Arbeitslisten für Büroarbeit. In der Kundenakte erscheinen dieselben Dokumente im Beziehungskontext.
5. **Kundenportale:** Verzeichnis aller Kundenportale und eingehende Zugangsanfragen. Kein globaler Upload. Die Karten öffnen denselben Kundenbereich wie das Kundenverzeichnis.
6. **E-Mail / Aktivität / Verwaltung:** Vorlagen, Ereignisse und Einstellungen; nicht Teil der täglichen Medienabgabe.

## Kundenbereich

- Kopf: Kunde, Kontakt und eindeutige Aktionen „Kundenakte“, „Zugang einladen“, „Datei hochladen“.
- Kontext: Projektanzahl, offene Rechnungen, Zugang und veröffentlichte Dateien.
- Projekte: Karten führen in den Projektbereich; der Kunde kann auch Dateien ohne Projekt haben.
- Dateien: alle Dateien dieses Kunden mit Entwurf-/Veröffentlicht-Status, Titel, Download, Cover, Rückzug und Löschen.
- Zugänge: nur Mitglieder und Einladungen dieses Kunden; Aktivität und Reviews ebenfalls kundenbezogen.

## Projektbereich

- Brotkrumen `Kundenportale / Kunde / Projekt` erlauben eindeutige Rücknavigation.
- Kopf: Projektstatus, Beschreibung, Anzahl Entwürfe und veröffentlichte Dateien.
- „Projektablauf“ öffnet Tasks und Deliverables; „Datei hochladen“ ist bereits auf Kunde und Projekt eingestellt.
- Dateiablauf: auswählen → hochladen → als Entwurf prüfen → Titel/Cover/Downloadrechte anpassen → einzeln oder gesammelt veröffentlichen → optionale E-Mail. Rückzug bleibt möglich.

## Grenzen und nächste Schritte

- Kunden- und Projektbereiche sind unter `/studio?view=portal&customer=…&project=…` direkt verlinkbar. Die Navigation unterstützt Browser-Zurück. Eine spätere Migration auf eigene Pfad-Routen bleibt möglich.
- Die bestehende Kundenakte und der bestehende Projektablauf sind noch Fullscreen-Dialoge. Bei einer späteren Router-Migration sollen sie zu Detailseiten werden, ohne die Fachlogik zu duplizieren.
- Kundenspezifische Domains werden erst nach einem sauberen Routing- und DNS-Konzept freigeschaltet. Portalzugriff bleibt serverseitig durch Memberships geschützt.

## Quellen für die Entscheidung

- Pixieset, „Using projects to organize your client work“: https://help.pixieset.com/hc/en-us/articles/24724197072397-Using-projects-to-organize-your-client-work
- Pixieset, „Linking a collection to a Studio Manager contact“: https://help.pixieset.com/hc/en-us/articles/39510831561101-Linking-a-collection-to-a-Studio-Manager-contact
- HoneyBook, „Share the client portal with your clients“: https://help.honeybook.com/en/articles/11156624-share-the-client-portal-with-your-clients
