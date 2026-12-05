# Ordine di arrivo, tutti i segnali e gli ultimi giorni

Analisi del 5/12/2026. Domanda: i giorni dal 1 al 4/12 sono andati male. È normale per questa strategia o c'è un problema?

**Solo analisi:** nessuna regola né comportamento del Reale o della Simulazione è cambiato.

## In breve

**Non c'è un problema tecnico:**
- Il Reale fa quello che farebbe la Simulazione con le stesse regole, sugli stessi giorni.
- **Bitunix, dal 1 al 4/12:** Reale −5,38, −6,37, +0,27, −7,72; Simulazione −9,09, −4,82, +1,69, −8,23.
- I costi d'entrata degli ultimi giorni sono quelli di sempre: 0,1–0,3% su Bitunix, 0,4–0,6% su Bitget.
- **Le perdite vengono dalla strategia su quei giorni,** non dall'esecuzione.

**Bitunix: −19,2 punti in 4 giorni sono rari, ma non nuovi.**
- Solo 3 finestre di 4 giorni su 182 della Simulazione (dal 13/3) sono state uguali o peggiori.
- Nella Simulazione c'è stato un calo di 38,5 punti tra fine giugno e inizio settembre, recuperato in 60 giorni di borsa, e uno di 17,4 a inizio giugno.
- **Presi tutti i segnali, dopo i costi misurati, la strategia su Bitunix è a zero:** −0,05% per trade, t −1,0. È positiva in 4 mesi su 10. Non è dimostrato che guadagni, né che perda.

**Bitget: gli ultimi giorni (−9,2 in 4 giorni) sono nella norma. Il problema è un altro: la norma è negativa.**
- Presi tutti i segnali, con lo slittamento misurato nel Reale (0,50% dalla soglia), la strategia perde 0,41% per trade (t −13). È negativa in **tutti i 13 mesi**.
- La Simulazione con le regole del Reale perde in media 1,3 punti al giorno.
- I 12 giorni di Reale (+12,3 in tutto) sono andati meglio grazie ai primi segnali arrivati, che sono migliori della media, e un po' alla fortuna.

**L'ordine di arrivo conta su Bitget:**
- I primi 10 segnali arrivati fanno 0,44 punti per trade meglio degli altri dello stesso giorno (t 2,6, su 62 giorni con gli scambi al secondo).
- Chi arriva nei primi 10 secondi è il gruppo migliore: +0,18%.
- Ma anche i primi arrivati sono solo intorno a zero dopo i costi.

## Come è fatta l'analisi

**Regole e costi:**
- Regole del Reale del 4/12 (impostazioni del giorno): 10 posti, stop 1,5 unità, freno 8%, margine 10%, leva 5.
- Costi veri:
  - slittamento misurato nel Reale per tipo d'entrata e d'uscita (Bitunix 0,18% dalla soglia, Bitget 0,50%);
  - commissione 0,06% per lato;
  - funding 0,01% per periodo.
- Segnali in fila per ordine di arrivo dove ci sono i dati al secondo (Bitget: scambi dal 9/9; Bitunix: registro del Reale dal 12/11).

**Due Simulazioni:**
- **Tutti i segnali:** nessun limite di posti, nessun freno; ogni segnale diventa un trade con le regole d'uscita.
- **Come il Reale:** 10 posti, freno e limiti.

**Periodi:**
- Bitunix dal 13/3/2026 (inizio dell'archivio), 32 titoli;
- Bitget dal 1/12/2025, 111 titoli.

**Misure:**
- Risultati dei trade in % del valore della posizione, dopo i costi. Ogni trade vale circa metà del capitale, quindi −2% su un trade sono circa −1 punto sul giorno.
- Risultati dei giorni in % del capitale.
- «Stop pieno» = uscita allo stop iniziale, mai spostato.

## 1. Tutti i segnali

#### Bitunix: tutti i segnali (32 titoli, dal 13/03/2026 al 04/12/2026, 185 giorni)

| Periodo | Segnali | Vincenti | Guadagno medio | Perdita media | Rapporto | Risultato atteso per trade | t | Stop pieni |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **tutto il periodo** | 2162 | 65,7% | +1,12% | −2,28% | 0,49 | **−0,047%** | −1,0 | 306 (14,2%) |
| 03/2026 | 26 | 69,2% | +1,05% | −1,63% | 0,65 | **+0,227%** | 0,7 | 3 (11,5%) |
| 04/2026 | 142 | 69,0% | +0,91% | −1,68% | 0,54 | **+0,105%** | 0,8 | 20 (14,1%) |
| 05/2026 | 188 | 65,4% | +1,24% | −1,87% | 0,66 | **+0,164%** | 1,1 | 29 (15,4%) |
| 06/2026 | 274 | 68,2% | +1,10% | −2,60% | 0,43 | **−0,071%** | −0,5 | 42 (15,3%) |
| 07/2026 | 320 | 64,4% | +1,29% | −2,63% | 0,49 | **−0,108%** | −0,8 | 50 (15,6%) |
| 08/2026 | 270 | 60,0% | +1,09% | −2,43% | 0,45 | **−0,314%** | −2,2 | 32 (11,9%) |
| 09/2026 | 275 | 62,2% | +1,08% | −1,83% | 0,59 | **−0,025%** | −0,2 | 36 (13,1%) |
| 10/2026 | 266 | 68,0% | +0,92% | −1,96% | 0,47 | **−0,005%** | −0,0 | 34 (12,8%) |
| 11/2026 | 345 | 71,3% | +1,26% | −2,73% | 0,46 | **+0,114%** | 0,9 | 52 (15,1%) |
| 12/2026 | 56 | 50,0% | +0,86% | −2,48% | 0,35 | **−0,811%** | −2,8 | 8 (14,3%) |

Mesi con risultato atteso positivo: 4 su 10; deviazione tra i mesi 0,302 punti per trade.

| Gruppo | Segnali | Vincenti | Guadagno medio | Perdita media | Rapporto | Risultato atteso | t | Stop pieni |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| long | 1032 | 66,0% | +1,09% | −2,23% | 0,49 | **−0,038%** | −0,6 | 150 (14,5%) |
| short | 1130 | 65,4% | +1,15% | −2,33% | 0,49 | **−0,055%** | −0,8 | 156 (13,8%) |
| liquidi (≥10.000 USDT/min) | 1255 | 67,2% | +1,12% | −2,44% | 0,46 | **−0,046%** | −0,7 | 174 (13,9%) |
| medi (1.000–10.000) | 580 | 60,9% | +0,90% | −1,87% | 0,48 | **−0,185%** | −2,4 | 85 (14,7%) |
| poco liquidi (<1.000) | 327 | 68,5% | +1,46% | −2,57% | 0,57 | **+0,192%** | 1,4 | 47 (14,4%) |

Uscite di tutti i segnali: ritracciamento 866 (media +1,16%) · nessuna conferma 594 (media +0,70%) · chiusura 357 (media −1,07%) · stop loss 306 (media −3,93%) · resistenza 39 (media +1,61%).

#### Bitget: tutti i segnali (111 titoli, dal 01/12/2025 al 04/12/2026, 256 giorni)

| Periodo | Segnali | Vincenti | Guadagno medio | Perdita media | Rapporto | Risultato atteso per trade | t | Stop pieni |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **tutto il periodo** | 7467 | 58,8% | +1,26% | −2,79% | 0,45 | **−0,406%** | −13,4 | 1422 (19,0%) |
| 12/2025 | 156 | 49,4% | +0,56% | −1,82% | 0,31 | **−0,642%** | −5,3 | 48 (30,8%) |
| 01/2026 | 161 | 59,6% | +0,83% | −2,03% | 0,41 | **−0,323%** | −2,4 | 39 (24,2%) |
| 02/2026 | 202 | 54,0% | +0,81% | −2,48% | 0,33 | **−0,706%** | −4,8 | 46 (22,8%) |
| 03/2026 | 206 | 58,3% | +0,84% | −2,30% | 0,36 | **−0,472%** | −3,4 | 48 (23,3%) |
| 04/2026 | 251 | 56,6% | +0,79% | −1,98% | 0,40 | **−0,410%** | −3,7 | 53 (21,1%) |
| 05/2026 | 494 | 62,1% | +1,25% | −2,73% | 0,46 | **−0,253%** | −2,3 | 93 (18,8%) |
| 06/2026 | 732 | 61,5% | +1,54% | −3,38% | 0,46 | **−0,353%** | −3,0 | 135 (18,4%) |
| 07/2026 | 996 | 59,3% | +1,37% | −3,13% | 0,44 | **−0,462%** | −5,2 | 197 (19,8%) |
| 08/2026 | 897 | 56,2% | +1,17% | −2,91% | 0,40 | **−0,615%** | −6,9 | 158 (17,6%) |
| 09/2026 | 892 | 54,7% | +1,02% | −2,29% | 0,45 | **−0,479%** | −6,7 | 164 (18,4%) |
| 10/2026 | 1050 | 57,0% | +1,27% | −2,69% | 0,47 | **−0,432%** | −5,4 | 206 (19,6%) |
| 11/2026 | 1209 | 65,9% | +1,54% | −3,28% | 0,47 | **−0,107%** | −1,3 | 199 (16,5%) |
| 12/2026 | 221 | 51,6% | +1,29% | −2,64% | 0,49 | **−0,612%** | −3,5 | 36 (16,3%) |

Mesi con risultato atteso positivo: 0 su 13; deviazione tra i mesi 0,169 punti per trade.

| Gruppo | Segnali | Vincenti | Guadagno medio | Perdita media | Rapporto | Risultato atteso | t | Stop pieni |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| long | 3462 | 57,7% | +1,21% | −2,70% | 0,45 | **−0,442%** | −10,3 | 688 (19,9%) |
| short | 4005 | 59,8% | +1,30% | −2,87% | 0,45 | **−0,376%** | −8,8 | 734 (18,3%) |
| liquidi (≥10.000 USDT/min) | 3612 | 59,7% | +1,32% | −2,95% | 0,45 | **−0,400%** | −8,7 | 667 (18,5%) |
| medi (1.000–10.000) | 1295 | 60,2% | +1,29% | −2,92% | 0,44 | **−0,388%** | −5,2 | 233 (18,0%) |
| poco liquidi (<1.000) | 2560 | 56,9% | +1,16% | −2,51% | 0,46 | **−0,425%** | −9,1 | 522 (20,4%) |

Uscite di tutti i segnali: ritracciamento 2738 (media +1,24%) · chiusura 1636 (media −1,24%) · nessuna conferma 1450 (media +0,88%) · stop loss 1422 (media −4,20%) · resistenza 221 (media +1,31%).

**Cosa dicono:**
- **Bitunix:** presi tutti, i segnali sono a zero dopo i costi (−0,05% per trade, t −1,0).
  - Vincono 2 volte su 3, ma la perdita media è il doppio del guadagno medio (rapporto 0,49), e uno stop pieno costa circa −3,9%.
  - Da mese a mese cambia molto: da +0,23% a −0,31% per trade, 4 mesi positivi su 10.
  - Dicembre (4 giorni) è il peggiore: −0,81%.
- **Bitget:** presi tutti, i segnali perdono chiaramente: −0,41% per trade, negativi in tutti i 13 mesi.
  - La differenza con Bitunix viene soprattutto dal costo d'entrata, 0,50% contro 0,18% dalla soglia.
  - Pesano anche gli stop pieni più frequenti (19% contro 14%).
  - Long e short sono uguali; i titoli liquidi non salvano il risultato.
  - Il miglior mese, novembre, è a −0,11%.

## 2. I trade presi contro tutti i segnali

**Bitunix**

- **Simulazione come il Reale (10 posti, segnali in fila per ordine di arrivo dove ci sono i dati, altrimenti per lista)**, 112 giorni in cui i segnali erano più dei posti: media dei presi meno media di tutti i segnali del giorno +0,094 punti per trade (t 2,3); presi +0,052%, tutti −0,049%.
- Solo giorni con l'ordine di arrivo vero (registro del Reale), 16 giorni: +0,030 punti per trade (t 0,2).
- **Reale** (19 giorni): i titoli presi dal Reale, valutati con l'esito simulato, meno la media di tutti i segnali del giorno: +0,024 punti per trade (t 0,2) — solo la scelta. Con l'esito vero del Reale (scelta + esecuzione): +0,085 (t 0,5).

**Bitget**

- **Simulazione come il Reale (10 posti, segnali in fila per ordine di arrivo dove ci sono i dati, altrimenti per lista)**, 188 giorni in cui i segnali erano più dei posti: media dei presi meno media di tutti i segnali del giorno +0,183 punti per trade (t 2,6); presi −0,236%, tutti −0,402%.
- Solo giorni con l'ordine di arrivo vero (scambi), 62 giorni: +0,207 punti per trade (t 1,5).
- **Reale** (12 giorni): i titoli presi dal Reale, valutati con l'esito simulato, meno la media di tutti i segnali del giorno: +0,495 punti per trade (t 1,9) — solo la scelta. Con l'esito vero del Reale (scelta + esecuzione): +0,343 (t 1,5).

**Chi arriva prima** (giorni con l'ordine di arrivo; rango = posto nella fila del giorno per istante di superamento della soglia)

**Bitunix** (16 giorni, registro del Reale: campione piccolo)

| Arrivo nel giorno | Segnali | Vincenti | Guadagno medio | Perdita media | Rapporto | Risultato atteso | t | Stop pieni |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–5 | 80 | 78,8% | +1,50% | −4,59% | 0,33 | **+0,205%** | 0,7 | 10 (12,5%) |
| 6–10 | 80 | 67,5% | +1,26% | −2,56% | 0,49 | **+0,017%** | 0,1 | 13 (16,3%) |
| 11–20 | 91 | 67,0% | +1,03% | −1,75% | 0,59 | **+0,111%** | 0,6 | 11 (12,1%) |
| oltre 20 | 5 | 40,0% | +0,22% | −0,36% | 0,62 | **−0,127%** | −0,6 | 1 (20,0%) |
| entro 10 s dalle 9:30 | 7 | 57,1% | +1,62% | −6,13% | 0,26 | **−1,698%** | −1,1 | 3 (42,9%) |
| 10–60 s | 46 | 82,6% | +1,52% | −4,06% | 0,37 | **+0,548%** | 1,5 | 5 (10,9%) |
| dopo 60 s | 203 | 68,0% | +1,17% | −2,27% | 0,52 | **+0,068%** | 0,5 | 27 (13,3%) |
| primi 10, long | 58 | 65,5% | +1,28% | −3,30% | 0,39 | **−0,301%** | −0,9 | 12 (20,7%) |
| primi 10, short | 102 | 77,5% | +1,44% | −3,42% | 0,42 | **+0,345%** | 1,4 | 11 (10,8%) |
| primi 10, poco liquidi | 24 | 75,0% | +1,97% | −4,92% | 0,40 | **+0,245%** | 0,3 | 4 (16,7%) |
| primi 10, liquidi | 92 | 71,7% | +1,42% | −3,64% | 0,39 | **−0,009%** | −0,0 | 16 (17,4%) |
| oltre 10, poco liquidi | 20 | 75,0% | +1,43% | −1,21% | 1,18 | **+0,771%** | 2,2 | 2 (10,0%) |
| oltre 10, liquidi | 44 | 72,7% | +0,86% | −1,54% | 0,56 | **+0,209%** | 0,9 | 4 (9,1%) |

Per giorno, primi 10 arrivati meno gli altri: −0,142 punti per trade su 16 giorni (t −0,3). Giorni con l'ordine di arrivo: 16.

**Bitget** (62 giorni, scambi al secondo)

| Arrivo nel giorno | Segnali | Vincenti | Guadagno medio | Perdita media | Rapporto | Risultato atteso | t | Stop pieni |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–5 | 310 | 67,1% | +1,94% | −3,80% | 0,51 | **+0,052%** | 0,3 | 57 (18,4%) |
| 6–10 | 310 | 65,5% | +1,66% | −3,33% | 0,50 | **−0,061%** | −0,4 | 49 (15,8%) |
| 11–20 | 620 | 62,3% | +1,37% | −3,19% | 0,43 | **−0,351%** | −3,1 | 103 (16,6%) |
| oltre 20 | 969 | 63,5% | +1,30% | −3,12% | 0,42 | **−0,316%** | −3,6 | 165 (17,0%) |
| entro 10 s dalle 9:30 | 343 | 69,1% | +2,06% | −4,04% | 0,51 | **+0,176%** | 0,9 | 58 (16,9%) |
| 10–60 s | 614 | 66,9% | +1,49% | −3,47% | 0,43 | **−0,152%** | −1,3 | 99 (16,1%) |
| dopo 60 s | 1252 | 61,0% | +1,27% | −3,00% | 0,42 | **−0,394%** | −5,3 | 217 (17,3%) |
| primi 10, long | 272 | 64,7% | +1,74% | −3,30% | 0,53 | **−0,040%** | −0,2 | 49 (18,0%) |
| primi 10, short | 348 | 67,5% | +1,85% | −3,78% | 0,49 | **+0,023%** | 0,1 | 57 (16,4%) |
| primi 10, poco liquidi | 239 | 61,9% | +1,65% | −3,56% | 0,46 | **−0,332%** | −1,6 | 51 (21,3%) |
| primi 10, liquidi | 271 | 70,1% | +1,83% | −3,74% | 0,49 | **+0,166%** | 0,9 | 43 (15,9%) |
| oltre 10, poco liquidi | 635 | 66,0% | +1,27% | −2,99% | 0,42 | **−0,179%** | −1,8 | 103 (16,2%) |
| oltre 10, liquidi | 649 | 60,1% | +1,35% | −3,24% | 0,42 | **−0,481%** | −4,3 | 113 (17,4%) |

Per giorno, primi 10 arrivati meno gli altri: +0,437 punti per trade su 62 giorni (t 2,6). Giorni con l'ordine di arrivo: 62.

**Costo d'entrata vero per posto nel giorno, lato e liquidità** (entrate veloci del Reale)

**Bitunix**

| Entrate vere del Reale | Entrate | Costo dalla soglia (media) | Risultato medio vero |
|---|---:|---:|---:|
| 1ª–3ª del giorno | 57 | +0,110% | +0,21% |
| 4ª–6ª | 55 | +0,149% | +0,12% |
| 7ª–10ª | 72 | +0,121% | −0,22% |
| long | 70 | +0,116% | −0,03% |
| short | 114 | +0,132% | +0,04% |
| poco liquidi | 30 | +0,217% | −0,12% |
| medi | 45 | +0,180% | +0,08% |
| liquidi | 109 | +0,079% | +0,02% |

**Bitget**

| Entrate vere del Reale | Entrate | Costo dalla soglia (media) | Risultato medio vero |
|---|---:|---:|---:|
| 1ª–3ª del giorno | 36 | +0,449% | +0,28% |
| 4ª–6ª | 36 | +0,752% | −0,33% |
| 7ª–10ª | 48 | +0,470% | +0,56% |
| long | 42 | +0,613% | −0,07% |
| short | 78 | +0,513% | +0,35% |
| poco liquidi | 47 | +0,628% | −0,43% |
| medi | 23 | +0,720% | +0,29% |
| liquidi | 50 | +0,394% | +0,77% |

**Cosa dicono:**
- **Bitget:**
  - i trade presi sono migliori della media di tutti i segnali del giorno: +0,18 punti per trade, t 2,6;
  - il motivo è che i primi arrivati sono migliori: +0,44 punti i primi 10 rispetto agli altri, t 2,6 su 62 giorni;
  - **è oltre la fortuna;**
  - il vantaggio è dei titoli liquidi (primi 10 liquidi +0,17%) più che dei poco liquidi (−0,33%);
  - anche così i trade presi restano negativi (−0,24% per trade).
  - Le scelte del Reale nei suoi 12 giorni sono state ancora migliori (+0,50, t 1,9): in parte è il vantaggio dei primi arrivati, in parte fortuna.
- **Bitunix:**
  - i presi sono un po' migliori di tutti i segnali (+0,09, t 2,3);
  - nei giorni con l'ordine di arrivo vero la differenza sparisce (+0,03, t 0,2, 16 giorni).
  - Troppo pochi giorni per dire se arrivare prima conti.
- **I costi d'entrata non crescono con il posto nella giornata.**
  - Su Bitget dipendono dalla liquidità: 0,39% sui titoli liquidi, 0,63% sui poco liquidi.
  - Su Bitunix allo stesso modo: 0,08% contro 0,22%.
  - Il risultato vero è migliore sui titoli liquidi di Bitget (+0,77% per trade contro −0,43%), ma con 47–50 entrate per gruppo.

## 3. Gli ultimi giorni nel contesto

**Distribuzione dei risultati giornalieri e cali**

**Bitunix**

- **Simulazione come il Reale, 185 giorni** (risultato del giorno in % del capitale): mediana +0,00, 10° percentile −5,10, 5° −7,02, peggiore −10,35; 90° +5,19, migliore +11,46; giorni positivi 93 su 185; media +0,10 al giorno.
- 3 giorni di fila a −10% o peggio (somma): 16 finestre su 183 (8,7%), 7 episodi distinti.
- 4 giorni di fila a −10% o peggio (somma): 19 finestre su 182 (10,4%), 7 episodi distinti.
- 5 giorni di fila a −10% o peggio (somma): 24 finestre su 181 (13,3%), 8 episodi distinti.
- Cali dal massimo di almeno 10 punti: 3. −38,5 (dal 23/06, fondo il 02/09, recuperato in 60 giorni di borsa dopo il fondo); −23,2 (dal 30/11, fondo il 04/12, non ancora recuperato); −17,4 (dal 28/05, fondo il 09/06, recuperato in 8 giorni di borsa dopo il fondo).
- **Reale, 19 giorni**: somma +1,6, media +0,08 al giorno, peggiore −10,36, migliore +9,22; calo massimo dal massimo −23,3; oggi a −19,2 dal massimo.

**Bitget**

- **Simulazione come il Reale, 256 giorni** (risultato del giorno in % del capitale): mediana −1,25, 10° percentile −8,82, 5° −9,53, peggiore −12,43; 90° +5,64, migliore +17,92; giorni positivi 85 su 256; media −1,32 al giorno.
- 3 giorni di fila a −10% o peggio (somma): 60 finestre su 254 (23,6%), 28 episodi distinti.
- 4 giorni di fila a −10% o peggio (somma): 79 finestre su 253 (31,2%), 29 episodi distinti.
- 5 giorni di fila a −10% o peggio (somma): 106 finestre su 252 (42,1%), 33 episodi distinti.
- Cali dal massimo di almeno 10 punti: 1. −382,7 (dal 01/12, fondo il 05/11, non ancora recuperato).
- **Reale, 12 giorni**: somma +12,3, media +1,03 al giorno, peggiore −8,15, migliore +6,52; calo massimo dal massimo −13,4; oggi a −13,4 dal massimo.

Per Bitget il «calo dal massimo» della Simulazione non è un episodio: la somma scende quasi senza sosta, perché il risultato medio è −1,3 punti al giorno.

**Giorno per giorno**

Reale e Simulazione dal confronto serale (versione 2: ordine vero e slittamento misurato). Long e short con il risultato in punti del capitale.

| Giorno | Exchange | Reale | Simulazione (confronto serale) | Vinti / persi | Long (risultato) | Short (risultato) | Titoli peggiori | Uscite | Costo d'entrata medio | QQQ 9:30→10:00 · giornata | SPY giornata |
|---|---|---:|---:|---|---|---|---|---|---:|---|---:|
| 25/11 | Bitunix | **+8,58%** | +9,62% | 10 / 0 | 2 (+1,4) | 8 (+7,2) | AMD +0,2%, NVDA +0,2%, SMCI +1,2% | ritracciamento 4, nessuna conferma 6 | +0,11% | +0,21% · +2,73% | +1,93% |
| 25/11 | Bitget | **+1,99%** | +0,84% | 8 / 2 | 1 (+0,6) | 9 (+1,4) | FLNC −7,6%, DJT −0,2%, HUT +0,6% | stop loss 1, nessuna conferma 7, ritracciamento 2 | +0,84% | +0,21% · +2,73% | +1,93% |
| 27/11 | Bitunix | **+8,15%** | +9,08% | 10 / 0 | 0 (+0,0) | 10 (+8,1) | COIN +0,1%, SKHY +0,8%, ARM +0,8% | ritracciamento 6, nessuna conferma 4 | +0,28% | −1,24% · +0,72% | +0,60% |
| 27/11 | Bitget | **+6,52%** | +7,89% | 8 / 2 | 0 (+0,0) | 10 (+6,5) | HPE −2,4%, ONDS −0,2%, SKHY +0,7% | nessuna conferma 4, ritracciamento 5, chiusura 1 | +0,55% | −1,24% · +0,72% | +0,60% |
| 30/11 | Bitunix | **+3,48%** | −2,15% | 9 / 1 | 7 (+2,4) | 3 (+1,1) | AMD −2,1%, TSLA +0,2%, INTC +0,6% | nessuna conferma 6, ritracciamento 2, chiusura 2 | +0,09% | −0,18% · +0,30% | +0,02% |
| 30/11 | Bitget | **−0,82%** | −1,14% | 4 / 6 | 4 (+8,2) | 6 (−9,0) | DJT −6,6%, CYPH −5,7%, TTWO −4,2% | chiusura 4, stop loss 1, ritracciamento 4, nessuna conferma 1 | +0,54% | −0,18% · +0,30% | +0,02% |
| 01/12 | Bitunix | **−5,38%** | −9,09% | 4 / 6 | 4 (+0,3) | 6 (−5,6) | HOOD −3,7%, BNC −3,5%, ARM −3,0% | nessuna conferma 3, chiusura 4, ritracciamento 2, stop loss 1 | −0,30% | +0,76% · +1,33% | +0,51% |
| 01/12 | Bitget | **+4,16%** | −10,96% | 6 / 4 | 8 (+6,3) | 2 (−2,2) | HOOD −3,7%, BSP −0,7%, NOW −0,5% | stop loss 1, chiusura 1, ritracciamento 5, nessuna conferma 3 | +0,42% | +0,76% · +1,33% | +0,51% |
| 02/12 | Bitunix | **−6,37%** | −4,82% | 4 / 6 | 6 (−1,9) | 4 (−4,4) | BE −4,6%, INTC −3,6%, SNDK −2,9% | chiusura 6, nessuna conferma 2, stop loss 1, ritracciamento 1 | +0,12% | +0,21% · +0,10% | +0,16% |
| 02/12 | Bitget | **−2,49%** | −2,74% | 7 / 3 | 7 (+4,1) | 3 (−6,6) | SECZ −8,2%, HUT −6,5%, NBIS −0,2% | ritracciamento 5, nessuna conferma 3, stop loss 2 | +0,60% | +0,21% · +0,10% | +0,16% |
| 03/12 | Bitunix | **+0,27%** | +1,69% | 8 / 2 | 5 (+1,3) | 5 (−1,0) | COIN −4,8%, MU −0,3%, BE +0,2% | stop loss 1, ritracciamento 2, nessuna conferma 6, chiusura 1 | +0,27% | +0,63% · +1,26% | +0,78% |
| 03/12 | Bitget | **−8,15%** | −3,13% | 4 / 6 | 3 (−0,7) | 7 (−7,4) | AAOI −7,3%, COIN −4,9%, BSP −4,5% | nessuna conferma 2, ritracciamento 4, stop loss 1, freno di mercato 3 | +0,41% | +0,63% · +1,26% | +0,78% |
| 04/12 | Bitunix | **−7,72%** | −8,23% | 5 / 5 | 8 (−9,1) | 2 (+1,4) | USAR −7,3%, CRCL −4,6%, SMCI −4,2% | ritracciamento 3, nessuna conferma 2, freno di mercato 2, stop loss 3 | +0,15% | −0,36% · −0,87% | −0,79% |
| 04/12 | Bitget | **−2,73%** | −1,05% | 7 / 3 | 3 (−3,2) | 7 (+0,4) | BOT −5,7%, MRNA −5,6%, COHR −2,2% | ritracciamento 5, nessuna conferma 2, stop loss 2, chiusura 1 | +0,50% | −0,36% · −0,87% | −0,79% |

**Dove si collocano i giorni dal 1 al 4/12** (percentile = quota dei giorni della Simulazione come il Reale andati peggio o uguale)

- **Bitunix**: 1–4/12 −5,38 (9° percentile), −6,37 (7° percentile), +0,27 (52° percentile), −7,72 (4° percentile); somma dei 4 giorni −19,2, peggio del 98% delle finestre di 4 giorni della Simulazione (3 finestre su 182 uguali o peggiori).
- **Bitget**: 1–4/12 +4,16 (85° percentile), −2,49 (39° percentile), −8,15 (16° percentile), −2,73 (35° percentile); somma dei 4 giorni −9,2, peggio del 65% delle finestre di 4 giorni della Simulazione (88 finestre su 253 uguali o peggiori).

**Cosa dicono:**
- **Bitunix:**
  - tre giorni su quattro tra il 4° e il 9° percentile, insieme peggio del 98% delle finestre di 4 giorni;
  - **è fuori dal solito ma non dal già visto:** la Simulazione ha avuto 3 finestre così e un calo di 38,5 punti;
  - la Simulazione di quegli stessi giorni ha perso quanto il Reale (somma −20,5 contro −19,2), quindi sono stati giorni cattivi per le regole, non per l'esecuzione;
  - il mercato non ha fatto niente di estremo: QQQ tra −0,9% e +1,3% nella giornata.
  - Il 4/12 il Reale era lungo su 8 titoli in un giorno in discesa (QQQ −0,87%), con 2 uscite per il freno e 3 stop.
- **Bitget:**
  - i 4 giorni sono nella norma della Simulazione, peggio solo del 65% delle finestre;
  - il 3/12 il Reale (−8,15) ha fatto peggio della Simulazione (−3,13): ha chiuso 3 posizioni con il freno di mercato, la Simulazione no;
  - è l'unico giorno con una differenza da guardare.

## 4. Cosa è dimostrato e cosa no

**Dimostrato:**
- **Bitget: presi tutti i segnali, dopo i costi misurati, la strategia perde** (−0,41% per trade, t −13, 7.467 segnali, 13 mesi su 13 negativi).
  - Anche i trade presi con le regole del Reale perdono (−0,24% per trade, −1,3 punti al giorno).
  - **Condizione:** che lo slittamento misurato su 30 entrate del Reale valga per tutto l'anno e per tutti i titoli. È la stessa misura che dà circa 0,5–0,6% in docs/slittamento-entrata.md.
- **Bitget: i primi arrivati sono migliori degli altri** (+0,44 punti per trade, t 2,6, 62 giorni).
- **Nessun problema tecnico negli ultimi giorni:** il Reale segue la Simulazione con gli stessi costi d'entrata di sempre.

**Non dimostrato (campione troppo piccolo o risultato vicino a zero):**
- **Che la strategia su Bitunix guadagni o perda:** −0,05% per trade con t −1,0, mesi alternati. Servono molti più mesi per distinguere un piccolo vantaggio da zero.
- **Che il Reale Bitget sia positivo:** 12 giorni, +12,3 punti in tutto, contro una Simulazione dell'anno negativa ogni mese. Con una deviazione giornaliera di circa 6 punti, 12 giorni non bastano.
- **Che su Bitunix arrivare prima conti:** 16 giorni con il registro.
- **Costi e risultati per titolo e per gruppo di liquidità nel Reale:** 20–110 entrate per gruppo.
- **Simulazione all'indietro:**
  - usa le regole e i titoli di oggi su tutto il periodo;
  - per Bitget i titoli sono quelli disponibili oggi, quindi i mesi vecchi hanno meno segnali;
  - l'ordine di arrivo vero c'è solo dal 9/9 su Bitget e dal 12/11 su Bitunix; prima i posti vanno per lista.
- **Somme di punti giornalieri:** sono somme semplici, non composte; i cali in punti del capitale sono quindi approssimati.

## Come rifare l'analisi

Le simulazioni usano `simulationSteps` (shared/engine.js) con:
- `slipKinds` = slittamento misurato (`loadLiveSlip`);
- `orderData` = dati al secondo (`loadOrderData`, server/secs.js);
- capitale grande e cifra fissa per trade, così il risultato di ogni trade non dipende dagli altri;
- per «tutti i segnali»: `maxPos` 0, freno e limite giornaliero spenti.

Il Reale viene da `wt_positions` (risultato vero, `exchange.slip`, `exchange.timing`) e dal confronto serale (`cmp:` versione 2).

---

# Approfondimento del 5/12

**Solo analisi:** nessuna regola né comportamento del Reale o della Simulazione è cambiato.

## In breve

- **I risultati positivi di prima e lo zero di oggi non si contraddicono:** misurano cose diverse.
  - Il +28,6% era un solo mese (27/10–27/11), il migliore.
  - Il +185 erano i 10 trade presi al giorno fino al 30/11.
  - Lo zero (−0,05%) è la media di **tutti** i segnali fino al 4/12.
- **Il numero affidabile per il Reale Bitunix:** i trade presi con le regole di oggi fanno tra +0,02% e +0,05% per trade dopo i costi, con t tra 0,4 e 0,9. **Non si distinguono da zero.**
- **Nessun filtro sui titoli migliora in modo credibile, né su Bitunix né su Bitget,** verificato su un periodo separato:
  - su Bitunix il migliore nel periodo di scelta è tenere tutti i titoli;
  - su Bitget tutte le soglie restano in perdita anche nella verifica, quindi la soglia migliore nel periodo di scelta non regge.
- **Il 3/12 su Bitget il freno ha chiuso 3 posizioni nel Reale e non nella Simulazione** perché la Simulazione salvata quella sera aveva preso titoli diversi.
  - **Causa:** un difetto del confronto serale, spiegato nella sezione 3.
  - **Rifatta con i dati giusti,** la Simulazione prende gli stessi 10 titoli del Reale e fa −6,94% contro −8,15%.
  - **Il freno nella Simulazione non scatta lo stesso:** i trade chiusi prima delle 11:47 nel Reale sono andati 1,8 punti peggio, per entrate e uscite più care sui titoli che corrono all'apertura.

## 1. Perché prima Bitunix risultava positivo

| Analisi | Cosa misura | Periodo | Risultato |
|---|---|---|---:|
| docs/regole-strategia.md | regole del Reale, interesse composto su 300 USDT | 27/10–27/11, **23 giorni** | +28,6% |
| docs/analisi-30-novembre.md | 10 trade presi al giorno, 150 USDT per trade | 9/3–30/11, 181 giorni | +185 USDT (+0,077% per trade) |
| oggi, stessi trade presi | come sopra, costi misurati di oggi, ordine di arrivo | 13/3–30/11 | +119 USDT (+0,050% per trade, t 0,9) |
| oggi, trade presi fino al 4/12 | come sopra, con i primi 4 giorni di dicembre | 13/3–4/12 | +55 USDT (+0,022% per trade, t 0,4) |
| oggi, tutti i segnali | nessun limite di posti | 13/3–30/11 | −84 USDT (−0,027% per trade) |
| oggi, tutti i segnali fino al 4/12 | come sopra | 13/3–4/12 | −0,047% per trade (t −1,0) |
| oggi, trade presi, solo i giorni dal 27/10 al 27/11 | | 23 giorni | +87 USDT (+0,25% per trade, t 1,6) |

**Le differenze:**
1. **Periodo:**
   - il +28,6% viene da un mese solo, quello andato meglio: +0,25% per trade, oltre 5 volte la media dell'anno;
   - i primi 4 giorni di dicembre da soli tolgono 64 USDT ai trade presi.
2. **Popolazione:**
   - con il limite di 10 al giorno e l'ordine della lista (o di arrivo), i trade presi sono un po' migliori di tutti i segnali: +0,09 per trade, t 2,3, sezione 2 sopra;
   - tutti i segnali stanno sotto lo zero, i presi un poco sopra.
3. **Costi:**
   - lo slittamento misurato si ricalcola ogni sera sugli ultimi 30 trade di ogni tipo; oggi è 0,18% dalla soglia in entrata, 0,09% per le uscite a candela, 0,01% alla chiusura;
   - con gli stessi trade e lo stesso periodo il risultato scende da +185 a +119: è la parte dovuta a costi d'uscita ricalcolati, ordine di arrivo dal 12/11 e archivio ricaricato. Senza i valori di allora non si può dividere esattamente.
4. **Regole e titoli:** uguali (impostazioni del Reale, 32 titoli).

**Quale considerare:**
- I numeri sono tutti giusti, ma per decidere conta quello sul periodo più lungo, con i costi di oggi e sui trade che il Reale prende davvero: **+0,02–0,05% per trade, statisticamente zero.**
- Il +28,6% descrive un mese, non la strategia.

## 2. Filtri sui titoli: scelti su un periodo, verificati su un altro

**Metodo:**
- La regola si sceglie sui primi due terzi dei giorni e si verifica sull'ultimo terzo, senza ritoccarla.
  - **Bitunix:** scelta dal 13/3 all'09/09/2026 escluso, verifica dall'09/09/2026 al 4/12.
  - **Bitget:** scelta dal 1/12/2025 al 05/08/2026 escluso, verifica dal 05/08/2026 al 4/12.
- **Liquidità all'apertura:** mediana, nei soli giorni di scelta, del controvalore medio al minuto 9:30–9:44 di ogni titolo nell'archivio dell'exchange.
- Simulazione come il Reale: 10 posti, freno, ordine di arrivo dove c'è, slittamento misurato.
- Valori per trade in % della posizione; al giorno in punti del capitale; calo massimo in punti.

**Bitunix: soglia di liquidità**

| Regola | Titoli | Scelta: per trade · al giorno (t) · calo | Verifica: per trade · al giorno (t) · calo | Tutti i segnali dei titoli tenuti, verifica |
|---|---:|---:|---:|---:|
| liquidità ≥ 0 USDT/min (tutti) | 32 | +0,029% · +0,12 (+0,4) · 38 | +0,012% · +0,06 (+0,1) · 29 | −0,041% |
| liquidità ≥ 2.000 USDT/min | 24 | +0,004% · +0,02 (+0,1) · 40 | +0,004% · +0,02 (+0,0) · 24 | −0,046% |
| liquidità ≥ 5.000 USDT/min | 19 | −0,011% · −0,04 (−0,1) · 48 | −0,025% · −0,10 (−0,2) · 26 | −0,077% |
| liquidità ≥ 10.000 USDT/min | 13 | −0,018% · −0,05 (−0,2) · 52 | −0,014% · −0,05 (−0,1) · 25 | −0,031% |
| liquidità ≥ 20.000 USDT/min | 9 | −0,037% · −0,07 (−0,3) · 49 | −0,056% · −0,14 (−0,4) · 28 | −0,054% |
| liquidità ≥ 50.000 USDT/min | 7 | −0,074% · −0,12 (−0,6) · 47 | +0,000% · +0,00 (+0,0) · 17 | +0,002% |

**Bitget: soglia di liquidità**

| Regola | Titoli | Scelta: per trade · al giorno (t) · calo | Verifica: per trade · al giorno (t) · calo | Tutti i segnali dei titoli tenuti, verifica |
|---|---:|---:|---:|---:|
| liquidità ≥ 0 USDT/min (tutti) | 111 | −0,346% · −1,55 (−4,0) · 264 | −0,174% · −0,87 (−1,3) · 119 | −0,356% |
| liquidità ≥ 300 USDT/min | 83 | −0,346% · −1,55 (−4,0) · 264 | −0,230% · −1,15 (−1,9) · 138 | −0,376% |
| liquidità ≥ 1.000 USDT/min | 68 | −0,312% · −1,39 (−3,5) · 255 | −0,182% · −0,91 (−1,5) · 129 | −0,357% |
| liquidità ≥ 3.000 USDT/min | 54 | −0,328% · −1,42 (−3,5) · 241 | −0,251% · −1,26 (−2,2) · 149 | −0,379% |
| liquidità ≥ 10.000 USDT/min | 34 | −0,364% · −1,43 (−4,1) · 243 | −0,286% · −1,43 (−2,2) · 171 | −0,415% |
| liquidità ≥ 30.000 USDT/min | 21 | −0,483% · −1,58 (−5,6) · 269 | −0,317% · −1,45 (−2,9) · 138 | −0,415% |

**Costo d'entrata vero per titolo.** Si misura solo nel Reale, dal 9/11. Per non verificare sugli stessi dati, la regola si sceglie sui costi del Reale e si verifica sui mesi **prima** del Reale (Bitunix dal 13/3, Bitget dal 1/12/2025 all'8/11).

**Bitunix**

| Regola | Titoli tolti | Prima del Reale: per trade · al giorno | Tutti i segnali, prima del Reale |
|---|---|---:|---:|
| nessuna | — | +0,044% · +0,19 | — |
| costo d'entrata vero ≤ 0,3% | ASTS, BNC | +0,030% · +0,13 | — |
| costo d'entrata vero ≤ 0,2% | AMD, BABA, ARM, ASTS, BNC | −0,011% · −0,05 | — |
| costo d'entrata vero ≤ 0,15% | AMD, COIN, BABA, ARM, SNDK, CRCL, SKHY, ASTS, BNC, USAR | −0,151% · −0,49 | — |

**Bitget**

| Regola | Titoli tolti | Prima del Reale: per trade · al giorno | Tutti i segnali, prima del Reale |
|---|---|---:|---:|
| nessuna | — | −0,338% · −1,56 | — |
| costo d'entrata vero ≤ 0,8% | CBRS, SHAZ, CRDO, CYPH, ALAB, DJT, CRML, FLNC | −0,290% · −1,34 | — |
| costo d'entrata vero ≤ 0,6% | BE, CBRS, SHAZ, CRDO, TTWO, CYPH, ALAB, ONDS, DJT, CRML, FLNC, HPE | −0,278% · −1,29 | — |
| costo d'entrata vero ≤ 0,45% | BE, NBIS, AXTI, CBRS, BSP, SHAZ, CRDO, TTWO, CYPH, ALAB, ONDS, IONQ, DJT, CRML, FLNC, HPE | −0,366% · −1,69 | — |

**Limite:** la Simulazione dà a tutti i titoli lo stesso slittamento misurato. Togliere i titoli cari migliora il risultato vero anche per il costo risparmiato:
- **Bitget:** circa 0,2–0,25 punti sulle loro entrate (0,63% sui poco liquidi contro 0,50% di media);
- **Bitunix:** circa 0,04–0,1.
- Anche contando questo, i numeri sopra non cambiano segno.

**Cosa dicono:**
- **Bitunix:**
  - nel periodo di scelta la regola migliore è **tenere tutti i 32 titoli**: ogni soglia di liquidità peggiora il risultato;
  - nella verifica tutte le varianti stanno tra −0,06% e +0,01% per trade, cioè zero;
  - togliere i titoli con l'entrata più cara (ASTS, BNC, poi AMD, BABA, ARM…) peggiora i mesi prima del Reale: i titoli cari non erano i peggiori.
  - **Nessun filtro migliora in modo credibile.**
- **Bitget:**
  - nel periodo di scelta la soglia migliore è 1.000 USDT al minuto: −1,39 punti al giorno contro −1,55;
  - nella verifica fa −0,91 contro −0,87 senza soglia: il vantaggio sparisce, è adattamento al passato;
  - le soglie alte, che in docs/slittamento-entrata.md sembravano aiutare, peggiorano. Quella analisi aveva dato ai titoli liquidi uno slittamento più basso (0,35% contro 0,75%); qui il costo è uguale per tutti, quindi resta solo l'effetto dei titoli scelti, che è negativo;
  - togliere i titoli con l'entrata più cara aiuta un poco nei mesi prima del Reale (da −1,56 a −1,29/−1,34 al giorno, più il costo risparmiato), ma resta molto in perdita.
  - **Su Bitget nessun filtro sui titoli porta la strategia sopra lo zero.**

## 3. Il 3/12 su Bitget: freno nel Reale, non nella Simulazione

**Il Reale:**
- 10 posizioni aperte tra 9:30:01 e 9:30:11 (NOW, HUT, IONQ, MSTR, SNDK, COIN, BSP, CRM, ASTS, AAOI).
- Alle 11:47:16 la perdita del giorno arriva a −5,06 USDT, cioè −8,06% del capitale di 62,86: oltre il freno dell'8%.
  - Trade chiusi: −1,28; aperti: BSP, ASTS e AAOI a −3,78.
- Il freno chiude AAOI (−7,25%), BSP (−4,53%) e ASTS (−0,52%). Giornata −8,15%.

**La Simulazione salvata quella sera (−3,13%) aveva preso 6 titoli diversi:** CYPH, USAR, CBRS, WDC, CRCL e BE, quasi tutti in guadagno. Senza COIN, CRM e IONQ (in perdita nel Reale) non è mai arrivata a −8%.

**Perché titoli diversi: un difetto del confronto serale.**
- Il confronto di Bitget del 3/12 è stato calcolato alle 16:39 di New York.
- In quel momento il raccoglitore degli scambi al secondo (stesso giro del controllo ogni minuto, dopo il confronto) aveva salvato solo 2 titoli su 111; il giorno è stato completato alle 16:43.
- `loadOrderData` usa gli scambi appena ce n'è uno, e non passa al registro del Reale (che c'era). Così 47 segnali su 49 sono stati messi in fila per lista.
- **Lo stesso il 4/12:** calcolato alle 16:39, scambi completi alle 16:42, simulazione −1,05%.
- Il confronto non si rifà da solo, perché la versione è già quella nuova.
- **Correzione proposta (non applicata, era richiesta solo l'analisi):**
  1. in `loadOrderData` usare gli scambi solo per i giorni completi (`done`), altrimenti il registro;
  2. nel confronto serale aspettare gli scambi del giorno, come già si aspetta l'archivio;
  3. rifare i confronti di Bitget del 3/12 e del 4/12.
- La pagina della Simulazione ha lo stesso problema solo nei minuti in cui il giorno di oggi si sta riempiendo, dopo le 16:35 di New York.

**Rifatta con gli scambi completi:**
- la Simulazione prende **gli stessi 10 titoli del Reale** e fa **−6,94%**;
- il freno non scatta. Gli stessi trade chiusi prima delle 11:47 rendono di più nella Simulazione:

| Titolo | Reale | Simulazione | Differenza |
|---|---:|---:|---|
| IONQ long | −1,03% (entrata 31,75, uscita 9:31) | +1,08% (entrata 31,57) | entrata 0,6% più cara nel Reale, uscita al primo ritracciamento |
| CRM short | −1,54% (entrata 170,25) | +0,44% (entrata 170,09) | uscita alle 9:33 a 172,67 nel Reale |
| SNDK long | +0,16% | +1,18% | uscita «nessuna conferma» alle 9:45 nel Reale, ritracciamento alle 9:38 nella Simulazione |
| HUT short | +1,37% | −0,06% | qui meglio il Reale |
| NOW, MSTR, COIN | +0,47 / +1,30 / −4,90 | +0,69 / +1,16 / −5,01 | simili |

- **Trade chiusi prima delle 11:47:** circa −2,0 punti nel Reale contro circa −0,3 nella Simulazione. Con le posizioni ancora aperte la Simulazione è rimasta sopra −8%; AAOI è uscita allo stop alle 11:50 (−8,39%).
- **Il freno ha aiutato il Reale:** AAOI −7,25% invece di −8,39% allo stop, ASTS −0,52% invece di −1,13% a fine giornata; BSP invece costa un po' (−4,53% contro −3,77% a fine giornata). In tutto circa +0,5 punti per il Reale.
- **Soglie, orario e dati del freno sono gli stessi:** 8% del capitale del giorno, prezzi al minuto nella Simulazione, al minuto nel Reale.
- **La differenza del giorno (−8,15 contro −6,94) è esecuzione:** entrate più care di 0,2–0,6% sui titoli che corrono nei primi secondi, e uscite al prezzo eseguito invece che alla chiusura della candela.

## 4. Cosa è dimostrato e cosa no

**Dimostrato:**
- **Bitget, con i costi misurati:** la strategia perde con qualunque soglia di liquidità e anche togliendo i titoli più cari, nel periodo di scelta (t da −3,5 a −5,6) e nella verifica (t da −1,3 a −2,9).
- **Nessun filtro sui titoli migliora in modo credibile** su un periodo separato: le differenze tra soglie sono piccole e cambiano verso tra scelta e verifica.
- **Il +28,6% era un mese favorevole,** non la media: lo stesso mese oggi dà +0,25% per trade, contro +0,02–0,05% sull'anno.
- **Il 3/12 su Bitget:** con i dati giusti la Simulazione prende gli stessi titoli del Reale; la differenza che resta è esecuzione. Il confronto salvato era sbagliato per il difetto descritto, che vale anche per il 4/12.

**Non dimostrato:**
- **Che Bitunix guadagni o perda:** sui trade presi +0,02–0,05% per trade, t sotto 1.
  - Per distinguere un vantaggio di 0,05% per trade con una deviazione di circa 2% servirebbero circa 6.000 trade, cioè circa 2 anni e mezzo a 10 al giorno.
- **Effetto della liquidità sui costi veri per titolo:** misurato su 20–110 entrate per gruppo, solo dal 9/11.
- **Le regole sui costi d'entrata per titolo:** si basano su 2–10 entrate per titolo; un titolo può risultare caro per caso.
