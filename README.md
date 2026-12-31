# Schlürf

Ladepreise für E-Autos rund um Amberg, Hirschau und Weiden.

- `seite/` ist die Website. Alle Preise stehen in `seite/preise.json`.
- `werkzeug/preise-holen.mjs` holt montags und an jedem Monatsersten die Preise von Lidl, Kaufland, EWE Go, ADAC, LadeVerbundPlus und den Stadtwerken München. Ist eine Seite nicht lesbar oder ein Preis unplausibel, bleibt der alte Preis stehen.
- `werkzeug/offene-daten.mjs` holt täglich die Pflichtmeldungen der Betreiber (Preise ohne Karte, neue Säulen) von MobiData BW.
- Alle anderen Preise werden von Hand in `seite/preise.json` gepflegt.
- Sofort prüfen: Reiter „Actions“ → „Preise prüfen und Seite veröffentlichen“ → „Run workflow“.

Quellen: Betreiber-Meldungen über MobiData BW (NVBW, dl-de/by-2-0; EnBW AG und Eco-Movement CC BY 4.0), Ladesäulenregister der Bundesnetzagentur (CC BY 4.0), Karte TopPlusOpen © BKG 2026 (dl-de/by-2-0), Preise laut Angaben in der App.
