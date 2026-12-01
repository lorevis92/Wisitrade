# Analisi del 30 novembre 2026

Cosa è successo lunedì 30/11 nel Reale Bitget e Bitunix e nella Simulazione dello stesso giorno, e se si poteva cogliere meglio il guadagno quando c'era. **Solo analisi:** nessuna regola né comportamento del Reale o della Simulazione è cambiato.

Regole e parametri citati sono descritti in docs/strategie-entrata-uscita.md.

## Fonti e come sono calcolati i numeri

- **Trade del Reale** (`wt_positions`, campo `exchange`):
  - prezzi eseguiti veri;
  - per Bitget anche le uscite vere dallo storico dell'exchange (dopo la correzione del 30/11, docs/capitale-e-liquidita.md);
  - prezzi letti al segnale e all'uscita;
  - massimi e minimi registrati con la posizione aperta (`rec.mx`).
- **Candele da 1 minuto dell'archivio** di ogni exchange per il 30/11.
- **Totale della giornata:** trade chiusi più posizioni aperte, alla chiusura di ogni minuto.
- **Guadagno massimo e peggior momento di un trade:** il prezzo più favorevole e quello più sfavorevole toccati dopo l'entrata, in USDT e in unità di volatilità.
  - Sono massimi sulle candele: non è detto che si potessero incassare.
- **Uscite vicine:** ogni trade è stato rifatto con il motore (`stepBar`) sulle candele del giorno, con la preparazione del mattino. Si misura quanto il prezzo si è avvicinato al livello d'uscita (stop o stop che segue), in unità.
- **Simulazione e regole alternative dello stesso giorno:**
  - motore della Simulazione con le regole del Reale, il capitale del giorno e lo slittamento misurato (entrata dalla soglia);
  - le idee nuove usano una copia del motore con gli agganci per provarle, solo nella cartella di lavoro.
- **Bitunix:** le impostazioni del giorno non erano registrate (`dayset`). Sono state usate quelle del conto, identiche a quelle del 27/11.

## 1. Bitget

**Capitale dedicato:** 62,40 USDT. Ogni trade ha margine 6,24 × leva 5 = circa 31 USDT. **10 trade, tutti entrati tra le 9:30:03 e le 9:30:31** con il controllo veloce. Risultato netto **−0,51 USDT**.

### Il totale della giornata minuto per minuto

| Ora (New York) | Totale (USDT) | Posizioni aperte |
|---|---:|---:|
| 9:30 | −0,72 | 10 |
| 9:35 | +1,34 | 8 |
| **9:39** | **+2,79 (massimo)** | 7 |
| 9:40 | +1,92 | 7 |
| 9:45 | +0,11 | 5 |
| 9:50 | −0,05 | 4 |
| 10:00 | +0,44 | 4 |
| 10:15 | +1,48 | 4 |
| 10:30 | +1,97 | 4 |
| 10:45 | +1,08 | 4 |
| 11:00 | +0,68 | 4 |
| **11:24** | **−1,15 (minimo)** | 4 |
| 12:00 | −0,41 | 4 |
| 13:00 | −0,46 | 4 |
| 14:00 | +0,01 | 4 |
| 15:00 | −0,47 | 4 |
| 16:00 | −0,51 (chiusura) | 0 |

**Il totale ha cambiato segno 36 volte durante la giornata:** 9:32, 9:46–9:57, 10:57–11:52, 12:36–15:30.

**Cosa è successo:**

1. **9:30–9:39, la salita:**
   - i long NBIS, COHR, SHAZ e IREN salgono subito;
   - SECZ (short) va in guadagno;
   - il totale arriva a **+2,79 alle 9:39**.
2. **9:35–9:45, la discesa:**
   - SHAZ e COHR chiudono alle 9:35 per «ritracciamento», NBIS alle 9:38. SHAZ restituisce quasi tutto il suo massimo (+1,70 → −0,02);
   - DJT (short) va contro: tocca lo stop sull'exchange alle 9:46 (**−2,06**);
   - IREN chiude bene alle 9:45 per «nessuna conferma» (**+3,35**).
   - Alle 9:45 il totale è sceso a +0,11.
3. **Dalle 9:46 alla chiusura:** restano aperti **quattro short, tutti in perdita**: USAR, CYPH, TTWO, AVGO.
   - Non hanno mai raggiunto mezza unità di guadagno, quindi lo stop che segue non si è mai attivato.
   - Alla conferma delle 9:45 erano senza conferma ma in perdita: la regola li tiene aperti.
   - Lo stop (1,5 unità) non è mai stato toccato. CYPH ci è arrivato a 0,08 unità alle 11:24.
   - Il totale ha oscillato intorno allo zero per tutto il giorno, seguendo il prezzo di questi quattro.
   - Alla chiusura delle 15:59 hanno perso insieme **−4,02 USDT**.

### Trade per trade

| Titolo | Lato | Entrata | Prezzo | Slittamento d'entrata (dalla soglia · dal prezzo letto) | Guadagno massimo (unità, ora) | Peggior momento (unità, ora) | Uscita | Ora · prezzo | Slittamento d'uscita | Commissioni | Netto |
|---|---|---|---:|---:|---:|---:|---|---|---:|---:|---:|
| USAR | short | veloce 9:30:03 | 6,660 | −0,06% · −0,30% | 0,00 (0,00, 9:30) | −1,55 (−0,94, 10:01) | chiusura | 15:59:13 · 6,760 | +0,15% | 0,038 | −0,51 |
| CYPH | short | veloce 9:30:07 | 1,638 | +1,21% · +0,93% | +0,22 (+0,14, 10:31) | −2,20 (−1,42, 11:24) | chiusura | 15:59:17 · 1,7295 | +0,05% | 0,038 | −1,76 |
| DJT | short | veloce 9:30:11 | 3,8078 | +0,80% · +0,03% | +0,03 (+0,03, 9:31) | −2,02 (−1,73, 9:45) | stop loss (Bitget) | 9:46:17 · 4,055 | +0,50% | 0,039 | −2,06 |
| SECZ | short | veloce 9:30:13 | 6,658 | +0,56% · +0,25% | +0,92 (+0,65, 9:40) | −0,71 (−0,50, 9:34) | ritracciamento | 9:42:18 · 6,552 | +0,46% | 0,037 | +0,46 |
| NBIS | long | veloce 9:30:16 | 91,15 | +0,21% · +0,02% | +1,81 (+0,93, 9:35) | 0,00 | ritracciamento | 9:38:20 · 94,53 | −0,22% | 0,038 | +1,11 |
| TTWO | short | veloce 9:30:19 | 228,61 | +0,02% · −0,17% | +0,14 (+0,12, 9:34) | −1,33 (−1,21, 15:55) | chiusura | 15:59:15 · 237,91 | −0,15% | 0,036 | −1,25 |
| AVGO | short | veloce 9:30:21 | 319,92 | +0,20% · +0,02% | 0,00 | −0,92 (−1,20, 13:19) | chiusura | 15:59:16 · 325,20 | +0,12% | 0,035 | −0,51 |
| SHAZ | long | veloce 9:30:24 | 19,92 | +2,15% · −0,25% | +1,70 (+0,70, 9:35) | −0,37 (−0,15, 9:30) | ritracciamento | 9:35:27 · 19,93 | +0,50% | 0,037 | −0,02 |
| IREN | long | veloce 9:30:28 | 13,874 | +0,17% · +0,17% | +3,50 (+1,80, 9:45) | −0,04 (−0,02, 9:30) | nessuna conferma | 9:45:36 · 15,381 | +0,21% | 0,039 | +3,35 |
| COHR | long | veloce 9:30:31 | 237,08 | +0,11% · −0,09% | +0,97 (+0,72, 9:35) | 0,00 | ritracciamento | 9:35:26 · 242,51 | +0,03% | 0,037 | +0,67 |

Lo slittamento è in % del prezzo: positivo = peggio per te.

**Slittamento d'entrata:**
- dalla soglia: in media +0,53%;
- dal prezzo letto: in media +0,06%.

Quasi tutto il costo viene dal tempo tra la soglia e il prezzo letto: su SHAZ +2,15%, su CYPH +1,21%, su DJT +0,80%. Su questi titoli sottili il prezzo salta oltre la soglia in un secondo.

### Guadagno restituito

**«Restituito»** = guadagno massimo del trade − guadagno lordo all'uscita (se positivo). Non conta la perdita oltre il prezzo d'entrata.

| | Bitget | Bitunix |
|---|---:|---:|
| Somma dei guadagni massimi dei singoli trade | 9,28 | 4,67 |
| Restituito prima dell'uscita | 3,52 (38%) | 1,84 (39%) |
| Massimo del totale della giornata (tutti insieme) | +2,79 alle 9:39 | +2,74 alle 13:00 |
| Risultato finale | −0,51 | +2,02 |

**Bitget:**
- SHAZ ha restituito 1,68 dei 1,70 di massimo.
- NBIS ha restituito 0,66, SECZ 0,42, COHR 0,26 e IREN solo 0,11.

**Il punto vero non è il guadagno restituito dai trade buoni** (3,52), ma le perdite dei trade che non sono mai andati in guadagno:
- **DJT:** −2,06;
- **i quattro short tenuti fino alla chiusura:** −4,02.

La somma dei guadagni massimi (9,28) non si poteva incassare tutta: i massimi dei singoli trade sono in momenti diversi.

### Uscite scattate, in ordine

| Ora | Trade | Uscita |
|---|---|---|
| 9:35:26 | COHR | ritracciamento (protezione del guadagno: il massimo era +0,72 unità) |
| 9:35:27 | SHAZ | ritracciamento (massimo +0,70 unità, uscita vicino al prezzo d'entrata) |
| 9:38:20 | NBIS | ritracciamento |
| 9:42:18 | SECZ | ritracciamento |
| 9:45:36 | IREN | nessuna conferma (volume 0,73 × il normale, in guadagno) |
| 9:46:17 | DJT | stop loss sull'exchange |
| 15:59 | USAR, CYPH, TTWO, AVGO | chiusura di fine giornata |

### Uscite vicine che non sono scattate

- **Stop loss:**
  - CYPH ci è arrivato a 0,08 unità alle 11:24;
  - TTWO a 0,29 unità alle 15:55;
  - AVGO a 0,30 unità alle 13:19;
  - USAR a 0,56 unità alle 10:01.
  - Sono rimasti appena sotto lo stop per tutto il giorno: lo stop a 1,5 unità non li ha chiusi e la chiusura delle 15:59 li ha presi vicino ai minimi.
- **Livello d'uscita di IREN:** il prezzo ci è arrivato a 0,20 unità alle 9:37, senza toccarlo. Poi è risalito fino all'uscita delle 9:45 a +3,35.
- **Conferma delle 9:45:** 5 trade erano senza conferma ma in perdita, quindi la regola non li ha chiusi: USAR, CYPH, DJT, TTWO, AVGO. Insieme hanno fatto **−6,09 USDT**. Nessun trade aperto alle 9:45 aveva la conferma.

### Contributo dei gruppi

| Gruppo | Trade | Netto |
|---|---:|---:|
| Uscita a fine giornata (chiusura) | 4 | −4,02 |
| Stop loss sull'exchange | 1 | −2,06 |
| Ritracciamento | 4 | +2,22 |
| Nessuna conferma | 1 | +3,35 |
| Short | 6 | −5,62 |
| Long | 4 | +5,11 |
| Durata meno di 20 minuti | 6 | +3,51 |
| Aperti fino alla chiusura | 4 | −4,02 |

**Per titolo:** IREN +3,35, NBIS +1,11, COHR +0,67, SECZ +0,46, SHAZ −0,02, USAR −0,51, AVGO −0,51, TTWO −1,25, CYPH −1,76, DJT −2,06. Tutte le entrate sono veloci, nel primo minuto.

### Simulazione dello stesso giorno

**Risultato:** con le stesse regole la Simulazione fa **+2,13**, con 10 trade.

**Titoli diversi:**
- **la Simulazione prende:** COHR, SHAZ, ASTS, AXTI, NBIS, BMNR, IREN, MRNA, TTWO, USAR;
- **il Reale prende invece:** CYPH, DJT, SECZ, AVGO.
- Il motivo: il limite di 10 trade al giorno si riempie nei primi 30 secondi. Il Reale prende i titoli che al secondo rompono per primi, la Simulazione decide su candele da 1 minuto e ordine della lista.

**Quanto pesa la scelta dei titoli:**
- nel Reale 50 segnali sono stati scartati per «limite posizioni al giorno», tra cui ASTS, BMNR, AXTI e MRNA;
- la differenza tra Reale e Simulazione (−0,51 contro +2,13) viene soprattutto da qui: DJT (−2,06) e CYPH (−1,76) nel Reale, contro ASTS (−2,42) e titoli migliori nella Simulazione.

## 2. Bitunix (per confronto)

**Capitale dedicato:** 57,91 USDT. **10 trade** tra le 9:31 e le 9:52. Risultato netto **+2,02 USDT**.

**Il totale della giornata:**
- **minimo:** −0,30 alle 9:39, l'unico momento in negativo (sotto zero dalle 9:37 alle 9:40);
- **dalle 9:45:** sempre in positivo;
- **massimo:** +2,74 alle 13:00;
- **chiusura:** +2,02.

| Ora | 9:35 | 9:39 | 9:45 | 10:00 | 10:30 | 11:00 | 12:00 | 13:00 | 14:00 | 15:00 | 16:00 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Totale | +1,44 | −0,30 | +1,49 | +1,23 | +1,77 | +2,09 | +2,26 | **+2,74** | +2,23 | +2,24 | +2,02 |

| Titolo | Lato | Entrata | Slittamento (soglia · letto) | Guadagno massimo | Uscita | Netto |
|---|---|---|---:|---:|---|---:|
| MSTR | long | 9:31:12 · 79,75 | +0,21% · +0,16% | +0,89 (0,82 u) | ritracciamento 9:51 | +0,57 |
| MU | long | 9:31:15 · 681,96 | −0,01% · −0,07% | +0,43 | nessuna conferma 9:45 | +0,22 |
| COIN | long | 9:31:24 · 107,36 | −0,10% · −0,13% | +0,41 | nessuna conferma 9:45 | +0,33 |
| CRCL | long | 9:31:37 · 49,53 | +0,08% · +0,02% | +0,48 | nessuna conferma 9:45 | +0,37 |
| USAR | long | 9:31:42 · 6,75 | −0,05% · −0,15% | +0,64 | nessuna conferma 9:45 | +0,27 |
| TSLA | short | 9:32:30 · 410,67 | +0,19% · +0,13% | +0,21 | nessuna conferma 9:45 | +0,06 |
| QCOM | short | 9:34:10 · 178,36 | +0,03% · +0,01% | +0,45 | nessuna conferma 9:45 | +0,20 |
| INTC | long | 9:35:43 · 58,86 | +0,13% · +0,10% | +0,39 (alle 12:59) | chiusura 15:59 | +0,17 |
| AMD | long | 9:35:51 · 437,13 | +0,13% · +0,10% | +0,05 | chiusura 15:59 | −0,56 |
| BNC | short | 9:52:42 · 2,98 | +0,27% · +0,27% | +0,71 | ritracciamento 10:38 | +0,39 |

**Differenze rispetto a Bitget:**
- **Slittamento:** è piccolo (in media +0,09% dalla soglia).
- **Conferma delle 9:45:** quasi tutti i trade erano in guadagno ma senza conferma, quindi la regola li ha chiusi tutti insieme (6 trade, +1,45). Solo MSTR aveva la conferma ed è uscito dopo con lo stop che segue.
- **Trade tenuti fino alla chiusura:** INTC e AMD (−0,40 insieme).
- **Uscita vicina:** INTC si è avvicinato quattro volte al livello di resistenza (massimo 5 giorni 59,82) tra le 12:15 e le 13:00, fino a 0,10 unità, senza toccarlo.
- **Entrate saltate:** 3 per «saldo disponibile su Bitunix insufficiente», tra cui BE. Il saldo libero del conto non bastava per il margine: probabilmente c'era margine impegnato fuori dalla strategia.

**Simulazione dello stesso giorno:** **−1,04**. Prende ASTS short (stop, −2,17) e META long (stop, −0,65). Il Reale li aveva scartati: ASTS per «massimo 5 giorni troppo vicino», perché al secondo ha visto prima la rottura al rialzo, e META per «massimo di ieri troppo vicino». Qui il Reale ha fatto meglio della Simulazione.

## 3. Regole alternative sullo stesso giorno

**Come sono calcolate:**
- Simulazione del 30/11 con le regole del Reale, il capitale del giorno e lo slittamento misurato; cambia una regola alla volta.
- Su Bitget i titoli presi dalla Simulazione non sono gli stessi del Reale (vedi sopra), quindi questi numeri dicono come cambiano le uscite, non cosa avrebbe fatto il Reale.

| Regola | Bitget: trade | Bitget: netto | Bitunix: trade | Bitunix: netto |
|---|---:|---:|---:|---:|
| **Regole del Reale (Simulazione)** | 10 | **+2,13** | 10 | **−1,04** |
| Senza freno | 10 | +2,13 | 10 | −1,04 |
| Metà subito a +1 unità | 10 | +1,48 | 10 | −1,04 |
| Metà subito a +1,5 unità | 10 | +1,96 | 10 | −1,04 |
| Metà subito a +2 unità | 10 | +2,13 | 10 | −1,04 |
| Stop che segue 0,75 | 10 | +2,13 | 10 | −1,04 |
| Stop che segue 1,5 | 10 | +2,13 | 10 | −1,04 |
| Protezione guadagno 25% | 10 | +2,89 | 10 | −1,43 |
| Protezione guadagno 60% | 10 | +1,34 | 10 | −1,19 |
| Senza protezione guadagno | 10 | +4,16 | 10 | −2,00 |
| Senza «nessuna conferma» | 10 | +1,14 | 10 | −1,11 |
| Stop al prezzo d'entrata dopo +1 unità | 10 | +2,13 | 10 | −1,04 |
| Trade fermi: chiudi se in perdita dopo 60 min | 10 | +1,53 | 10 | −1,90 |
| Uscita a tempo 10:30 | 10 | +1,45 | 10 | −2,23 |
| Uscita a tempo 11:30 | 10 | +0,80 | 10 | −1,75 |
| Blocco del guadagno della giornata da +1% (chiude se restituisce metà) | 10 | +0,27 | 10 | −1,04 |
| Blocco del guadagno della giornata da +2% (chiude se restituisce il 40%) | 10 | +0,27 | 10 | −1,04 |
| Niente nuove entrate dopo +1% (se restituisce il 30%) | 10 | +2,13 | 10 | −1,04 |
| 5 posizioni aperte insieme (margine = capitale / 5) | 11 | +11,16 | 5 | −5,69 |
| 8 posizioni aperte insieme | 17 | +5,96 | 11 | −0,93 |

**Su un giorno solo non si conclude niente.** Per esempio:
- «5 posizioni insieme» fa +11,16 su Bitget e −5,69 su Bitunix lo stesso giorno;
- «senza protezione guadagno» fa +4,16 su Bitget e −2,00 su Bitunix.

Le stesse idee, su molti mesi, sono nella sezione 4.

**Due cose del 30/11 si vedono comunque:**
- **Le uscite a tempo e il blocco del guadagno della giornata, quel giorno, avrebbero fatto peggio:** il totale scendeva e risaliva più volte, e chiudere dopo un massimo avrebbe fissato un punto basso.
- **«Stop al prezzo d'entrata dopo +1 unità» non cambia niente,** perché lo fa già la protezione del guadagno: da 0,5 unità di guadagno in su il livello d'uscita è sopra il prezzo d'entrata.

## 4. Idee per cogliere meglio i guadagni

**Solo proposte, nessuna è applicata.**

### Come sono state provate

- **Motore:** quello della Simulazione. Le idee nuove sono in una copia con agganci, nella cartella di lavoro: non nel codice dell'app.
- **Regole di partenza:** quelle del Reale di ogni exchange.
- **Titoli:** gli operabili di oggi del Reale (32 Bitunix, 111 Bitget).
- **Costi veri:** commissione 0,06% per lato e slittamento misurato nel Reale per tipo, con l'entrata dalla soglia (Bitunix 0,180%, Bitget 0,613%; docs/capitale-e-liquidita.md).
- **Dimensione fissa:** margine 10% di 300 USDT, leva 5x, quindi 150 USDT per trade. Così i giorni si confrontano tra loro.
  - La perdita massima totale è spenta, perché si confrontano le idee e non si vuole che la simulazione si fermi.
  - Freno 8% e perdita giornaliera 10% restano come nel Reale.
- **Finestra più lunga disponibile:**
  - **Bitunix:** dal 9/3/2026, inizio dell'archivio, al 30/11/2026: 181 giorni di borsa.
  - **Bitget:** dal 3/11/2025 al 30/11/2026: 272 giorni. Prima la liquidità dei perpetui Bitget era troppo bassa (docs/multi-exchange.md).

**Colonne:**
- **Netto e calo massimo:** in USDT, con trade da 150 USDT, su una base di riferimento di 300 USDT.
- **Prima metà · seconda metà:** il periodo diviso in due. Se un'idea migliora in tutte e due le metà è più credibile.
- **Giorni del Reale:** solo i giorni in cui il Reale era acceso (Bitunix dal 9/11, Bitget dal 18/11), sempre simulati.
- **Giorni meglio · peggio:** giorni in cui l'idea fa meglio o peggio della regola di oggi, di almeno 0,01 USDT.
- **Differenza media al giorno ± errore standard, e t = differenza / errore:**
  - **con |t| sotto 2 il campione non basta per concludere:** la differenza può essere caso;
  - con |t| sopra 2 la differenza è probabilmente vera.

**Dati veri del Reale:** il Reale è acceso da 15 giorni di borsa su Bitunix e da 9 su Bitget. È troppo poco per giudicare un'idea: le colonne «giorni del Reale» servono solo a vedere se il periodo recente va nella stessa direzione.

**Bitunix** · 09/03/2026 – 30/11/2026 · 181 giorni di borsa · 32 titoli

| Idea | Trade | Netto (USDT) | Calo massimo (USDT) | Profit factor | Prima metà · seconda metà | Giorni del Reale | Giorni meglio · peggio | Differenza media al giorno ± errore (t) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Regole del Reale (riferimento)** | 1593 | +184,7 | 118 | 1,10 | +79 · +106 | +25,2 | — | — |
| Senza freno | 1593 | +155,6 | 146 | 1,08 | +83 · +72 | +24,9 | 2 · 4 | −0,16 ± 0,21 (−0,8) |
| Metà subito a +1 unità | 1593 | +177,1 | 121 | 1,10 | +82 · +95 | +29,2 | 67 · 46 | −0,04 ± 0,08 (−0,5) |
| Metà subito a +1,5 unità | 1593 | +186,6 | 113 | 1,10 | +82 · +105 | +28,8 | 33 · 18 | +0,01 ± 0,05 (0,2) |
| Metà subito a +2 unità | 1593 | +194,9 | 110 | 1,11 | +81 · +114 | +29,8 | 18 · 11 | +0,06 ± 0,04 (1,4) |
| Stop che segue 0,75 | 1593 | +190,0 | 114 | 1,10 | +77 · +113 | +27,2 | 19 · 4 | +0,03 ± 0,03 (1,1) |
| Stop che segue 1,5 | 1593 | +186,5 | 118 | 1,10 | +77 · +109 | +25,2 | 2 · 7 | +0,01 ± 0,03 (0,4) |
| Protezione guadagno 25% | 1593 | +223,2 | 123 | 1,12 | +106 · +117 | +36,5 | 117 · 57 | +0,21 ± 0,17 (1,3) |
| Protezione guadagno 60% | 1593 | +166,5 | 130 | 1,09 | +83 · +84 | +20,9 | 50 · 119 | −0,10 ± 0,25 (−0,4) |
| Senza protezione guadagno | 1593 | +254,5 | 141 | 1,12 | +169 · +85 | +21,4 | 80 · 90 | +0,39 ± 0,57 (0,7) |
| Senza «nessuna conferma» | 1593 | +167,8 | 150 | 1,08 | +84 · +84 | +15,1 | 89 · 68 | −0,09 ± 0,44 (−0,2) |
| «Nessuna conferma» anche in perdita | 1593 | −180,2 | 279 | 0,89 | −25 · −155 | −31,2 | 73 · 92 | −2,02 ± 0,62 (−3,3) |
| Stop al prezzo d'entrata dopo +1 unità | 1593 | +184,7 | 118 | 1,10 | +79 · +106 | +25,2 | 0 · 0 | identica |
| Trade fermi: chiudi se in perdita dopo 60 min | 1593 | +86,2 | 157 | 1,05 | +96 · −10 | +8,2 | 70 · 71 | −0,54 ± 0,31 (−1,7) |
| Uscita a tempo 10:30 | 1593 | +121,4 | 152 | 1,07 | +139 · −18 | −0,3 | 86 · 72 | −0,35 ± 0,37 (−0,9) |
| Uscita a tempo 11:30 | 1593 | +161,1 | 112 | 1,09 | +121 · +40 | −1,6 | 71 · 66 | −0,13 ± 0,28 (−0,5) |
| Uscita a tempo 13:00 | 1593 | +154,5 | 112 | 1,08 | +86 · +69 | +14,4 | 65 · 63 | −0,17 ± 0,15 (−1,1) |
| Blocco del guadagno: da +1% chiude tutto se ne restituisce metà | 1515 | +121,4 | 77 | 1,08 | +99 · +23 | −20,1 | 42 · 47 | −0,35 ± 0,51 (−0,7) |
| Blocco del guadagno: da +2% chiude tutto se ne restituisce il 40% | 1557 | +210,9 | 83 | 1,13 | +110 · +101 | +31,2 | 37 · 34 | +0,14 ± 0,40 (0,4) |
| Niente nuove entrate dopo +1% se ne restituisce il 30% | 1480 | +225,2 | 101 | 1,13 | +104 · +121 | +15,1 | 21 · 25 | +0,22 ± 0,16 (1,4) |
| 5 posizioni aperte insieme | 1229 | +189,6 | 260 | 1,07 | +180 · +9 | +37,4 | 92 · 84 | +0,03 ± 0,98 (0,0) |
| 8 posizioni aperte insieme | 1702 | +57,4 | 217 | 1,02 | +17 · +40 | +50,9 | 80 · 96 | −0,70 ± 0,42 (−1,7) |
| 10 posizioni aperte insieme | 1900 | +84,0 | 164 | 1,04 | +8 · +76 | +10,0 | 50 · 56 | −0,56 ± 0,24 (−2,3) |

**Bitget** · 03/11/2025 – 30/11/2026 · 272 giorni di borsa · 111 titoli

| Idea | Trade | Netto (USDT) | Calo massimo (USDT) | Profit factor | Prima metà · seconda metà | Giorni del Reale | Giorni meglio · peggio | Differenza media al giorno ± errore (t) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Regole del Reale (riferimento)** | 2475 | −1629,1 | 1729 | 0,63 | −931 · −699 | +82,5 | — | — |
| Senza freno | 2475 | −1566,8 | 1690 | 0,67 | −930 · −637 | +84,5 | 28 · 23 | +0,23 ± 0,56 (0,4) |
| Metà subito a +1 unità | 2475 | −1630,9 | 1727 | 0,63 | −938 · −693 | +81,6 | 86 · 49 | −0,01 ± 0,06 (−0,1) |
| Metà subito a +1,5 unità | 2475 | −1624,8 | 1720 | 0,63 | −937 · −688 | +82,5 | 41 · 26 | +0,02 ± 0,05 (0,3) |
| Metà subito a +2 unità | 2475 | −1630,4 | 1727 | 0,63 | −932 · −698 | +82,5 | 19 · 17 | −0,00 ± 0,03 (−0,2) |
| Stop che segue 0,75 | 2475 | −1617,5 | 1718 | 0,64 | −923 · −694 | +82,5 | 33 · 3 | +0,04 ± 0,02 (2,1) |
| Stop che segue 1,5 | 2475 | −1618,6 | 1719 | 0,64 | −915 · −703 | +82,5 | 4 · 12 | +0,04 ± 0,05 (0,7) |
| Protezione guadagno 25% | 2475 | −1552,0 | 1671 | 0,65 | −882 · −670 | +94,5 | 175 · 65 | +0,28 ± 0,19 (1,5) |
| Protezione guadagno 60% | 2475 | −1664,9 | 1765 | 0,63 | −942 · −723 | +69,8 | 72 · 163 | −0,13 ± 0,25 (−0,5) |
| Senza protezione guadagno | 2475 | −1679,2 | 1833 | 0,65 | −1000 · −679 | +108,9 | 106 · 128 | −0,18 ± 0,47 (−0,4) |
| Senza «nessuna conferma» | 2475 | −1581,3 | 1646 | 0,67 | −851 · −730 | +40,3 | 102 · 76 | +0,18 ± 0,36 (0,5) |
| «Nessuna conferma» anche in perdita | 2475 | −2212,9 | 2304 | 0,48 | −1118 · −1094 | +70,4 | 96 · 137 | −2,15 ± 0,52 (−4,1) |
| Stop al prezzo d'entrata dopo +1 unità | 2475 | −1629,1 | 1729 | 0,63 | −931 · −699 | +82,5 | 0 · 0 | identica |
| Trade fermi: chiudi se in perdita dopo 60 min | 2475 | −1798,3 | 1897 | 0,59 | −985 · −813 | +77,6 | 90 · 110 | −0,62 ± 0,30 (−2,0) |
| Uscita a tempo 10:30 | 2475 | −1936,0 | 2021 | 0,55 | −1074 · −862 | +75,0 | 93 · 122 | −1,13 ± 0,34 (−3,3) |
| Uscita a tempo 11:30 | 2475 | −1742,2 | 1830 | 0,59 | −976 · −766 | +74,7 | 98 · 105 | −0,42 ± 0,25 (−1,7) |
| Uscita a tempo 13:00 | 2475 | −1701,9 | 1797 | 0,61 | −935 · −767 | +81,3 | 84 · 105 | −0,27 ± 0,18 (−1,5) |
| Blocco del guadagno: da +1% chiude tutto se ne restituisce metà | 2455 | −1936,3 | 1947 | 0,54 | −966 · −971 | −13,8 | 37 · 58 | −1,13 ± 0,40 (−2,8) |
| Blocco del guadagno: da +2% chiude tutto se ne restituisce il 40% | 2475 | −1855,1 | 1872 | 0,58 | −938 · −917 | −4,2 | 27 · 43 | −0,83 ± 0,32 (−2,6) |
| Niente nuove entrate dopo +1% se ne restituisce il 30% | 2448 | −1632,7 | 1735 | 0,63 | −933 · −700 | +82,5 | 5 · 5 | −0,01 ± 0,04 (−0,3) |
| 5 posizioni aperte insieme | 1853 | −3028,0 | 3112 | 0,53 | −1472 · −1556 | +43,0 | 75 · 194 | −5,14 ± 0,89 (−5,8) |
| 8 posizioni aperte insieme | 2734 | −2594,3 | 2683 | 0,56 | −1204 · −1391 | +54,4 | 65 · 204 | −3,55 ± 0,52 (−6,8) |
| 10 posizioni aperte insieme | 3200 | −2701,2 | 2772 | 0,53 | −1100 · −1601 | +42,5 | 34 · 134 | −3,94 ± 0,47 (−8,4) |

### Cosa dicono, idea per idea

**Bitget, prima di tutto.**
- Con i costi veri, su 272 giorni la strategia perde molto: −1.629 USDT con trade da 150, profit factor 0,63.
- **Nessuna idea la rende positiva:** la migliore (protezione guadagno 25%) arriva a −1.552.
- È positiva solo nei giorni recenti del Reale: +82 dal 18/11 al 30/11.
- Il problema è l'entrata (0,61% dalla soglia), non le uscite.
- **Limite della stima:** lo slittamento misurato in queste settimane è applicato a tutto l'anno. Prima, con meno liquidità, era probabilmente anche peggio.
- **Conclusione:** su Bitget conviene lavorare sull'entrata (titoli liquidi, prezzo limite) prima che sulle uscite. Vedi docs/capitale-e-liquidita.md.

**Le idee:**

1. **Protezione del guadagno più stretta (25% invece di 40%).**
   - **Bitunix:** +223 contro +185, meglio in tutte e due le metà e nei giorni del Reale; 117 giorni meglio e 57 peggio. Il calo massimo sale un po' (123 contro 118).
   - **Bitget:** stessa direzione, 175 giorni meglio e 65 peggio.
   - **È l'idea più coerente, ma il campione non basta** (t 1,3 Bitunix, 1,5 Bitget).
   - Il 30/11 avrebbe fatto +2,89 contro +2,13 su Bitget e −1,43 contro −1,04 su Bitunix.
   - Va confermata su un periodo più lungo prima di cambiarla.
2. **Niente nuove entrate dopo che la giornata è arrivata a +1% e ne ha restituito il 30%.**
   - **Bitunix:** +225 con calo 101 (meglio di 118), meglio in tutte e due le metà ma peggio nei giorni del Reale (+15 contro +25).
   - **Bitget:** praticamente uguale.
   - **Campione insufficiente** (t 1,4): scatta raramente, solo 46 giorni diversi.
3. **Blocco del guadagno della giornata da +2%** (chiude tutto se ne restituisce il 40%).
   - **Bitunix:** +211, con il calo massimo molto più basso (83 contro 118).
   - **Bitget:** peggiora in modo netto (t −2,6).
   - **Con soglia +1%:** peggiora su tutti e due (Bitunix +121; Bitget t −2,8).
   - **Da non applicare così.** Il 30/11 lo mostra: la giornata scende e risale più volte, e chiudere dopo il primo calo fissa un punto basso.
4. **«Metà subito» più alta (a +2 unità).**
   - **Bitunix:** +195 e calo 110, effetto piccolo (t 1,4).
   - **Bitget:** nullo.
   - **A +1 unità:** peggio su Bitunix (+177).
   - **Campione insufficiente:** guadagno piccolo e incerto.
5. **Stop che segue più stretto (0,75 unità).**
   - **Bitunix:** +190; su Bitget +0,04 USDT al giorno (t 2,1).
   - **Effetto vero ma molto piccolo:** 19 giorni meglio e 4 peggio su Bitunix. Con lo stop che segue a 1,5 non cambia quasi niente.
6. **Senza protezione del guadagno.**
   - **Bitunix:** +254, ma tutto nella prima metà (+169 contro +85) e con il calo più alto (141).
   - **Bitget:** peggio.
   - **Instabile:** il 30/11 dice l'opposto sui due exchange.
7. **Senza il freno di mercato.**
   - **Bitunix:** peggio (+156, calo 146 contro 118).
   - **Bitget:** un po' meglio.
   - **Campione insufficiente:** il freno scatta in pochissimi giorni. Conferma docs/freno-robustezza.md: protegge da pochi giorni molto brutti.
8. **Senza la conferma del primo quarto d'ora («nessuna conferma» spenta).**
   - **Bitunix:** peggio (+168).
   - **Bitget:** un po' meglio.
   - **Non conclusivo.**
9. **Da scartare** (peggiorano su tutti e due, quasi sempre con |t| sopra 2):
   - **«Nessuna conferma» anche in perdita:**
     - Bitunix −180 contro +185;
     - Bitget −2.213 contro −1.629;
     - t −3,3 e −4,1.
     - È proprio il caso del 30/11 (quattro short in perdita tenuti tutto il giorno), ma sul lungo periodo chiuderli alle 9:45 costa molto. Conferma docs/nessuna-conferma-in-perdita.md.
   - **Trade fermi chiusi se in perdita dopo 60 minuti:** Bitunix +86, Bitget t −2,0.
   - **Uscite a tempo (10:30, 11:30, 13:00):** peggio su tutti e due; Bitget t −3,3 alle 10:30.
   - **Posizioni aperte insieme (5, 8, 10)** al posto di 10 al giorno:
     - Bitunix: 8 e 10 peggio (t −1,7 e −2,3), 5 uguale ma con calo 260;
     - Bitget: molto peggio (t da −5,8 a −8,4), perché più trade vuol dire più slittamento d'entrata.
     - Questo cambia la conclusione di docs/regole-strategia.md, che su un mese solo dava N = 8 come migliore su Bitunix.
10. **Stop al prezzo d'entrata dopo +1 unità:** identico alla regola di oggi. Lo fa già la protezione del guadagno: da 0,5 unità di guadagno in su il livello d'uscita è sopra il prezzo d'entrata.

### In sintesi

- **Il 30/11 su Bitget:** il guadagno non è stato perso dalle uscite dei trade buoni, che hanno restituito il 38% del loro massimo come su Bitunix. Lo hanno perso:
  - uno stop pieno (DJT);
  - quattro short senza conferma, rimasti in perdita fino alla chiusura.
  - Le regole che avrebbero chiuso prima quei trade, «nessuna conferma» anche in perdita e trade fermi chiusi dopo 60 minuti, **sul lungo periodo peggiorano molto**: quel giorno sarebbe andato meglio, ma in media no.
- **Le uniche idee che migliorano in modo coerente** sono la protezione del guadagno al 25% e, su Bitunix, «niente nuove entrate dopo +1% se ne restituisce il 30%».
  - Hanno t sotto 2: il campione non basta per dirle migliori con sicurezza.
  - Prima di cambiarle servirebbero più mesi, oppure la conferma su un periodo nuovo: per esempio guardarle in Simulazione su dicembre senza cambiare il Reale.
- **Su Bitget**, con i costi veri, nessuna regola d'uscita salva la strategia: il costo dell'entrata è troppo alto.

