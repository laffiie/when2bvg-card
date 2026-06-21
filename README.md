# when2bvg Card

Ein Lovelace-Custom-Card für Home Assistant im **when2bvg**-Stil.

> *„Don't wanna miss your train?"* — die Karte zeigt dir nicht nur die nächsten
> Abfahrten, sondern per **Fußweg-Ampel**, *wann du losgehen musst*:
> 🟢 grün = noch Zeit · 🟡 gelb = jetzt los · 🔴 rot = zu spät.

Dunkles Dashboard-Layout, BVG-Linienfarben (U-/S-Bahn), Produkt-Badges,
Verspätungen (+/−), `jetzt`-Blinken, scrollender Richtungstext und
Farbsehschwäche-Modi — der Look der originalen
[when2bvg](https://github.com/laffiie/when2bvg)-Web-App, aber vollständig in
Home Assistant integriert.

![when2bvg](docs/screenshot.png)

## Datenquelle

Diese Karte rendert nur — die Abfahrtsdaten kommen aus der Integration
**[berlin_transport](https://github.com/vas3k/home-assistant-berlin-transport)**
(BVG/VBB). Jede konfigurierte Entität ist eine Haltestelle. Die Karte liest das
`departures`-Attribut der Sensoren, inkl. `walking_time` (für die Ampel),
`delay`, `color`, `cancelled`.

> ⚠️ **Zuerst die Integration installieren und einrichten** — ohne sie hat die
> Karte keine Daten. Die `walking_time` (Fußweg in Minuten) stellst du dort pro
> Haltestelle ein; sie steuert die Ampelfarben.

## 💿 Installation

### Über HACS (empfohlen)

1. HACS öffnen → oben rechts (drei Punkte) → **Benutzerdefinierte Repositories**.
2. Diese Repository-URL hinzufügen, Kategorie **Lovelace** / **Dashboard**.
3. „when2bvg Card" installieren.
4. Dashboard neu laden.

### Manuell

1. [`dist/when2bvg-card.js`](dist/when2bvg-card.js) in das `www/`-Verzeichnis
   deiner Home-Assistant-Konfiguration kopieren.
2. Dashboard → *Bearbeiten* → *Ressourcen verwalten* → neue Ressource:
   - URL: `/local/when2bvg-card.js`
   - Typ: **JavaScript-Modul**
3. Seite neu laden.

## 🛠️ Konfiguration

Per Visual-Editor (`Karte hinzufügen → when2bvg Card`) oder YAML:

```yaml
type: custom:when2bvg-card
title: when2bvg
entities:
  - sensor.stop_id_900000017101   # deine berlin_transport-Sensoren
  - sensor.u_mehringdamm
max_entries: 8
include_walking_time: true        # Fußweg-Ampel (grün/gelb/rot)
show_stop_name: true
show_delay: true
show_cancelled: true
show_relative_time: true          # Minuten bis Abfahrt
show_absolute_time: false         # zusätzliche Uhrzeit (HH:MM)
show_legend: true
badge_style: full                 # full | compact
theme: dark                       # dark | light | auto (HA-Theme übernehmen)
colorblind: "0"                   # 0 | D | P | T
```

### Optionen

| Option | Default | Beschreibung |
| --- | --- | --- |
| `entities` | – | Liste der `berlin_transport`-Sensoren (Pflicht). `entity` für einen einzelnen geht auch. |
| `title` | – | Kartentitel (Header). |
| `max_entries` | `8` | Maximale Anzahl Abfahrten je Haltestelle. |
| `include_walking_time` | `true` | Fußweg-Ampel aktivieren. Nutzt `walking_time` aus der Integration. |
| `show_stop_name` | `true` | Haltestellennamen als Überschrift. |
| `show_delay` | `true` | Verspätung `(+/−)` neben der Zeit. |
| `show_cancelled` | `true` | Ausgefallene Fahrten (durchgestrichen) anzeigen. |
| `show_relative_time` | `true` | Minuten bis Abfahrt (`5'`, `jetzt`). |
| `show_absolute_time` | `false` | Zusätzlich die Uhrzeit (`14:32`). |
| `show_legend` | `true` | Ampel-Legende am Fuß. |
| `badge_style` | `full` | `full` = Produkt + Linie, `compact` = nur Linie. |
| `theme` | `dark` | `dark`/`light` = when2bvg-Palette, `auto` = HA-Theme-Variablen. |
| `colorblind` | `"0"` | Farbsehschwäche-Modus: `0` aus, `D`/`P`/`T`. |

## 🎨 Styling

Die Linienfarben für Berliner U-/S-Bahn sind fest hinterlegt (authentischer
BVG-Look) und haben Vorrang vor der Farbe aus der Integration. Für eigene
Anpassungen lässt sich [card_mod](https://github.com/thomasloven/lovelace-card-mod)
verwenden.

## 👮 Lizenz

[MIT](LICENSE.md)
