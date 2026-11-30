# Risultato vero di Bitget, slittamento per titolo e capitale più alto (30/11/2026)

**Solo analisi: le regole del Reale non cambiano.** Le uniche modifiche al codice:

- registrazione dei risultati di Bitget (punto 1);
- un tipo di slittamento in più misurato dal Reale («entrata dalla soglia», punto 2), che la Simulazione usa per le entrate;
- due opzioni di analisi del motore, `impact` e `maxNotional`, che la pagina non usa (punto 4).

## 1. Bitget: risultato dell'app e risultato vero dell'exchange

Lo storico delle posizioni di Bitget non veniva letto (campo `ctime`, vedi docs/regole-strategia.md). Dopo la correzione i 70 trade del Reale Bitget sono stati ricalcolati con i dati veri.

**Confronto** (18/11 – 30/11/2026, solo letture su Bitget):

| | USDT |
|---|---:|
| Risultato dell'app prima della correzione (prezzi letti, commissione teorica) | 14,63 |
| Dopo il primo ricalcolo (uscita media di Bitget, commissioni e funding veri) | 12,3802 |
| **Somma dei profitti netti di Bitget** (storico posizioni, 70 posizioni) | **12,4048** |
| Movimenti del conto Bitget (bill: risultati realizzati + commissioni) | 12,4048 |
| **Risultato dell'app adesso** | **12,4048** |
| Differenza residua | 0,0000 |

- **Abbinamento:** tutte le 70 posizioni chiuse su Bitget nel periodo sono trade dell'app. Non ci sono posizioni in più né trade dell'app senza posizione su Bitget.
- **Da dove veniva lo scarto di 0,025 USDT dopo il primo ricalcolo:** quando un ordine viene eseguito in più pezzi, Bitget restituisce il prezzo medio d'entrata e d'uscita arrotondato al passo di prezzo. Esempio DJT del 25/11: uscita media 3,404 invece di 3,403086 (dalle esecuzioni). Commissioni e funding invece coincidevano.
- **Correzione:**
  - per Bitget il risultato del trade è il profitto netto calcolato da Bitget (`netProfit`, campo `net` dell'adattatore), in `closePos` e in `repairLiveClosed`. Il prezzo d'uscita mostrato resta il prezzo medio di Bitget;
  - per Bitunix non cambia niente.
- **Capitale dedicato Bitget:** 62,40 USDT (era 64,63 prima della correzione).

## 2. Slittamento per titolo

Dati: trade chiusi del Reale, ordini da circa 15–30 USDT.

**Quattro misure:**
- **entrata dal prezzo letto:** prezzo letto al segnale → prezzo eseguito;
- **entrata dalla soglia:** soglia del segnale → prezzo eseguito. Comprende il tempo per vedere il segnale e l'esecuzione;
- **uscita:** prezzo letto nel controllo che decide l'uscita → prezzo eseguito. Gli stop dell'exchange non contano;
- **liquidità:** controvalore mediano scambiato al minuto tra le 9:30 e le 9:45 (archivio, 27/10 – 27/11).

**Valori positivi = peggio per te.**

**Bitunix, i 10 titoli peggiori** (almeno 2 trade; 27 titoli, 136 trade in tutto)

| Titolo | Trade | Entrata dal prezzo letto | Entrata dalla soglia | Uscita | Entrata + uscita | Scambiato al minuto (USDT) |
|---|---:|---:|---:|---:|---:|---:|
| ASTS | 10 | 0,115% | 0,410% | 0,152% | 0,267% | 1.039 |
| COIN | 5 | 0,026% | 0,099% | 0,191% | 0,217% | 16.165 |
| USAR | 10 | 0,026% | 0,150% | 0,120% | 0,146% | 848 |
| PLTR | 3 | −0,025% | 0,080% | 0,163% | 0,138% | 5.096 |
| TSM | 5 | 0,106% | 0,147% | 0,030% | 0,136% | 1.100 |
| BABA | 3 | 0,152% | 0,222% | −0,062% | 0,090% | 1.344 |
| SNDK | 7 | 0,097% | 0,144% | −0,017% | 0,079% | 569.055 |
| TSLA | 3 | 0,028% | 0,041% | 0,046% | 0,074% | 57.744 |
| META | 2 | 0,055% | 0,065% | 0,012% | 0,067% | 7.830 |
| SKHY | 6 | −0,045% | 0,158% | 0,112% | 0,067% | 35.106 |

**Bitget, i 10 titoli peggiori** (almeno 2 trade; 41 titoli, 70 trade)

| Titolo | Trade | Entrata dal prezzo letto | Entrata dalla soglia | Uscita | Entrata + uscita | Scambiato al minuto (USDT) |
|---|---:|---:|---:|---:|---:|---:|
| DJT | 2 | 1,064% | 1,634% | 0,555% | 1,619% | 76 |
| FLNC | 2 | 0,298% | 0,927% | 0,992% | 1,289% | 1.839 |
| HPE | 2 | 0,456% | 0,658% | 0,185% | 0,641% | 227 |
| IONQ | 2 | 0,326% | 0,559% | 0,186% | 0,512% | 2.490 |
| COHR | 2 | 0,357% | 0,525% | 0,141% | 0,498% | 9.382 |
| NBIS | 2 | 0,494% | 0,932% | −0,022% | 0,472% | 97.050 |
| AXTI | 3 | 0,431% | 0,649% | 0,002% | 0,433% | 21.134 |
| BSP | 2 | 0,347% | 0,666% | 0,027% | 0,374% | 290 |
| ONDS | 4 | 0,217% | 0,704% | 0,154% | 0,371% | 665 |
| TTWO | 3 | 0,171% | 0,830% | 0,177% | 0,348% | 1.522 |

**Per liquidità** (titoli divisi in tre gruppi per controvalore al minuto; slittamento medio per trade)

| | Titoli | Scambiato al minuto (USDT) | Entrata dal prezzo letto | Uscita |
|---|---:|---|---:|---:|
| Bitunix, meno liquidi | 9 | 84 – 4.111 | 0,062% | 0,004% |
| Bitunix, medi | 9 | 5.096 – 39.399 | 0,000% | −0,001% |
| Bitunix, più liquidi | 9 | 52.272 – 569.055 | −0,018% | −0,029% |
| Bitget, meno liquidi | 14 | 76 – 619 | 0,352% | 0,176% |
| Bitget, medi | 14 | 624 – 10.631 | 0,319% | 0,195% |
| Bitget, più liquidi | 13 | 11.437 – 258.076 | 0,141% | −0,008% |

**Cosa dicono:**

- **Bitunix:** il costo dipende da pochi titoli. ASTS, USAR, COIN, TSM e SNDK fanno il 77% dello slittamento totale; i 10 peggiori il 95%. Sono quasi tutti i titoli meno scambiati all'apertura. Sui titoli molto liquidi lo slittamento medio è circa zero o a favore.
- **Bitget:** il costo è alto ovunque, non solo su pochi titoli. I 5 peggiori fanno solo il 33% del totale. Anche i titoli medi costano più dello 0,3% in entrata. Solo il terzo più liquido scende allo 0,14%.
  - Su Bitget il controvalore al minuto all'apertura è basso: mediana circa 1.400 USDT al minuto, contro 11.800 su Bitunix.
- **L'entrata dalla soglia costa molto più dell'entrata dal prezzo letto**, soprattutto su Bitget. Il prezzo supera la soglia a salti: quando il controllo veloce lo vede, è già oltre.

| | Bitunix | Bitget |
|---|---:|---:|
| Entrata dal prezzo letto (ultimi 30 trade) | 0,076% | 0,221% |
| **Entrata dalla soglia** (ultimi 30 trade) | **0,180%** | **0,613%** |

### Correzione: la Simulazione usa l'entrata dalla soglia

La Simulazione entra alla soglia del segnale. Quindi il costo giusto da aggiungere è quello dalla soglia, non quello dal prezzo letto.

- **Nuovo tipo misurato:** `in_soglia` (server/slippage.js, wt_meta `liveslip`).
- **Uso nella Simulazione:** per le entrate, quando ci sono almeno 5 trade; altrimenti `in_veloce` come prima (shared/engine.js).

**Verifica sugli stessi giorni del Reale** (stessi titoli, impostazioni del giorno, capitale dedicato di partenza):

| | Reale | Simulazione, slittamento dalla soglia | Simulazione, dal prezzo letto | Simulazione, 0,05% fisso |
|---|---:|---:|---:|---:|
| Bitget 18/11 – 27/11 (70 trade) | **+12,40** | **+12,43** | +16,51 | +20,75 |
| Bitunix 12/11 – 27/11 (110 trade) | **+15,31** | +11,95 | +13,02 | +13,15 |

- **Bitget:** con lo slittamento dalla soglia la Simulazione coincide con il Reale (+12,43 contro +12,40). Con lo 0,05% fisso era ottimista del 67%.
- **Bitunix:** tutte e tre le varianti stanno un po' sotto il Reale, quindi la Simulazione è un po' prudente. Le uscite vere di Bitunix sono migliori del previsto: lo stop che segue costa 0%.

## 3. Impatto della dimensione dell'ordine

Gli ordini veri sono da 15–30 USDT: lo slittamento misurato non dice niente su ordini da migliaia di USDT. Per stimarlo si usano il controvalore scambiato all'apertura e il libro ordini.

### Modello

costo per lato in % = slittamento misurato (ordini piccoli) + **a × √(ordine / controvalore scambiato al minuto 9:30–9:45)**

- **a si calcola per ogni titolo** dal libro ordini, cioè da quanto costa un ordine a mercato da 1.500 e da 15.000 USDT oltre la metà dello spread. Si prende il più prudente dei due valori.
  - **Bitunix:** libro registrato alle 9:30–9:35 di 14 giorni (`spread:<giorno>`, server/spreads.js), 32 titoli operabili.
  - **Bitget:** libro letto il 30/11 alle 10:58 UTC dalle API pubbliche, 111 titoli. **Non è l'apertura** e Bitget non ha un registro come Bitunix: è una stima, che va confermata registrando il libro di Bitget alle 9:30.
  - Libro non abbastanza profondo per l'ordine: almeno 0,5%. Titoli senza libro: valore mediano dell'exchange.
- **Valori:** a mediano 0,0086 su Bitunix e 0,063 su Bitget. A parità di ordine e di controvalore scambiato, il libro di Bitget costa circa 7 volte quello di Bitunix.

**Libro di Bitget il 30/11 (prima dell'apertura), esempi**

| Titolo | Scambiato al minuto 9:30–9:45 | Spread | Ordine da 1.500 USDT | Ordine da 15.000 USDT |
|---|---:|---:|---:|---:|
| NVDA | 431.455 | 0,007% | 0,003% | 0,010% |
| MU | 334.268 | 0,012% | 0,013% | 0,028% |
| ASML | 1.444 | 0,068% | 0,123% | 0,232% |
| TTWO | 1.522 | 0,053% | 0,143% | 0,321% |
| SHAZ | 1.143 | 0,393% | 0,424% | 0,631% |
| PYPL | 3 | 0,287% | 0,356% | 0,729% |

**Libro di Bitunix alle 9:30–9:35** (mediana di 14 giorni):
- titoli principali (NVDA, MSTR, MU, TSLA, AAPL, GOOGL): ordine da 15.000 USDT a meno dello 0,02%;
- titoli più sottili: NFLX 0,28%, ASTS 0,21%, BNC 0,16%, USAR 0,16%.

### Tetto per ordine proposto

**Regola:** ordine massimo per titolo = la dimensione a cui l'impatto stimato arriva allo 0,10% per lato, in più dello slittamento misurato.

ordine massimo = controvalore al minuto × (0,10 / a)²

- **Bitunix:** il tetto conta solo per pochi titoli (gli altri sopra i 50.000 USDT; NVDA, CRCL ed EWY senza limite):

| Titolo | Ordine massimo |
|---|---:|
| NFLX | circa 3.000 USDT |
| ASTS | circa 4.000 USDT |
| ARM | circa 18.000 USDT |
| USAR | circa 21.000 USDT |
| TSM | circa 52.000 USDT |

- **Bitget:** il tetto conta per la maggior parte dei titoli.
  - Mediana 2.280 USDT.
  - 34 titoli sotto 1.000 USDT e 19 sotto 500.
  - I più bassi (circa 125–330 USDT): CYPH, FWDI, SHAZ, IWM, GS, CRM, V, UBER, CRML, BRKB, SECZ, PYPL, ZCSH, BWET.

**Titoli oltre il tetto** (dimensione dei trade all'inizio: margine 10% × leva 5 = metà del capitale):

| Capitale | Ordine | Bitunix | Bitget |
|---:|---:|---|---|
| 1.000 | 500 | nessuno | 19 (CYPH, FWDI, SHAZ, IWM, GS, CRM, V, UBER, CRML, BRKB, SECZ, PYPL…) |
| 5.000 | 2.500 | nessuno | 58 |
| 10.000 | 5.000 | NFLX, ASTS | 69 |
| 50.000 | 25.000 | NFLX, ASTS, ARM, USAR | 82 su 111 |

## 4. Simulazione con capitale più alto

**Condizioni:**
- 27/10 – 27/11/2026, 23 giorni di borsa.
- Regole del Reale (10 trade al giorno, margine 10%, leva 5x, freno 8%, perdita massima 10% al giorno e 30% in totale).
- Titoli operabili (32 Bitunix, 111 Bitget).
- Interesse composto.
- Slittamento misurato per tipo, con l'entrata dalla soglia.

**Tre varianti:**
- **solo slittamento misurato:** come se gli ordini fossero sempre piccoli;
- **+ impatto:** l'impatto cresce con la dimensione (opzione `impact` del motore);
- **+ tetto:** come sopra, più il tetto per ordine per titolo (opzione `maxNotional`).

### Bitunix

| Capitale | Variante | Trade | Risultato netto | Calo massimo | Lordo | Commissioni | Slittamento + impatto | Costi / lordo | Ordine medio |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 300 | solo slittamento | 229 | +86 (+28,6%) | 30,1% | 209 | 42 | 80 | 59% | 154 |
| 300 | + impatto | 229 | +83 (+27,8%) | 30,2% | 209 | 42 | 83 | 60% | 154 |
| 1.000 | + impatto | 229 | +271 (+27,1%) | 30,3% | 695 | 141 | 281 | 61% | 512 |
| 5.000 | + impatto | 229 | +1.344 (+26,9%) | 29,6% | 3.555 | 702 | 1.501 | 62% | 2.558 |
| 10.000 | + impatto | 229 | +2.567 (+25,7%) | 29,8% | 7.102 | 1.399 | 3.119 | 64% | 5.095 |
| 10.000 | + impatto e tetto | 229 | +2.522 (+25,2%) | 29,1% | 6.906 | 1.375 | 2.993 | 63% | 5.007 |
| 50.000 | solo slittamento | 229 | +14.321 (+28,6%) | 30,1% | 34.879 | 7.070 | 13.409 | 59% | 25.743 |
| 50.000 | + impatto | 229 | +10.194 (+20,4%) | 30,4% | 34.885 | 6.806 | 17.796 | 71% | 24.790 |
| 50.000 | + impatto e tetto | 229 | +9.263 (+18,5%) | 27,4% | 29.917 | 6.302 | 14.267 | 69% | 22.953 |

### Bitget

| Capitale | Variante | Trade | Risultato netto | Calo massimo | Lordo | Commissioni | Slittamento + impatto | Costi / lordo | Ordine medio |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 300 | solo slittamento | 110 | −104 (−34,6%) | 34,7% | 10 | 17 | 97 | oltre il lordo | 126 |
| 300 | + impatto | 110 | −90 (−30,1%) | 30,1% | 36 | 17 | 109 | oltre il lordo | 131 |
| 1.000 | + impatto | 110 | −301 (−30,1%) | 30,1% | 141 | 58 | 383 | oltre il lordo | 438 |
| 5.000 | + impatto | 80 | −1.270 (−25,4%) | 31,0% | 483 | 203 | 1.549 | oltre il lordo | 2.124 |
| 10.000 | + impatto | 70 | −3.346 (−33,5%) | 33,5% | 12 | 357 | 2.998 | oltre il lordo | 4.257 |
| 10.000 | + impatto e tetto | 230 | −1.261 (−12,6%) | 29,9% | 5.839 | 867 | 6.222 | oltre il lordo | 3.143 |
| 50.000 | + impatto | 60 | −15.929 (−31,9%) | 31,9% | 2.959 | 1.507 | 17.369 | oltre il lordo | 20.992 |
| 50.000 | + impatto e tetto | 230 | −1.928 (−3,9%) | 16,6% | 17.628 | 2.372 | 17.144 | oltre il lordo | 8.604 |

Su Bitget le simulazioni senza tetto si fermano per la perdita massima totale (30%). Per questo hanno meno trade.

### Lo stesso mese, diviso in due (capitale 300, senza il blocco del 30%)

| | 27/10 – 17/11 | 18/11 – 27/11 (periodo del Reale Bitget) | Mese intero |
|---|---:|---:|---:|
| Bitunix: risultato netto | −11 (−3,8%) | +98 (+32,5%) | +85 (+28,2%) |
| Bitunix: lordo · costi | 72 · 83 | 132 · 34 | 202 · 117 |
| Bitget: risultato netto | −121 (−40,2%) | +75 (+24,9%) | −73 (−24,4%) |
| Bitget: lordo · costi | 35 · 155 | 164 · 89 | 140 · 212 |

### Cosa dicono

1. **Bitunix regge un capitale più alto.**
   - Fino a 10.000 USDT il risultato scende di poco: da +28,6% a +25,7%. L'impatto aggiunge circa il 10% ai costi.
   - A 50.000 USDT (ordini da 25.000) l'impatto pesa: da +28,6% a +20,4%, e i costi passano dal 59% al 71% del guadagno lordo.
   - Il peso viene da pochi titoli sottili: NFLX, ASTS, ARM, USAR.
   - Con il tetto il calo massimo scende (27,4% contro 30,4%), ma anche il risultato: quei titoli in questo mese hanno guadagnato.
2. **Bitget, con i costi veri, in questo mese non guadagna, a nessun capitale.**
   - Già con ordini piccoli lo slittamento (soprattutto l'entrata dalla soglia, 0,61%) supera il guadagno lordo del mese.
   - Il risultato è positivo solo negli ultimi giorni (18–27/11), gli stessi del Reale. Da 27/10 a 17/11 avrebbe perso il 40%.
   - Il periodo del Reale Bitget è stato favorevole e non rappresenta il mese.
   - Con il capitale più alto i titoli sottili costano ancora di più. Il tetto riduce le perdite (a 50.000 da −32% a −4%), ma non basta a rendere la strategia positiva su Bitget.
3. **Il problema è l'apertura sui perpetui poco scambiati.** Su Bitget il prezzo supera la soglia a salti e il libro è sottile. Su Bitunix questo succede solo per pochi titoli.

## Proposte (da decidere, non applicate)

1. **Tetto per ordine per titolo:** la formula del punto 3, 0,10% d'impatto stimato.
   - Su Bitunix conta solo da circa 5.000 USDT di capitale e per pochi titoli (NFLX, ASTS, poi ARM e USAR).
   - Su Bitget conta già da 1.000 USDT.
   - Per il Reale servirebbe una regola nuova: «ordine = min(capitale × margine × leva, tetto del titolo)». È un cambio di regole, quindi da provare prima nella Simulazione.
2. **Bitget:**
   - prima di aumentare il capitale, ridurre i titoli a quelli liquidi all'apertura, per esempio più di 10.000 USDT scambiati al minuto;
   - oppure valutare entrate con un prezzo limite alla soglia, invece che a mercato.
   - I numeri del mese dicono che con i costi di adesso la strategia su Bitget perde quasi sempre: conviene tenerla con capitale piccolo finché non c'è una prova più lunga.
3. **Registrare il libro di Bitget alle 9:30–9:35**, come già si fa per Bitunix (server/spreads.js). Così l'impatto di Bitget si stima all'apertura e non da un libro letto a un'altra ora.
4. **Ripetere tutto su un periodo più lungo.** Questo è un solo mese, con due metà molto diverse. L'archivio di Bitunix parte da marzo 2026, quello di Bitget da agosto 2025 per i titoli principali.

## Come rifare l'analisi

- **Motore:** shared/engine.js, opzioni `impact` (titolo, valore dell'ordine → % in più per lato) e `maxNotional` ({ titolo: USDT }) di `simulationSteps`. Sono solo per le analisi: la pagina e il Reale non le usano.
- **Dati:**
  - trade del Reale (`wt_positions`, campo `exchange`);
  - archivio delle candele (controvalore = volume × prezzo);
  - libro di Bitunix (`spread:<giorno>`);
  - libro di Bitget (API pubbliche `merge-depth`);
  - storico posizioni e movimenti del conto di Bitget (API firmate, solo lettura).
