# Slittamento d'entrata: da dove nasce

Analisi delle entrate reali, al 1/12/2026:
- **Bitunix:** 146 entrate in 15 giorni;
- **Bitget:** 80 entrate in 8 giorni.

**Solo analisi:** nessuna regola del Reale o della Simulazione è cambiata.

**Termini:**
- **Soglia:** il prezzo del segnale, apertura ± 1,25%.
- **Prezzo letto:** il prezzo che il controllo veloce ha visto quando ha deciso.
- **Prezzo eseguito:** quello del riempimento dell'ordine.
- **Costi:** in % del prezzo, positivo = peggio per te.

## In breve

- **Su Bitget l'entrata costa in media 0,58% dalla soglia** (più 0,06% di commissione). Su Bitunix costa 0,14% (più 0,05%).
- **La causa principale su Bitget è il ritardo nostro, non il mercato.**
  - All'apertura il controllo veloce non legge i prezzi mentre invia un ordine, e ogni ordine Bitget richiede circa 3 secondi di verifiche.
  - Così tra due letture passano in media 6 secondi (mediana 5,3; su Bitunix 1,1).
  - L'ordine del decimo titolo della giornata parte in media 10,6 secondi dopo la lettura.
- **Scomposizione del costo su Bitget** (dagli scambi pubblici di Bitget, uno per uno):

| Parte | Costo | Quota |
|---|---:|---:|
| Salto del mercato oltre la soglia | 0,15% | 25% |
| Ritardo di lettura | 0,20% | 34% |
| Attesa dell'invio (coda degli ordini) | 0,07% | 12% |
| Dall'invio al riempimento (circa 1 s: impatto sul libro e movimento) | 0,17% | 29% |

- **Ordine limite alla soglia:** sulle entrate reali sarebbe peggio. Le entrate che non tornano alla soglia sono quasi tutte quelle vincenti (25 su 28).
- **Lettura più veloce e ordini che non si aspettano a vicenda:** la proposta più promettente. Stima circa −0,16% per entrata. Nella simulazione di un anno porta Bitget vicino al pareggio, se insieme si tengono solo i titoli liquidi.

## 1. Come leggiamo il prezzo nel Reale

| | Bitunix | Bitget |
|---|---|---|
| Fonte per il segnale | ticker di tutti i perpetual con una richiesta REST: `GET /api/v1/futures/market/tickers`, campo `lastPrice` (ultimo scambio) | ticker REST: `GET /api/v2/mix/market/tickers?productType=USDT-FUTURES`, campo `lastPr` (ultimo scambio) |
| Codice | `allTickers` (server/bitunix.js) → `allPrices` dell'adattatore | `allPrices` (server/exchanges/bitget.js) |
| Flusso in tempo reale | non usato | non usato |
| Candele da 1 minuto | non usate dal controllo veloce; le usa il controllo ogni minuto (uscite ed entrate di riserva) | uguale |
| Dimensione della risposta | circa 140 KB | circa 440 KB (tutti i futures, anche le crypto) |
| Tempo di risposta misurato (1/12, dall'Europa, fuori orario) | mediana 0,22 s | mediana 0,44 s |
| Freschezza del prezzo | il ticker non dà l'ora | ultimo scambio in media 0,45 s prima della lettura; differenza media tra prezzo letto e ultimo scambio 0,016%: **il ticker è aggiornato** |
| Controllo veloce | dalle 9:29:30 alle 10:00 (`server/fast.js`), un giro di prezzi al secondo (`POLL_MS` = 1.000), una richiesta per exchange in parallelo | uguale |
| Giro reale senza ordini | circa 1,07 s (30/11: 668 giri in 712 s) | uguale |
| Tempo tra due letture al momento del segnale | mediana 1,09 s | **mediana 5,33 s, media 6,0 s** |
| Dalla lettura all'invio dell'ordine | mediana 0,56 s (media 1,05) | **mediana 3,30 s, media 5,08** |
| Dall'invio all'esecuzione | mediana 0,53 s | mediana 1,00 s |

### Perché su Bitget le letture sono così distanti

Il giro del controllo veloce fa tre cose, una dopo l'altra:
1. legge i prezzi;
2. trova i titoli oltre la soglia;
3. per ognuno manda l'ordine (`openSignal`) e **aspetta che sia finito** prima di passare al titolo dopo e alla lettura successiva.

**Cosa controlla ogni ordine Bitget prima di partire** (server/live.js):
- posizioni e ordini aperti sul titolo;
- modalità one-way;
- margine isolato;
- leva;
- dopo l'ordine, lo stop.

Sono più chiamate firmate, circa 3 secondi in tutto. Su Bitunix la stessa sequenza dura circa 0,6 secondi.

**All'apertura molti titoli Bitget rompono la soglia nei primi secondi:** 32 entrate su 80 sono entro 10 secondi dalle 9:30, su Bitunix 5 su 146. Quindi:
- mentre partono i primi ordini nessuno legge i prezzi, e i titoli che rompono in quel momento si vedono solo al giro dopo, già più lontani;
- anche dentro lo stesso giro gli ordini partono in fila.

**Costo medio e attesa per posizione nella giornata (Bitget):**

| Entrata del giorno | 1ª | 2ª | 3ª | 4ª | 5ª | 6ª | 7ª | 8ª | 9ª | 10ª |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Dalla lettura all'invio (s) | 1,1 | 2,6 | 3,6 | 4,4 | 3,4 | 4,9 | 5,5 | 6,2 | 8,5 | 10,6 |
| Costo dalla soglia | 0,47% | 1,22% | 0,38% | 0,72% | 0,59% | 0,44% | 0,28% | 0,62% | 0,48% | 0,62% |

Il costo è rumoroso, con solo 8 giorni per colonna. L'attesa invece cresce in modo regolare.

### Esiste un modo più veloce?

1. **Non bloccare la lettura mentre partono gli ordini** (la causa principale).
   - Gli ordini di titoli diversi possono partire in parallelo, e il giro di prezzi può continuare mentre partono.
   - Le verifiche di sicurezza restano tutte, per ogni ordine. Quelle che valgono per tutto il conto (modalità one-way) si possono fare una volta per giro, e margine e leva sono già impostati e verificati alle 9:05 (`presetLive`). Va comunque verificato prima che non indebolisca le protezioni del Reale.
   - **Costo:** lavoro medio su `server/fast.js` e `server/strategy.js` (`openSignal`), più le prove delle prenotazioni e dei doppi ordini (tests/fast.test.mjs, tests/live.test.mjs).
2. **Flusso in tempo reale (WebSocket) di Bitget.**
   - Canale pubblico `ticker` o `trade` di `wss://ws.bitget.com/v2/ws/public`, `instType` USDT-FUTURES, un'iscrizione per titolo (111).
   - Aggiornamenti ogni circa 100–200 ms invece di una richiesta da 440 KB al secondo.
   - Le funzioni Vercel supportano connessioni WebSocket in uscita, e il controllo veloce gira già fino a circa 12 minuti per chiamata.
   - **Costo:**
     - circa una giornata di lavoro: connessione, iscrizioni, ping ogni 30 s, riconnessione, ritorno al ticker REST se il flusso cade;
     - prove con un flusso finto;
     - nessun costo di servizio.
   - **Rischio:** se il flusso si interrompe senza accorgersene si leggono prezzi vecchi; serve un controllo dell'età dell'ultimo messaggio.
   - Bitunix ha un flusso simile, ma lì il guadagno è piccolo (punto 4).
3. **Ticker più leggero:** non esiste un ticker REST di Bitget solo per una lista di titoli. Quello di un titolo solo vorrebbe 111 richieste al secondo, oltre il limite. Il flusso in tempo reale è la strada giusta.

## 2. Scomposizione del costo d'entrata

### Bitget (80 entrate, tutte veloci, con gli scambi pubblici uno per uno)

Lo storico pubblico degli scambi di Bitget (`/api/v2/mix/market/fills-history`) ha ogni scambio con l'ora al millisecondo. Per ogni entrata si trovano:
- il **primo scambio oltre la soglia** (quando la soglia è stata superata davvero, e a che prezzo);
- l'ultimo scambio prima della nostra lettura e prima dell'invio dell'ordine.

| Parte | Media | Mediana |
|---|---:|---:|
| **Salto del mercato:** dalla soglia al primo scambio oltre la soglia | 0,145% | 0,083% |
| **Ritardo di lettura:** da quel primo scambio al prezzo letto | 0,198% | 0,157% |
| Secondi dal primo scambio oltre la soglia alla nostra lettura | 5,4 s | 3,8 s |
| **Attesa dell'invio:** movimento dalla lettura all'invio | 0,069% | — |
| **Dall'invio al riempimento:** impatto sul libro + movimento in circa 1 s | 0,170% | 0,128% |
| **Totale dalla soglia al prezzo eseguito** | **0,581%** | 0,556% |
| di cui dalla soglia al prezzo letto | 0,343% | 0,282% |
| di cui dal prezzo letto all'eseguito | 0,239% | 0,217% |
| Commissione d'entrata (vera) | 0,060% | |

- **Il mercato salta:** tra lo scambio prima e il primo scambio oltre la soglia il prezzo si muove in media dello 0,35% (mediana 0,29%). Su questi perpetui ci sono pochi scambi e il prezzo va avanti a gradini.
- **La metà dello spread** del libro Bitget (letto il 30/11 prima dell'apertura) è in media 0,07%. È la parte d'impatto minima per un ordine da circa 30 USDT. Il resto di «dall'invio al riempimento» è movimento del prezzo nel secondo di volo.

### Bitunix (146 entrate)

Bitunix non ha uno storico pubblico degli scambi. Si usa il registro del controllo veloce (`fast:first`: ultimo prezzo letto sotto la soglia e primo oltre, con l'ora al millisecondo), presente per 120 entrate.

| Parte | Media | Mediana |
|---|---:|---:|
| Dalla soglia al prezzo letto (salto + ritardo di lettura) | 0,128% | 0,059% |
| Dal prezzo letto all'eseguito | 0,016% | 0,024% |
| **Totale dalla soglia** | **0,142%** | 0,091% |
| Commissione d'entrata (media vera) | 0,050% | |
| Tempo tra le due letture (prima sotto, poi oltre la soglia) | media 3,4 s | **1,09 s** |

- **Con letture a meno di 1,5 secondi** (84 entrate): dalla soglia al prezzo letto 0,078%.
- **Con letture più distanti** (36 entrate, giri rallentati dagli ordini): 0,259%.
- La metà dello spread di Bitunix alle 9:30 è in media 0,015%: l'impatto sul libro è trascurabile.

### Per momento dell'entrata

| | Entrate | Costo dalla soglia | Soglia → letto | Letto → eseguito | Dalla lettura all'invio |
|---|---:|---:|---:|---:|---:|
| Bitget, entro 10 s dalle 9:30 | 32 | 0,70% | 0,33% | 0,38% | 5,8 s |
| Bitget, 10–60 s | 45 | 0,50% | 0,35% | 0,15% | 4,6 s |
| Bitget, dopo 60 s | 3 ⚠ | 0,52% | 0,36% | 0,16% | 3,9 s |
| Bitunix, entro 10 s | 5 ⚠ | −0,01% | 0,08% | −0,08% | 0,7 s |
| Bitunix, 10–60 s | 45 | 0,22% | 0,24% | −0,02% | 2,1 s |
| Bitunix, dopo 60 s | 96 | 0,11% | 0,08% | 0,04% | 0,6 s |

⚠ = meno di 5 entrate.

**Tipo di entrata:** quasi tutte le entrate sono veloci (Bitget 80 su 80, Bitunix 144 su 146). Le 2 al minuto di Bitunix sono troppo poche per un confronto.

## 3. Titolo per titolo

Colonne «costo», «salto» e «letto → eseguito» come sopra.

- **Scambiato al minuto:** controvalore mediano 9:30–9:45 dall'archivio, 27/10 – 27/11.
- **Libro:**
  - Bitunix: registrato alle 9:30–9:35 (mediana di 14 giorni);
  - Bitget: letto il 30/11 prima dell'apertura (indicativo).
- **⚠ = meno di 5 entrate:** numeri molto rumorosi, da non usare da soli. Sono quasi tutti i titoli: solo pochi hanno 5 entrate o più.

**Bitget**

| Titolo | Entrate | Costo dalla soglia | Salto soglia → letto | Letto → eseguito | Ora tipica | Scambiato al minuto 9:30–9:45 (USDT) | Libro: spread · ordine da 1.500 USDT |
|---|---:|---:|---:|---:|---|---:|---|
| CRML ⚠ | 1 | +1,62% | +0,89% | +0,73% | 9:30 | 459 | +0,20% · +0,36% |
| CRDO ⚠ | 1 | +1,59% | +0,04% | +1,55% | 9:30 | 3986 | +0,12% · +0,20% |
| KLAC ⚠ | 1 | +1,57% | +0,43% | +1,14% | 9:30 | 127 | +0,32% · +0,26% |
| SHAZ ⚠ | 2 | +1,40% | +1,21% | +0,20% | 9:30 | 1143 | +0,49% · +0,58% |
| DJT ⚠ | 3 | +1,35% | +0,64% | +0,72% | 9:30 | 76 | +0,33% · +0,27% |
| ALAB ⚠ | 1 | +1,25% | +0,36% | +0,89% | 9:30 | 713 | +0,07% · +0,18% |
| LRCX ⚠ | 1 | +1,22% | +0,02% | +1,20% | 9:30 | 142 | +0,13% · +0,24% |
| HUT ⚠ | 1 | +1,21% | +0,62% | +0,58% | 9:30 | 191 | +0,44% · +0,39% |
| APP ⚠ | 1 | +1,10% | +0,14% | +0,96% | 9:30 | 998 | +0,06% · +0,18% |
| TEM ⚠ | 1 | +0,98% | +0,58% | +0,40% | 9:30 | 365 | +0,30% · +0,27% |
| FLNC ⚠ | 2 | +0,93% | +0,63% | +0,29% | 9:30 | 1839 | +0,20% · +0,21% |
| OKLO ⚠ | 1 | +0,72% | +0,01% | +0,71% | 9:30 | 624 | +0,42% · +0,36% |
| ONDS ⚠ | 4 | +0,70% | +0,49% | +0,22% | 9:30 | 665 | +0,26% · +0,24% |
| NBIS ⚠ | 3 | +0,69% | +0,36% | +0,34% | 9:30 | 97.050 | +0,03% · +0,02% |
| BWET ⚠ | 1 | +0,69% | +0,54% | +0,15% | 9:30 | 229 | +0,13% · +0,28% |
| CRWV ⚠ | 1 | +0,67% | +0,30% | +0,37% | 9:30 | 26.170 | +0,02% · +0,07% |
| BSP ⚠ | 2 | +0,67% | +0,32% | +0,35% | 9:30 | 290 | +0,13% · +0,23% |
| HPE ⚠ | 2 | +0,66% | +0,20% | +0,45% | 9:30 | 227 | +0,23% · +0,25% |
| DELL ⚠ | 1 | +0,66% | +0,59% | +0,07% | 9:30 | 11.437 | +0,06% · +0,05% |
| CYPH ⚠ | 2 | +0,65% | +0,37% | +0,29% | 9:30 | 619 | +0,16% · +0,43% |
| AXTI ⚠ | 3 | +0,65% | +0,22% | +0,43% | 9:30 | 21.134 | +0,03% · +0,07% |
| TTWO ⚠ | 4 | +0,63% | +0,54% | +0,09% | 9:30 | 1522 | +0,07% · +0,12% |
| MRVL ⚠ | 1 | +0,62% | +0,40% | +0,22% | 9:30 | 46.312 | +0,02% · +0,02% |
| SNOW ⚠ | 1 | +0,58% | +0,35% | +0,23% | 9:30 | 159 | +0,38% · +0,32% |
| IONQ ⚠ | 2 | +0,56% | +0,23% | +0,33% | 9:31 | 2490 | +0,23% · +0,15% |
| AAOI ⚠ | 4 | +0,55% | +0,39% | +0,16% | 9:30 | 37.822 | +0,07% · +0,06% |
| SMCI ⚠ | 1 | +0,54% | +0,16% | +0,39% | 9:30 | 2572 | +0,10% · +0,14% |
| BE ⚠ | 2 | +0,50% | +0,36% | +0,14% | 9:30 | 31.232 | +0,05% · +0,04% |
| IREN ⚠ | 4 | +0,47% | +0,26% | +0,21% | 9:30 | 13.251 | +0,05% · +0,07% |
| COHR ⚠ | 3 | +0,39% | +0,18% | +0,21% | 9:30 | 9382 | +0,08% · +0,07% |
| GEV ⚠ | 1 | +0,35% | +0,26% | +0,09% | 9:30 | 273 | +0,13% · +0,18% |
| CIEN ⚠ | 2 | +0,33% | +0,18% | +0,16% | 9:30 | 172 | +0,19% · +0,21% |
| BABA ⚠ | 1 | +0,31% | +0,05% | +0,26% | 9:30 | 3915 | +0,07% · +0,04% |
| CBRS ⚠ | 1 | +0,20% | +0,34% | −0,14% | 9:30 | 16.549 | +0,04% · +0,07% |
| AVGO ⚠ | 1 | +0,20% | +0,18% | +0,02% | 9:30 | 14.936 | +0,02% · +0,06% |
| LITE ⚠ | 3 | +0,12% | +0,11% | +0,01% | 9:30 | 42.234 | +0,02% · +0,03% |
| SECZ ⚠ | 4 | +0,09% | +0,32% | −0,24% | 9:30 | 485 | +0,17% · +0,32% |
| WDC ⚠ | 1 | +0,07% | +0,15% | −0,08% | 9:30 | 16.979 | +0,04% · +0,05% |
| NOW ⚠ | 1 | +0,06% | +0,28% | −0,22% | 9:30 | 798 | +0,14% · +0,14% |
| MRNA ⚠ | 2 | +0,05% | +0,29% | −0,23% | 9:30 | 12.370 | +0,10% · +0,12% |
| USAR | 5 | −0,08% | +0,09% | −0,17% | 9:30 | 10.631 | +0,14% · +0,07% |
| SKHY ⚠ | 1 | −0,15% | +0,20% | −0,35% | 9:30 | 258.076 | +0,02% · +0,01% |

**Bitunix**

| Titolo | Entrate | Costo dalla soglia | Salto soglia → letto | Letto → eseguito | Ora tipica | Scambiato al minuto 9:30–9:45 (USDT) | Libro: spread · ordine da 1.500 USDT |
|---|---:|---:|---:|---:|---|---:|---|
| ASTS | 10 | +0,41% | +0,30% | +0,11% | 9:30 | 1039 | +0,04% · +0,05% |
| BNC ⚠ | 2 | +0,38% | +0,10% | +0,28% | 9:52 | 477 | +0,23% · +0,12% |
| AMD | 8 | +0,25% | +0,19% | +0,06% | 9:31 | 39.399 | +0,01% · +0,01% |
| ARM | 9 | +0,22% | +0,25% | −0,02% | 9:31 | 941 | +0,01% · +0,02% |
| BABA ⚠ | 3 | +0,22% | +0,07% | +0,15% | 9:32 | 1344 | +0,16% · +0,08% |
| SMCI | 6 | +0,20% | +0,16% | +0,04% | 9:31 | 1495 | +0,04% · +0,02% |
| CRCL | 11 | +0,16% | +0,19% | −0,03% | 9:31 | 54.573 | +0,02% · +0,01% |
| SKHY | 6 | +0,16% | +0,20% | −0,04% | 9:32 | 35.106 | +0,01% · +0,00% |
| TSM | 5 | +0,15% | +0,06% | +0,11% | 9:32 | 1100 | +0,03% · +0,03% |
| SNDK | 7 | +0,14% | +0,05% | +0,10% | 9:30 | 569.055 | +0,00% · +0,00% |
| USAR | 11 | +0,13% | +0,12% | +0,01% | 9:30 | 848 | +0,14% · +0,07% |
| QCOM ⚠ | 3 | +0,12% | +0,06% | +0,07% | 9:34 | 4111 | +0,01% · +0,01% |
| MSTR | 10 | +0,08% | +0,14% | −0,05% | 9:31 | 80.443 | +0,01% · +0,00% |
| AMZN ⚠ | 2 | +0,08% | +0,08% | +0,00% | 9:32 | 7440 | +0,00% · +0,00% |
| PLTR ⚠ | 3 | +0,08% | +0,10% | −0,02% | 9:30 | 5096 | +0,04% · +0,02% |
| TSLA ⚠ | 4 | +0,08% | +0,03% | +0,05% | 9:32 | 57.744 | +0,00% · +0,00% |
| MU | 10 | +0,07% | +0,11% | −0,05% | 9:31 | 52.272 | +0,00% · +0,00% |
| COIN | 6 | +0,07% | +0,07% | +0,00% | 9:31 | 16.165 | +0,01% · +0,00% |
| META ⚠ | 2 | +0,07% | +0,01% | +0,05% | 9:40 | 7830 | +0,01% · +0,01% |
| HOOD ⚠ | 3 | +0,06% | +0,04% | +0,02% | 9:30 | 11.817 | +0,01% · +0,01% |
| INTC | 6 | +0,05% | +0,05% | −0,00% | 9:34 | 67.396 | +0,02% · +0,01% |
| BE | 7 | +0,05% | +0,11% | −0,06% | 9:30 | 17.682 | +0,01% · +0,00% |
| NVO ⚠ | 1 | +0,05% | +0,02% | +0,03% | 9:33 | 84 | +0,02% · +0,01% |
| SPCX ⚠ | 3 | +0,02% | +0,01% | +0,01% | 9:31 | 223.660 | +0,02% · +0,01% |
| NVDA | 6 | +0,01% | +0,03% | −0,02% | 9:31 | 156.574 | +0,01% · +0,00% |
| EWY ⚠ | 1 | +0,01% | +0,00% | +0,01% | 9:37 | 5423 | +0,02% · +0,01% |
| QQQ ⚠ | 1 | −0,15% | — | — | 9:46 | 54.239 | +0,00% · +0,00% |

### Per fascia di liquidità all'apertura

**Bitget**

| Scambiato al minuto 9:30–9:45 | Titoli | Entrate | Costo dalla soglia | Salto (soglia → letto) | Letto → eseguito |
|---|---:|---:|---:|---:|---:|
| sotto 1.000 USDT | 19 | 31 | 0,75% | 0,38% | 0,37% |
| 1.000–10.000 USDT | 8 | 16 | 0,74% | 0,44% | 0,30% |
| sopra 10.000 USDT | 15 | 33 | 0,35% | 0,26% | 0,09% |

**Bitunix**

| Scambiato al minuto 9:30–9:45 | Titoli | Entrate | Costo dalla soglia | Salto (soglia → letto) | Letto → eseguito |
|---|---:|---:|---:|---:|---:|
| sotto 5.000 USDT | 9 | 50 | 0,23% | 0,17% | 0,06% |
| 5.000–40.000 USDT | 9 | 38 | 0,12% | 0,12% | 0,00% |
| sopra 40.000 USDT | 9 | 58 | 0,08% | 0,10% | −0,01% |

Su tutti e due gli exchange il costo scende con la liquidità. Su Bitget anche i titoli più liquidi costano 0,35%, il quadruplo dei titoli liquidi di Bitunix.

## 4. Quanto pesa ogni causa

| Causa | Bitget | Bitunix |
|---|---:|---:|
| **Ritardo di lettura** (secondi tra il superamento della soglia e la nostra lettura, più l'attesa dell'invio) | **0,27% (46%)** | circa 0,05% (circa 35%) |
| **Salto del prezzo** (il primo scambio oltre la soglia è già oltre) | **0,15% (25%)** | circa 0,07% (circa 50%) |
| **Impatto sul libro e movimento durante l'invio** | **0,17% (29%)** | 0,02% (circa 15%) |
| **Totale dalla soglia** | **0,58%** | **0,14%** |
| Commissione d'entrata | 0,06% | 0,05% |

**Bitunix:** senza gli scambi uno per uno la divisione tra ritardo e salto è una stima.
- Quando le letture sono a circa 1 secondo, dalla soglia al prezzo letto costa 0,078%: è quasi tutto salto, perché con 1 secondo di ritardo il prezzo si muove poco.
- Il resto (0,128 − 0,078) viene dai giri rallentati, quindi è ritardo.

**La differenza tra Bitget e Bitunix (0,44%) si spiega soprattutto con il ritardo:**
- **ritardo:** circa 0,22%, la metà della differenza. Su Bitget tra il superamento della soglia e l'invio dell'ordine passano in media 10,4 secondi, su Bitunix circa 1,5. Il prezzo all'apertura si muove in media dello 0,0175% al secondo (regressione sulle 80 entrate Bitget);
- **impatto e movimento durante l'invio:** circa 0,15%;
- **salto del mercato:** circa 0,08%.

Ritardo e impatto, poi, sono più alti su Bitget anche per la liquidità: un libro più sottile si muove di più nello stesso tempo.

## 5. Cosa si potrebbe fare su Bitget (solo numeri, niente è applicato)

### Ordine limite alla soglia

**Sulle 80 entrate reali,** con gli scambi uno per uno: l'ordine limite parte quando è partito davvero l'ordine a mercato, ed è eseguito se dopo un qualunque scambio torna alla soglia. Commissione d'entrata 0,02% (maker) invece di 0,06%; uscite uguali a quelle vere.

| Attesa massima | Eseguite | Perse | Risultato delle perse (vero) | Risparmio sulle eseguite | Risultato con l'ordine limite | Risultato vero |
|---:|---:|---:|---:|---:|---:|---:|
| 5 s | 31 | 49 | +11,99 | +1,08 | +0,98 | **+11,89** |
| 30 s | 39 | 41 | +11,73 | +2,47 | +2,63 | +11,89 |
| 60 s | 45 | 35 | +12,90 | +3,10 | +2,09 | +11,89 |
| 5 min | 52 | 28 | +15,09 | +4,69 | +1,49 | +11,89 |

- **Le entrate che non tornano alla soglia sono quelle buone:**
  - delle 28 che in 5 minuti non tornano mai, 25 sono vincenti, con un risultato medio di +0,54 USDT;
  - quelle che tornano fanno in media −0,06.
- Con l'ordine limite si risparmia lo slittamento ma si perdono proprio i trade migliori. Per questa strategia di rottura è peggio.
- Il campione è piccolo (80 entrate, 8 giorni), ma la differenza è grande e va tutta nella stessa direzione.

### Simulazione su un anno

**Condizioni:**
- 3/11/2025 – 30/11/2026, 272 giorni, 111 titoli.
- Regole del Reale, trade da 150 USDT, uscite con lo slittamento misurato.

**Varianti:**
- **Slittamento d'entrata per liquidità**, misurato sulle entrate reali: 0,75% sotto 10.000 USDT scambiati al minuto, 0,35% sopra.
- **Ordine limite sulle candele:** eseguito se il prezzo torna alla soglia nella stessa candela dopo il superamento o entro N minuti. Commissione media 0,04%.
- **La colonna «t»** confronta ogni variante con la seconda riga (slittamento per liquidità).
  - Per «lettura più veloce» t è alto per costruzione: sono gli stessi trade con un costo più basso. Conta quanto è credibile la stima di −0,16%.

| Variante | Trade | Netto (USDT) | Calo massimo | Profit factor | Giorni del Reale (18–30/11) | t |
|---|---:|---:|---:|---:|---:|---:|
| Slittamento medio 0,61% su tutti i titoli (come la Simulazione di oggi) | 2.475 | −1.629 | 1.729 | 0,63 | +82,5 | |
| **Slittamento per liquidità** | 2.475 | **−976** | 1.079 | 0,76 | +91,1 | |
| Solo titoli con almeno 1.000 USDT al minuto (55 titoli) | 2.325 | −887 | 1.008 | 0,77 | +107,0 | 0,7 |
| Solo titoli con almeno 10.000 USDT al minuto (38 titoli) | 2.224 | −581 | 719 | 0,83 | +132,8 | 2,5 |
| Lettura più veloce (−0,16% d'entrata), tutti i titoli | 2.475 | −442 | 572 | 0,88 | +106,5 | (7,5) |
| **Lettura più veloce + solo titoli con almeno 10.000 USDT al minuto** | 2.224 | **−77** | 303 | 0,98 | +155,7 | (5,5) |
| Ordine limite alla soglia, solo nella stessa candela | 1.815 | −991 | 1.031 | 0,67 | +15,7 | −0,1 |
| Ordine limite, attesa fino a 1 minuto | 2.143 | −940 | 967 | 0,72 | −8,9 | 0,2 |
| Ordine limite, attesa fino a 5 minuti | 2.278 | −894 | 929 | 0,75 | −8,9 | 0,4 |

**Cosa dicono:**

- **Escludere i titoli poco scambiati aiuta.**
  - Con almeno 10.000 USDT al minuto, la perdita dell'anno scende da −976 a −581 (t 2,5) e nei giorni del Reale si passa da +91 a +133.
  - **Limiti:**
    - la liquidità usata per scegliere i titoli è quella di novembre 2026, applicata a tutto l'anno;
    - lo slittamento per fascia viene da 80 entrate (33 nella fascia liquida).
  - Va riverificato quando ci saranno più entrate reali.
- **La lettura più veloce è la leva più grande.** Togliere circa 0,16% per entrata dimezza la perdita dell'anno. Insieme al filtro di liquidità porta Bitget quasi al pareggio sull'anno (−77) e a +156 nei giorni recenti.
  - **Limite:** lo 0,16% è una stima: velocità media del prezzo per il tempo risparmiato, da 10,4 a circa 1,5 s. Si saprà quanto vale davvero solo dopo averla fatta.
- **L'ordine limite sulle candele non migliora** (t vicino a 0) e nei giorni del Reale peggiora molto (da +91 a −9). La simulazione su candele è anche ottimista per l'ordine limite: suppone l'esecuzione appena il prezzo tocca la soglia, senza la coda del libro. Le entrate reali, sopra, dicono la stessa cosa in modo più netto.
- **Anche con tutte queste correzioni, su un anno Bitget resta in perdita o al pareggio.** È positivo solo nelle ultime settimane, quelle del Reale.

### Dove il campione non basta

- **Bitget:** 80 entrate in 8 giorni.
  - Le medie generali (0,58%, scomposizione) sono abbastanza stabili: su 80 entrate l'errore standard della media è circa 0,05%.
  - Le tabelle per titolo e per fascia invece no.
- **Bitunix:** 146 entrate in 15 giorni. La scomposizione tra salto e ritardo è una stima, senza gli scambi uno per uno.
- **Ordine limite:** sul campione reale la conclusione è netta. Sulla simulazione è neutra.
- **Filtro di liquidità e lettura più veloce:** promettenti, ma da confermare con più giorni di Reale. Per esempio, misurando lo slittamento per titolo nelle prossime settimane senza cambiare niente.

## Come rifare l'analisi

- **Entrate:** `wt_positions.exchange.slip` (soglia `sigIn`, prezzo letto `sigPx`, eseguito `fillIn`) e `exchange.timing` (`signalAt`, `orderAt`, `fillAt`).
- **Letture del controllo veloce:** `fast:first:<giorno>` (ultimo prezzo letto sotto la soglia `before`, primo oltre `at`/`px`) e `fast:runs:<giorno>`.
- **Scambi di Bitget:** `GET https://api.bitget.com/api/v2/mix/market/fills-history?symbol=…&productType=USDT-FUTURES&startTime=…&endTime=…&limit=1000` (pubblico).
- **Liquidità e libro:** docs/capitale-e-liquidita.md.
- **Simulazioni:** copia del motore con l'ordine limite e lo slittamento d'entrata per titolo, solo nella cartella di lavoro.

<!-- misura:inizio -->

## Misura dopo gli ordini in parallelo

Aggiornata il 2026-12-01 con `node scripts/misura-entrate.mjs` (docs/entrata-parallela.md). «Prima» = giorni fino al 2026-12-02 escluso, «dopo» = dal 2026-12-02. Solo entrate del controllo veloce. Valori: media · mediana.

| Exchange | Periodo | Giorni | Entrate | Costo dalla soglia | Soglia → letto | Letto → eseguito | Lettura precedente → lettura (s) | Lettura → invio (s) | Invio → riempimento (s) | Ordini già in volo |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Bitunix | prima | 15 | 144 | 0,145% · 0,092% | 0,128% · 0,059% | 0,016% · 0,024% | 3,42 · 1,09 | 1,06 · 0,56 | 0,53 · 0,51 | — |
| Bitunix | dopo | 0 | 0 | — | — | — | — | — | — | — |
| Bitget | prima | 8 | 80 | 0,581% · 0,556% | 0,343% · 0,282% | 0,239% · 0,217% | 6,00 · 5,33 | 5,08 · 3,30 | 1,05 · 1,00 | — |
| Bitget | dopo | 0 | 0 | — | — | — | — | — | — | — |

⚠ = meno di 20 entrate: troppo poche per confrontare.

**Intervallo tra due letture dei prezzi nella finestra d'entrata** (ogni chiamata del controllo veloce, dal 2/12):

Ancora nessuna chiamata registrata con gli ordini in parallelo. Prima: mediana 1,09 s su Bitunix e 5,33 s su Bitget al momento del segnale (sezione 1).

<!-- misura:fine -->
