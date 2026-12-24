# I Hate Money

Deine geteilten Budgets aus [I Hate Money](https://ihatemoney.org) in Gladys Assistant: wer in jedem
Projekt was schuldet, die Gesamtausgaben, die letzte Ausgabe, ein Szenenauslöser bei jeder neuen
Ausgabe und Szenenaktionen, die eine Ausgabe hinzufügen oder die Salden vorlesen.

Gegen einen echten I-Hate-Money-Server getestet, noch nicht mit Gladys: Rückmeldungen willkommen.
Nicht mit dem Projekt I Hate Money verbunden.

## Was du bekommst

- Ein **Gerät pro Projekt** (bis zu drei): der Saldo jedes Teilnehmers (positiv: der Teilnehmer
  bekommt Geld, negativ: er schuldet), die Gesamtausgaben, die letzte Ausgabe (Beschreibung, Betrag,
  Zahler) und ihr Betrag allein.
- Ein **Dashboard-Widget**: die Teilnehmer eines Projekts, grün, wenn sie Geld bekommen, und rot, wenn
  sie schulden, mit den Gesamtausgaben und der letzten Ausgabe.
- Ein **Szenenauslöser**: eine neue Ausgabe in einem Projekt, mit einem Filter darauf, wer sie bezahlt
  hat.
- Zwei **Szenenaktionen**: eine Ausgabe hinzufügen (von einem Teilnehmer bezahlt, für einige oder
  alle), die Salden als Satz zum Senden oder Vorlesen lesen.

## Voraussetzungen

- Gladys Assistant 5.1.0 oder neuer.
- Ein I-Hate-Money-Server, den Gladys erreicht: dein eigener Server (Docker-Image
  `ihatemoney/ihatemoney`, mit Version 7 getestet) oder die öffentliche Instanz
  `https://ihatemoney.org`.
- Für jedes Projekt: seine Kennung und sein privater Code oder ein Einladungslink.

## Konfiguration

### Kennung und Code finden

- Die **Kennung** eines Projekts steht in seiner Adresse: in `https://ihatemoney.org/wg/` ist es
  `wg`. Es ist auch der Name, den du zum Anmelden am Projekt eingibst.
- Der **private Code** ist das Passwort des Projekts, beim Anlegen gewählt.
- Ohne den Code geht auch ein **Einladungslink**: im Projekt **Leute einladen → Einladung
  verschicken**, kopiere den Link (er sieht aus wie `https://.../wg/join/WyJ...`) und füge ihn statt
  des Codes ein. Die Kennung kann dann leer bleiben. Der Link funktioniert nicht mehr, wenn sich der
  private Code des Projekts ändert.

Code und Link geben vollen Zugriff auf das Projekt: bewahre sie wie ein Passwort auf.

### Einstellungen

- **Serveradresse**: die Adresse der Weboberfläche, mit Port, zum Beispiel `http://192.168.1.20:8000`
  oder `https://ihatemoney.org`. Ohne `/api`.
- **Projekt 1, 2 und 3**: Kennung und privater Code (oder Einladungslink) jedes Projekts. Die Projekte
  2 und 3 sind optional; alle liegen auf demselben Server.
- **Leseintervall**: 2, 5 (Standard), 15 oder 30 Minuten. Jede Abfrage kostet zwei Anfragen pro
  Projekt.
- **Sprache der Namen und Sätze**: Namen der Funktionen (beim Hinzufügen eines Geräts festgelegt) und
  an die Szenen gesendete Sätze.

Speichere, klicke auf **Verbindung testen** und füge dann die Projekte im Tab **Entdecken** hinzu.

## Geräte

| Funktion                   | Bedeutung                                                            |
| -------------------------- | -------------------------------------------------------------------- |
| _Name eines Teilnehmers_   | Sein Saldo: positiv, wenn er Geld bekommt, negativ, wenn er schuldet |
| Gesamtausgaben             | Summe der Ausgaben des Projekts (ohne Rückzahlungen)                 |
| Letzte Ausgabe             | Beschreibung, Betrag und Zahler der zuletzt erstellten Ausgabe       |
| Betrag der letzten Ausgabe | Der Betrag, in der Währung des Projekts                              |

Alle Beträge sind in der Währung des Projekts. Euro, Dollar und Pfund haben ihre Einheit in Gladys;
bei einer anderen Währung (oder einem Projekt ohne Währung) wird ihr Code an den Namen des Geräts
angehängt. Die Salden sind die von I Hate Money berechneten, auf den Cent gerundet. Ein deaktivierter
Teilnehmer behält seine Funktion: er kann noch Geld schulden oder bekommen.

Ein später zum Projekt hinzugefügter Teilnehmer fügt eine Funktion hinzu: Gladys schlägt dann im Tab
**Entdecken** **Aktualisieren** für das Gerät vor.

## Dashboard-Widget

Füge das Widget **I-Hate-Money-Salden** zu einem Dashboard hinzu und wähle das Projekt in seinen
Einstellungen (leer: das erste konfigurierte Projekt, das zu Gladys hinzugefügt ist). Es zeigt die Teilnehmer, die größten Salden
zuerst (höchstens acht), die Gesamtausgaben, die letzte Ausgabe und die Uhrzeit der letzten Abfrage.
Gesamtausgaben und letzte Ausgabe lassen sich in den Einstellungen des Widgets ausblenden.

## Szenenauslöser

**I Hate Money: neue Ausgabe** löst aus, wenn einem Projekt eine Ausgabe hinzugefügt wird, bei der
nächsten Abfrage (standardmäßig 5 Minuten). Filter: das Projekt und der Name des Zahlers (so wie in
I Hate Money geschrieben). An die Szene weitergegebene Informationen: Beschreibung, Betrag, Währung,
bezahlt von, für wen, Projekt und ein fertiger Satz („Léo hat „Pizza“ in WG bezahlt: 36,90 €, für
alle.“).

Rückzahlungen lösen ihn nicht aus, ebenso wenig die von der Szenenaktion dieser Integration
hinzugefügten Ausgaben (eine Szene, die bei jeder neuen Ausgabe eine Ausgabe hinzufügt, liefe im Kreis).
Findet eine Abfrage mehr als fünf neue Ausgaben auf einmal (ein Import, ein langer Stillstand), lösen
nur die fünf neuesten aus.

## Szenenaktionen

- **I Hate Money: Ausgabe hinzufügen**: das Projekt, eine Beschreibung, ein Betrag (`12,50` oder
  `12.50`), der Zahler (Name eines Teilnehmers) und optional die Teilnehmer, für die sie ist, durch
  Kommas getrennt (leer: alle aktiven Teilnehmer). I Hate Money teilt die Ausgabe nach dem Gewicht der
  Teilnehmer, mit dem heutigen Datum, in der Währung des Projekts. Namen werden ohne Rücksicht auf
  Groß- und Kleinschreibung erkannt, und ohne Akzente, wenn kein anderer Teilnehmer passt. Ergebnis: ein
  Satz, die ID der Ausgabe und der Betrag.
- **I Hate Money: Salden lesen**: wer was in einem Projekt schuldet, oder in allen hinzugefügten
  Projekten (Feld leer), als ein Satz.

Eine Ausgabe hinzuzufügen ist immer erlaubt: das tut jeder, der den Code des Projekts hat. Dieselbe
Ausgabe zweimal innerhalb von zwei Minuten (eine zweimal gestartete Szene) wird abgelehnt. Bestätigt der
Server eine Ausgabe nicht (Zeitüberschreitung, Serverfehler), wird sie nie erneut gesendet: prüfe das
Projekt, bevor du es erneut versuchst.

## Szenenbeispiele

- Wenn in „WG“ eine Ausgabe hinzugefügt wird, ihren Satz über Telegram senden.
- Jeden Sonntagabend die Salden lesen und an den Haushalt senden.
- Über einen Knopf „Brot“ für 4,20, von dir bezahlt, für alle hinzufügen.

## Datenschutz und Daten

Die Integration spricht nur mit dem Server, dessen Adresse du angibst, mit dem privaten Code oder dem
Token des Einladungslinks. Gladys speichert sie in seiner Konfiguration; die Integration schreibt sie
nie in ihre Protokolle oder auf die Festplatte. Keine Weiterleitung wird befolgt: die Zugangsdaten gehen
nie an eine andere Adresse.

Unter `/data` behält sie die höchste gesehene Ausgaben-ID jedes Projekts (damit ein Neustart nichts
doppelt auslöst) und die IDs der Ausgaben, die ihre Szenenaktion in der letzten Woche hinzugefügt hat.
Die Protokolle enthalten Ausgaben-IDs, Projektnummern („project 1“) und Fehlerarten, nie eine
Projektkennung, einen Namen, einen Betrag oder eine Beschreibung. Die Kontakt-E-Mail des Projekts wird
nie behalten.

## Fehlerbehebung

- **„lehnt die Kennung oder den privaten Code ab“**: prüfe beide; I Hate Money sagt nicht, welche
  falsch ist. Ein Einladungslink funktioniert nicht mehr, wenn sich der private Code ändert.
- **„antwortet nicht wie ein I-Hate-Money-Server“**: die Adresse ist falsch, hat einen Pfad zu viel
  oder leitet weiter (zum Beispiel von `http://` zu `https://`): gib die endgültige Adresse an.
- **„antwortet nicht“**: der Server ist aus oder von Gladys aus nicht erreichbar; die letzten Werte
  bleiben erhalten.
- **Ein Teilnehmer fehlt**: er ist nach dem Hinzufügen des Geräts beigetreten: nutze **Aktualisieren**
  im Tab **Entdecken**.
- **„ist deaktiviert“**: I Hate Money lehnt eine Ausgabe ab, die von oder für einen deaktivierten
  Teilnehmer bezahlt wird.

## Grenzen

- Bis zu drei Projekte, alle auf demselben Server.
- Eine neue Ausgabe wird bei der nächsten Abfrage erkannt, nicht sofort (I Hate Money meldet nichts).
- Der Auslöser gilt nur für neue Ausgaben: eine geänderte oder gelöschte Ausgabe löst nichts aus (die
  Salden folgen bei der nächsten Abfrage).
- Die Szenenaktion fügt eine Ausgabe in der Währung des Projekts mit dem heutigen Datum hinzu; andere
  Währungen, Daten und Rückzahlungen gibst du in I Hate Money ein.
- Gegen einen echten I-Hate-Money-Server getestet (Version 7, in Docker), noch nicht mit Gladys:
  Rückmeldungen im Forum willkommen.
