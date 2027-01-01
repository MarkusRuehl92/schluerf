# Schlürf

Ladepreise für E-Autos rund um Amberg, Hirschau und Weiden.

- `seite/` ist die Website. Alle Preise stehen in `seite/preise.json`.
- `seite/autos.json` ist die Autodatenbank: ein Datensatz je Auto. `id` bleibt fest, `akku_brutto`/`akku_netto` in kWh, `ac` alle erhältlichen Bordlader in kW, `ac_phasen` 1 bis 3, `dc_kw` mittlere Schnellladeleistung (0 = kein DC), `verbrauch` in kWh/100 km ab Akku, `start` der voreingestellte Ladestand in %. Jeder Datensatz braucht `quellen` und `geprueft`. `node werkzeug/test.mjs` prüft ihn.
- `werkzeug/preise-holen.mjs` holt montags und an jedem Monatsersten die Preise von Lidl, Kaufland, EWE Go, ADAC, LadeVerbundPlus und den Stadtwerken München. Ist eine Seite nicht lesbar oder ein Preis unplausibel, bleibt der alte Preis stehen.
- `werkzeug/offene-daten.mjs` holt täglich die Pflichtmeldungen der Betreiber (Preise ohne Karte, neue Säulen) von MobiData BW.
- Alle anderen Preise werden von Hand in `seite/preise.json` gepflegt.
- Sofort prüfen: Reiter „Actions“ → „Preise prüfen und Seite veröffentlichen“ → „Run workflow“.

Quellen: Betreiber-Meldungen über MobiData BW (NVBW, dl-de/by-2-0; EnBW AG und Eco-Movement CC BY 4.0), Ladesäulenregister der Bundesnetzagentur (CC BY 4.0), Karte TopPlusOpen © BKG 2026 (dl-de/by-2-0), Preise laut Angaben in der App.
- Für Plug-in-Hybride vergleicht die App Laden mit Benzin (`benzin_leer` in `seite/autos.json`). Der E10-Preis für Amberg kommt einmal am Tag von benzinpreis-aktuell.de und steht unter `sprit` in `seite/preise.json`.
- Verbrauch und Reichweite richten sich nach der Tagestemperatur (`wetter` in `seite/preise.json`, Open-Meteo.com, CC BY 4.0; Kurve `kalt` in `seite/rechner.js`).
