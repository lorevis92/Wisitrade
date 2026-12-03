# Reale contro Simulazione

> **Aggiornamento 3/12:** la Simulazione e il confronto serale ora usano l'ordine vero dei segnali e lo slittamento misurato. Cosa è cambiato e la verifica giorno per giorno sono nella sezione «Simulazione più fedele (3/12)».

Analisi del 3/12/2026 sui giorni in cui il Reale ha operato:
- **Bitget:** 10 giorni, dal 18/11 al 2/12;
- **Bitunix:** 17 giorni, dal 9/11 al 2/12.

**Solo analisi:** nessuna regola né comportamento del Reale o della Simulazione è cambiato.

**Come si confronta:**
- Tutti i risultati sono in **% del capitale del giorno** (il capitale del Reale e della Simulazione è diverso). Per i singoli trade, in % del valore della posizione.
- Ogni posizione vale circa metà del capitale (margine 10% × leva 5). Quindi un trade che fa −8% pesa circa −4 punti sul giorno.

**Punti di partenza** (2/12 su Bitget):

| | Risultato del giorno |
|---|---:|
| Reale | **−2,49%** (−1,61 USDT) |
| Simulazione della pagina | **+6,28%**, riprodotta esattamente: impostazioni del giorno del Reale, slittamento misurato nel Reale |
| Confronto serale (`cmp:bitget:2026-12-02`) | **+7,09%** |

Il confronto serale dà un risultato diverso dalla pagina perché usa sempre lo slittamento fisso di 0,05% per lato, non quello misurato. Le tabelle per giorno in fondo vengono dal confronto serale.

## In breve

**Su Bitget il divario ha tre cause, in quest'ordine di peso:**

1. **Quali titoli entrano alle 9:30.**
   - Su Bitget alle 9:30 scattano 40–80 segnali per 10 posti.
   - La Simulazione lavora a candele da 1 minuto: tutti i segnali della candela delle 9:30 sono «contemporanei» e i posti vanno ai primi della **lista dei titoli**.
   - Il Reale legge i prezzi ogni secondo e i posti vanno ai **primi che superano la soglia**, quasi sempre titoli piccoli e molto mossi (CYPH, DJT, SECZ, HUT, BSP…).
   - In comune ci sono in media 5,8 titoli su 10. Rifacendo la Simulazione con l'ordine del Reale diventano 9,6 su 10. Il 2/12 il risultato scende da +6,28% a +1,96%, e il 30/11 da +3,57% a −0,49% (Reale −0,82%).
2. **Il lato dentro la prima candela.**
   - Quando la candela delle 9:30 tocca tutte e due le soglie, la Simulazione suppone che il prezzo sia andato prima verso l'estremo più vicino all'apertura.
   - Sugli scambi di Bitget di 61 giorni succede 25 volte e la supposizione è sbagliata 6 volte.
   - Il 2/12 SECZ: Reale short −8,22%, Simulazione long +0,46%, cioè circa 4,3 punti del giorno.
   - Il 1/12 CBRS: Simulazione short −7%, Reale long +2,95%. Insieme a HUT ha fatto scattare il freno della Simulazione alle 9:31.
3. **L'esecuzione:**
   - sugli stessi trade, entrata −2,1 e uscita −0,6 punti al giorno in media rispetto allo 0,05% del confronto serale;
   - con lo slittamento misurato nel Reale la differenza quasi si annulla.
   - Il 2/12 i 4 titoli in comune (NBIS, WDC, IREN, AAOI) hanno la stessa soglia al centesimo. Il Reale entra in media 0,29% sopra la soglia contro lo 0,05% della Simulazione, ed esce 35 secondi dopo la chiusura della candela.

**Dati che la Simulazione non potrebbe avere in quel momento:**
- **Sì, uno:** alle 9:30 sa già quali titoli supereranno la soglia **entro la fine del minuto**, e assegna i posti per lista anche a chi la supera a 9:30:50, togliendolo a chi l'ha superata a 9:30:05.
- **No:** non conosce l'esito dei trade, e la lista non dipende dai risultati.
- **Quanto la favorisce: in media niente.**
  - Su 61 giorni con gli scambi di Bitget, la lista vale quanto un ordine a caso (+0,17 punti al giorno, t 0,4).
  - L'ordine vero dei segnali avrebbe fatto anzi +0,69 punti al giorno meglio (t 1,1, non sicuro).
  - Sui 10 giorni del Reale la lista è stata solo più fortunata: i titoli presi solo dalla Simulazione hanno fatto +1,11% a trade, quelli presi solo dal Reale −0,20%.

**Bitunix:** il divario è piccolo (1,6 punti al giorno in media). Con 32 titoli i segnali in gara sono pochi e l'ordine conta poco. Le differenze vengono da singoli casi:
- 7 trade chiusi subito per stop non accettato;
- livelli «troppo vicini» calcolati su aperture leggermente diverse;
- il 30/11 senza impostazioni del giorno registrate.

**Ordini in parallelo (1/12 e 2/12):**
- **Tutto in regola:**
  - stop dentro l'ordine e verificato su tutte le 40 posizioni, senza nessun mancante;
  - nessun doppio ordine;
  - mai più di 10 posizioni;
  - letture ogni 1,1 s invece di 5,3 s su Bitget, dalla lettura all'invio 0,39 s invece di 3,3.
- **⚠ Ho però trovato un difetto della modifica del 1/12 e l'ho riprodotto con l'exchange finto:**
  - se lo stato del giorno viene ricaricato (ogni 10 s) mentre un ordine finisce, la lettura vecchia può non contare quella posizione;
  - per qualche secondo il conto dei posti è più basso del vero, e con saldo sufficiente si possono aprire più posizioni del massimo (prova: 5 con massimo 3).
  - **Il 2/12 su Bitget è successo:** 8 segnali dopo la decima posizione sono stati scartati per «saldo insufficiente» invece che per «limite posizioni». Li ha fermati il controllo del saldo, perché con 10 trade al 10% il capitale è tutto impegnato.
  - **Corretto il 3/12:** docs/entrata-parallela.md, «Correzione del 3/12».

## 1. Trade per trade: chi ha preso cosa e perché

### Motivi per cui un titolo è stato preso da uno solo dei due

Somma di tutti i giorni; le tabelle complete giorno per giorno sono in fondo.

**Bitget (10 giorni, 100 trade del Reale)**

| Caso | Trade | Risultato medio del trade |
|---|---:|---:|
| Solo Simulazione: nel Reale **posti già finiti** (presi da titoli che hanno superato la soglia prima) | 37 | +1,11% |
| Solo Reale: nella Simulazione **posti già finiti** (presi dai titoli prima nella lista) | 36 | −0,20% |
| Solo Reale: nessun segnale nella Simulazione (prezzo letto oltre la soglia, candela no, o aperture diverse) | 6 | +0,21% |
| Solo Simulazione: nel Reale saldo insufficiente (con 10 trade al 10% il capitale è finito) | 4 | +1,48% |
| Solo Simulazione: nel Reale ordine partito ma posizione non riconosciuta (da controllare a mano) | 1 | +3,09% |
| Stesso titolo, **lato opposto** | 5 | il Reale meglio di 3,3 punti di trade in tutto |

**Bitunix (17 giorni, 166 trade del Reale)**

| Caso | Trade | Risultato medio del trade |
|---|---:|---:|
| Solo Reale: nella Simulazione posti già finiti | 16 | −0,01% |
| Solo Simulazione: nel Reale posti già finiti | 12 | −0,48% |
| Solo Simulazione: nel Reale stop non accettato da Bitunix, posizione chiusa subito | 7 | −0,46% |
| Solo Reale: nella Simulazione livello troppo vicino | 5 | +0,82% |
| Solo Simulazione: nel Reale livello troppo vicino | 4 | −1,84% |
| Solo Simulazione: nel Reale c'era una posizione manuale sul titolo | 1 | −3,16% |
| Stesso titolo, lato opposto | 1 | il Reale meglio di 2,7 punti |

**Su Bitget quasi tutto il divario di scelta viene dai posti.** I posti vanno a titoli diversi perché i due sistemi mettono in fila i segnali delle 9:30 in modo diverso (sezione 3). Sui 10 giorni del Reale la lista è stata più fortunata: +1,11% contro −0,20% a trade. Sulla finestra lunga (sezione 3) non è un vantaggio stabile.

**«Livello troppo vicino» su Bitunix:** il livello si confronta con la soglia, che dipende dall'apertura. Il Reale usa il primo prezzo letto dalle 9:30:00, la Simulazione l'apertura della candela, e basta 0,1% di differenza per cambiare la decisione.

### I tre giorni richiesti

**2/12 Bitget** (Reale −2,49%; pagina +6,28%; confronto serale +7,09%)
- La Simulazione prende COHR, LITE, CRWV, AXTI, MRNA, DRAM: sono prima nella lista.
- Il Reale prende CRDO, HUT, BSP, SECZ, CBRS, ALAB: superano la soglia tra 9:30:04 e 9:30:15.
- Dei 6 del Reale, SECZ e HUT finiscono in stop: −8,22% e −6,54%, cioè circa −7,4 punti del giorno.
- I 6 della Simulazione fanno tutti tra +0,2% e +2,5%.
- In comune ci sono 4 titoli (sezione 2).
- **Nel Reale COHR, CRWV, AXTI e MRNA risultano scartati per «saldo insufficiente».** In realtà a 9:30:20 i 10 posti erano già pieni (sezione 5): sarebbero rimasti fuori comunque.

**1/12 Bitget** (Reale +4,16%; Simulazione −9,99%)
- La Simulazione apre short BE, CBRS e HUT alle 9:30 e subito dopo scatta il freno (8%) alle 9:31, che chiude tutto in perdita.
- Il Reale li apre long.
- **BE:** l'apertura dell'archivio (212,16) e quella letta dal Reale (211,81) differiscono dello 0,16%. Con quella del Reale il minimo di 209,25 non raggiunge la soglia short (209,16), con quella dell'archivio sì (209,51).
- **CBRS:** negli scambi di Bitget la soglia long è superata prima di quella short; la Simulazione suppone il contrario.
- **HUT:** negli scambi la soglia short (59,98) viene superata per un attimo prima di quella long. Il Reale, leggendo un prezzo al secondo, non l'ha visto ed è entrato long più tardi.
- È l'unico giorno in cui le aperture contano più dell'ordine.
- **Con le aperture e l'ordine del Reale:** la Simulazione dà +2,93% con lo 0,05% di slittamento.
- **Con lo slittamento misurato:** il freno scatta lo stesso (−9,69%), per CBRS short.

**30/11 Bitget** (Reale −0,82%; confronto serale +5,70%)
- Alle 9:30 la Simulazione prende MRNA, ASTS, AXTI, BMNR: prima nella lista.
- Il Reale prende CYPH, DJT, SECZ, AVGO: tra 9:30:03 e 9:30:16.
- CYPH (−5,71%) e DJT (−6,61%) da soli valgono circa −6 punti.
- Con l'ordine del Reale e lo slittamento misurato la Simulazione dà −0,49%: il divario si chiude quasi tutto.

**30/11 Bitunix** (Reale +3,48%; Simulazione −2,41%)
- Il 30/11 mancano le impostazioni del giorno: il confronto serale usa quelle del conto.
- La differenza viene da ASTS, META e SKHY: livello «troppo vicino» nel Reale, presi dalla Simulazione, che ne perde due.
- Viene anche da MSTR, CRCL e AMD: livello troppo vicino nella Simulazione, presi dal Reale.
- Con le aperture lette dal Reale la Simulazione sale a +0,91%: 9 aperture su 32 differivano di oltre 0,5% dall'archivio quel giorno.

## 2. Titoli presi da tutti e due: esecuzione o regole

**2/12 Bitget, i quattro titoli in comune.** Stessa soglia al centesimo in tutti e due; lato long per tutti.

| Titolo | Entrata Reale (ora · prezzo · sopra la soglia) | Entrata Simulazione | Uscita Reale | Uscita Simulazione | Reale | Simulazione | Differenza |
|---|---|---|---|---|---:|---:|---:|
| AAOI | 9:30:18 · 42,076 · +0,35% | 9:30 · 41,949 (+0,05%) | 9:34:17 ritracciamento · 42,960 | 9:35 ritracciamento · 42,702 | +1,98% | +1,68% | +0,30 |
| NBIS | 9:30:08 · 100,98 · +0,28% | 9:30 · 100,754 | 9:45:38 nessuna conferma · 100,88 | 9:45 nessuna conferma · 101,069 | −0,22% | +0,19% | −0,41 |
| IREN | 9:30:08 · 15,43 · +0,26% | 9:30 · 15,398 | 9:45:35 nessuna conferma · 15,78 | 9:45 nessuna conferma · 15,848 | +2,15% | +2,80% | −0,66 |
| WDC | 9:30:14 · 334,15 · +0,28% | 9:30 · 333,38 | 9:45:36 nessuna conferma · 334,78 | 9:45 nessuna conferma · 335,322 | +0,07% | +0,46% | −0,39 |

- **Regole:** identiche. Stessi segnali, stesse soglie, stessi motivi d'uscita negli stessi minuti.
- **Entrata:** il Reale paga in media 0,24% in più (0,29% sopra la soglia contro 0,05%).
- **Uscita «nessuna conferma»:**
  - la Simulazione esce al prezzo di chiusura della candela delle 9:44;
  - il Reale manda l'ordine dopo il controllo delle 9:45 e lo esegue verso le 9:45:35;
  - su NBIS, IREN e WDC nel frattempo il prezzo è sceso di 0,16–0,43%;
  - su AAOI (ritracciamento, stop vero sull'exchange) il Reale esce meglio.
- **Commissioni:** uguali (0,06% per lato in tutti e due).
- **In tutto i quattro trade valgono −1,16 punti di trade,** circa −0,6 punti del giorno: poca cosa rispetto ai −8,9 punti del divario.

**Sui 10 giorni di Bitget,** con la Simulazione rifatta con l'ordine e le aperture del Reale e lo 0,05% del confronto serale, sui 94 trade uguali per titolo e lato:

| Parte | Punti di capitale in 10 giorni |
|---|---:|
| Entrata (Reale più caro) | −21,4 |
| Uscita (Reale più tardi o più caro) | −5,8 |
| Totale sui trade uguali | −27,3 |
| 4 trade con lato opposto | +2,5 a favore del Reale |

- L'entrata pesa quanto spiegato in docs/slittamento-entrata.md: 0,5–0,6% dalla soglia su Bitget.
- Con lo slittamento misurato (come la pagina) questa parte si chiude quasi tutta.

**Bitunix,** 154 trade uguali: entrata −4,4 e uscita +4,2 punti in 17 giorni. L'esecuzione non spiega niente.

## 3. Come vengono messi in fila i segnali dello stesso minuto

### Simulazione

Codice: `simulationSteps` in shared/engine.js.

1. Per ogni titolo trova la prima candela da 1 minuto che tocca una soglia (`findEntry`).
2. Il prezzo d'entrata è la soglia, o l'apertura della candela se è già oltre.
3. Il lato si sceglie dentro la candela con `pathOf`: si suppone che il prezzo vada prima all'estremo più vicino all'apertura, poi all'altro, poi alla chiusura.
4. I segnali si mettono in fila **per minuto**, poi con la regola di scelta (`signalRank`, impostazione «pick»). Per Bitunix e Bitget è «list»: **l'ordine della lista dei titoli**.
5. I posti si danno in quest'ordine finché ce ne sono.

### Reale

Codice: controllo veloce, server/fast.js.

1. Legge tutti i prezzi una volta al secondo.
2. Il segnale scatta alla prima lettura oltre la soglia.
3. **I posti vanno a chi arriva prima.**
4. Solo i segnali visti nella stessa lettura (stesso secondo) si mettono in fila con la regola di scelta, qui l'ordine della lista (`fastRank`).

### Dati che la Simulazione non potrebbe avere in quel momento

| Cosa | La Simulazione lo usa? | Effetto |
|---|---|---|
| Esito del trade o della candela per scegliere tra i segnali | **No.** La regola «list» non guarda il risultato; le altre regole usano solo candele chiuse prima del segnale | — |
| Sapere chi supererà la soglia **più tardi nello stesso minuto** | **Sì.** Un titolo che la supera a 9:30:50 può prendere il posto di uno che l'ha superata a 9:30:05 | Cambia quali titoli entrano: è la causa 1 |
| Lato dentro la candela | Supposto (`pathOf`), non conosciuto | Sbagliato 6 volte su 25 candele ambigue in 61 giorni |
| Freno di mercato | Calcolato sulla chiusura del minuto e applicato anche ai segnali dentro quel minuto | Al massimo un minuto d'anticipo; raro |
| Uscite sulla candela d'entrata | Il percorso della candela comprende anche i prezzi **prima** dell'entrata | Sfavorisce la Simulazione: stop «falsi» possibili |
| Prezzo d'entrata | Soglia + slittamento scelto | Esecuzione: sezione 2 |

### Quanto conta l'ordine dei segnali (Bitget, scambi pubblici di 61 giorni)

Bitget conserva gli scambi pubblici per 90 giorni.

**Metodo:**
- Per ogni giorno dall'8/9 al 2/12, la Simulazione con le impostazioni del Reale Bitget (2/12) è rifatta in tre modi:
  - **lista:** come oggi;
  - **ordine vero:** i segnali dello stesso minuto messi in fila con il momento del primo scambio oltre la soglia;
  - **a caso:** 20 ordini a caso della lista.
- Ogni giorno è calcolato a sé, con capitale fisso.
- L'ordine conta solo quando i segnali sono più dei posti.

Giorni: 61 (dal 08/09/2026 al 02/12/2026), 61 con più segnali che posti (gli altri sono uguali in tutti i modi). Segnali al giorno: mediana 48.

| Ordine dei segnali | Somma dei giorni (% del capitale) | Media al giorno | Giorno peggiore | Stop loss per giorno | Volatilità media dei titoli presi (unità in % del prezzo) |
|---|---:|---:|---:|---:|---:|
| Lista (Simulazione di oggi) | +96,8 | +1,59 | −10,25 | 1,0 | 4,08 |
| Ordine vero (primo scambio oltre la soglia) | +138,8 | +2,27 | −9,19 | 1,0 | 3,97 |
| A caso (media di 20 ordini) | +86,5 | +1,42 | — | — | — |

Sui 61 giorni in cui l'ordine conta:

- lista meno ordine vero: −0,69 punti al giorno (t −1,1), −41,9 in tutto;
- lista meno ordini a caso: +0,17 al giorno (t 0,4); la lista fa meglio della media degli ordini a caso in 36 giorni su 61, e in media batte il 53% degli ordini a caso;
- ordine vero meno ordini a caso: +0,86 al giorno (t 2,4);
- titoli in comune tra lista e ordine vero: 7,3 su 10,0.

**Cosa dicono:**
- **L'ordine della lista non favorisce la Simulazione.**
  - Su 61 giorni vale quanto un ordine a caso: +0,17 punti al giorno, t 0,4.
  - L'ordine vero sarebbe stato perfino migliore della lista: +0,69 punti al giorno, ma con t 1,1 non è una differenza sicura.
- **Le due scelte prendono titoli diversi, ma non più rischiosi:** 7,3 titoli su 10 in comune, con volatilità e numero di stop simili.
- **Il divario dei 10 giorni del Reale viene dal caso:**
  - in quei giorni i titoli presi solo con la lista sono andati meglio (+1,11% contro −0,20% a trade);
  - sull'insieme dei 61 giorni non è così.
- **Limite:** qui lo slittamento è lo 0,05% per tutti, mentre i primi a superare la soglia sono spesso i più sottili. Lo slittamento vero li penalizza di più; con 80 entrate di Bitget non si può ancora misurare per titolo.


## 4. La Simulazione rifatta con l'ordine vero dei segnali

**Varianti per ogni giorno del Reale:**
- **Lista:** come il confronto serale e la pagina.
- **Ordine del Reale:** i titoli in fila con il momento della prima lettura oltre la soglia del Reale (`fast:first`).
- **Ordine dagli scambi:** solo Bitget. In fila con il primo scambio oltre la soglia della Simulazione; vale per tutti i segnali del giorno.
- **Aperture del Reale:** la candela delle 9:30 apre al primo prezzo letto dal Reale.
- **Ordine + aperture del Reale.**

Valori in % del capitale del giorno, slittamento del confronto serale (0,05%). Tra parentesi i titoli in comune con il Reale (su 10).

**Bitget**

| Giorno | Reale | Lista | Ordine del Reale | Ordine dagli scambi | Aperture del Reale | Ordine + aperture | Pagina (slittamento misurato) | Ordine + aperture + slittamento misurato |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 18/11 | **+5,41** | +12,39 (7) | +16,87 (8) | +16,89 (8) | +8,72 (7) | +13,87 (9) | +7,10 (7) | +5,30 (9) |
| 19/11 | **−1,86** | −8,86 (7) | +3,01 (10) | +3,32 (8) | −9,13 (6) | +2,61 (10) | −8,72 (7) | −8,47 (10) |
| 20/11 | **+1,66** | +11,90 (8) | +5,62 (10) | +4,38 (8) | +11,97 (8) | +5,68 (10) | +6,18 (8) | +0,29 (10) |
| 23/11 | **+5,36** | +7,24 (2) | +3,37 (9) | +6,80 (5) | +5,97 (2) | +10,29 (10) | +6,39 (2) | +8,17 (10) |
| 24/11 | **+3,31** | +1,87 (6) | +3,17 (10) | +12,66 (6) | −0,44 (8) | +3,17 (10) | +1,52 (6) | +0,75 (10) |
| 25/11 | **+1,99** | +8,00 (4) | +5,85 (9) | +1,53 (6) | +8,35 (4) | +5,88 (9) | +7,05 (4) | +5,08 (9) |
| 27/11 | **+6,52** | +8,92 (5) | +9,63 (10) | +10,09 (8) | +8,87 (5) | +9,49 (10) | +7,43 (5) | +7,53 (10) |
| 30/11 | **−0,82** | +5,70 (6) | +1,27 (10) | +0,99 (8) | +4,35 (6) | +1,60 (10) | +3,57 (6) | −0,49 (10) |
| 01/12 | **+4,16** | −9,99 (9) | −9,51 (10) | −9,10 (9) | −8,81 (9) | +2,93 (10) | −12,09 (9) | −9,69 (10) |
| 02/12 | **−2,49** | +7,09 (4) | +2,77 (10) | +3,11 (8) | +7,18 (4) | +2,82 (10) | +6,28 (4) | +1,96 (10) |


**Su tutti i giorni**

| Variante | Bitget: somma 10 giorni | Bitget: divario medio dal Reale al giorno | Bitget: titoli in comune | Bitunix: somma 17 giorni | Bitunix: divario medio al giorno |
|---|---:|---:|---:|---:|---:|
| Reale | +23,2 | — | — | +9,1 | — |
| Simulazione (lista, 0,05%) | +44,3 | 6,6 | 5,8 | −4,5 | 1,6 |
| Ordine del Reale | +42,1 | 5,0 | 9,6 | −3,3 | 1,7 |
| Ordine dagli scambi | +50,7 | 5,5 | 7,4 | — | — |
| Aperture del Reale | +37,0 | 6,2 | 5,9 | −1,4 | 1,4 |
| Ordine + aperture del Reale | +58,3 | **3,8** | **9,8** | +1,1 | 1,6 |
| Simulazione con lo slittamento misurato (= pagina) | +24,7 | 5,1 | 5,8 | −2,6 | 1,7 |
| Ordine + aperture + slittamento misurato | +10,4 | **3,6** | 9,8 | +3,3 | 1,8 |

**Cosa dicono:**
- **Bitget:**
  - con l'ordine del Reale la Simulazione sceglie quasi gli stessi titoli (9,6–9,8 su 10) e il divario giorno per giorno scende da 6,6 a 3,6–3,8 punti;
  - il resto viene dal lato dentro la prima candela (SECZ 2/12, CBRS 1/12) e dall'esecuzione;
  - in somma la Simulazione con la lista è più vicina al Reale (+24,7 contro +23,2), ma per compensazione: sceglie titoli diversi e più fortunati, e paga meno d'entrata.
- **«Ordine dagli scambi» chiude meno di «ordine del Reale»** perché ricostruisce l'ordine vero del mercato, non quello in cui il Reale l'ha visto. Il Reale legge un prezzo al secondo: manca i movimenti brevi (HUT 1/12) e vede tutti insieme i titoli superati nello stesso secondo.
- **Bitunix:** l'ordine non cambia quasi niente (i segnali in gara sono pochi). Le aperture del Reale migliorano il 30/11 (+3,1 punti).

**2/12 Bitget, passo per passo** (Simulazione della pagina +6,28%, Reale −2,49%, divario 8,8 punti):

| Passo | Risultato | Divario chiuso |
|---|---:|---:|
| Simulazione della pagina | +6,28% | — |
| + ordine e aperture del Reale (stessi 10 titoli) | +1,96% | 4,3 punti |
| + lato vero di SECZ (short, −8,22% invece di long +0,46%) | circa −2,3% | circa 4,3 punti |
| Resto (esecuzione oltre lo slittamento misurato, uscite) | −2,49% | circa 0,2 punti |

## 5. Le prime aperture con gli ordini in parallelo (1/12 e 2/12)

Gli ordini in parallelo sono in funzione dal 1/12 (commit `3a4e35a`, docs/entrata-parallela.md).

| Controllo | 1/12 | 2/12 |
|---|---|---|
| Posizioni Bitget / Bitunix | 10 / 10 | 10 / 10 |
| Titoli diversi per conto (nessun doppio ordine) | 10 su 10, 10 su 10 | 10 su 10, 10 su 10 |
| Stop dentro l'ordine | 20 su 20 | 20 su 20 |
| Verifiche dello stop ogni minuto | tutte «ok», nessuno mancante | tutte «ok», nessuno mancante |
| Posizioni aperte e chiuse subito (`closecost`) | nessuna | nessuna |
| Mai più di 10 posizioni per conto | sì | sì, ma vedi sotto |

**Tempi** (entrate veloci, con `node scripts/misura-entrate.mjs --dal 2026-12-01`; media · mediana):

| Exchange | Periodo | Entrate | Costo dalla soglia | Tra due letture (s) | Dalla lettura all'invio (s) | Dall'invio al riempimento (s) | Ordini già in volo |
|---|---|---:|---:|---:|---:|---:|---:|
| Bitget | prima (8 giorni) | 80 | 0,581% · 0,556% | 6,00 · 5,33 | 5,08 · 3,30 | 1,05 · 1,00 | — |
| Bitget | 1–2/12 | 20 ⚠ | 0,510% · 0,395% | 1,13 · 1,16 | 0,39 · 0,39 | 1,50 · 1,29 | 1,4 · 1,0 |
| Bitunix | prima (15 giorni) | 144 | 0,145% · 0,092% | 3,42 · 1,09 | 1,06 · 0,56 | 0,53 · 0,51 | — |
| Bitunix | 1–2/12 | 20 ⚠ | −0,092% · 0,043% | 1,20 · 0,99 | 0,53 · 0,55 | 0,57 · 0,60 | 0,1 · 0,0 |

⚠ = 2 giorni soli: troppo pochi per dire quanto è sceso il costo.

**Cosa dicono i tempi:**
- La lettura non si ferma più: su Bitget l'intervallo tra due letture va da 5,3 a 1,2 secondi, e dalla lettura all'invio da 3,3 a 0,4.
- L'invio al riempimento si allunga un poco (da 1,0 a 1,3 s): gli ordini in parallelo si mettono in coda nel limite di 8 richieste al secondo delle chiamate firmate.
- **Intervalli tra letture per tutta la finestra** (`fast:runs`): mediana 1,00 s. Il 2/12 il massimo arriva a 4,8 s, con 10 letture oltre 2 s nella prima chiamata; il 1/12 il massimo è 2,4 s.

### Entrate saltate per posti o margine

- **1/12:** nessun titolo scartato per saldo. Gli scarti per «limite posizioni» arrivano tutti dopo la decima posizione: Bitget dopo 9:30:34, Bitunix più tardi.
- **2/12 Bitunix:** nessuno.
- **2/12 Bitget:**
  - le 10 posizioni sono aperte tra 9:30:04 e 9:30:20,4;
  - a 9:30:20,9 e 9:30:22,8, otto titoli sono scartati per **«saldo disponibile su Bitget insufficiente»**: AXTI, CRWV, COHR, SHAZ, CRML, INTC, MRNA, DJT;
  - i posti erano già finiti, quindi **nessuna entrata è stata persa**; sarebbero stati scartati comunque, ma per «limite posizioni».
  - Il motivo sbagliato è il sintomo del difetto qui sotto.

### ⚠ Difetto trovato: lo stato ricaricato può contare meno posizioni

**Cosa succede.** Il controllo veloce ricarica lo stato del giorno ogni 10 secondi (`loadState`: posizioni, scarti, preparazione). Con gli ordini in parallelo, una lettura può partire mentre un ordine è in volo e arrivare dopo che quell'ordine ha salvato la posizione.
- Lo stato nuovo non contiene quella posizione.
- Per qualche secondo, fino alla lettura successiva, il controllo dei posti in `openSignal` conta meno posizioni di quelle vere.
- Il controllo in `server/fast.js` le conta giuste: c'è l'elenco dei titoli aperti nella chiamata. Ma quando i posti risultano pieni lascia passare il segnale a `openSignal` apposta, perché registri lo scarto, e lì il conto è sbagliato.

**Prova:**
- Con l'exchange finto, lettura dello stato lenta, massimo 3 posizioni e 6 segnali si aprono **5 posizioni**.
- Senza la lettura lenta le prove di tests/parallel.test.mjs passano tutte. Non coprivano questo caso.

**Il 2/12 è successo davvero:**
- gli 8 scarti per «saldo» invece che per «limite posizioni» si spiegano solo così: il controllo dei posti in `openSignal` viene prima di quello del saldo, quindi contava meno di 10 posizioni;
- probabilmente la lettura dello stato partita poco prima delle 9:30:13,6 non conteneva NBIS, IREN e CBRS, aperti tra 9:30:13,2 e 9:30:13,6;
- ha fermato l'undicesima solo il controllo del saldo libero.

**Perché oggi non si apre un'undicesima posizione:**
- **Bitget:** capitale dedicato 62,86 su un saldo di 64,21; dopo 10 trade al 10% il saldo libero (circa 1,3 USDT) non basta per un altro margine.
- **Bitunix:** capitale 53,09. Il saldo totale non l'ho letto, perché le chiavi non sono in locale; vale lo stesso se è vicino al capitale.
- **La protezione non è garantita:** con un capitale dedicato più basso del saldo, o con un margine per trade più basso, si potrebbero superare le 10 posizioni.

**Corretto il 3/12** (docs/entrata-parallela.md, «Correzione del 3/12»). Questa era la proposta:
1. In `server/fast.js`, quando si ricarica lo stato, tenere le posizioni già conosciute che la lettura nuova non contiene (unione per `id`), così una lettura vecchia non toglie mai una posizione.
2. Quando le posizioni del giorno più quelle aperte nella chiamata raggiungono il massimo, scartare il segnale per «limite posizioni al giorno» direttamente nel controllo veloce, senza passare da `openSignal`.
3. Aggiungere a tests/parallel.test.mjs la prova con la lettura dello stato lenta, che oggi fallisce (5 posizioni con massimo 3).

**Come tornare indietro senza correggere:** gli ordini in parallelo si tolgono con `git revert 3a4e35a` (docs/entrata-parallela.md).

## Simulazione più fedele (3/12): ordine vero dei segnali e slittamento misurato nel confronto serale

Le regole di trading non cambiano e il Reale non è toccato: cambia solo come la Simulazione ricostruisce l'apertura.

### Cosa è cambiato

**1. Ordine dei segnali dello stesso minuto** (`simulationSteps` in shared/engine.js, opzione `orderData`)
- Quando nello stesso minuto scattano più segnali, la Simulazione li mette in fila per **l'istante in cui il prezzo supera davvero la soglia**, come il Reale che dà i posti a chi arriva prima.
- I segnali senza dati al secondo vanno dopo quelli con i dati; tra loro resta la regola di prima (lista).
- **Bitget:** l'istante viene dagli scambi pubblici.
- **Bitunix:** non ha uno storico pubblico degli scambi, quindi si usa il registro del controllo veloce del Reale (`fast:first`, prima lettura oltre la soglia).

**2. Lato nella prima candela.** Nelle candele delle 9:30–9:34 con i dati al secondo, il percorso dentro la candela è quello vero: si sa se è venuto prima il massimo o il minimo.
- Quando la candela tocca tutte e due le soglie, il lato non si indovina più.
- Anche le uscite dentro quelle candele seguono l'ordine vero.
- Con il registro di Bitunix si sa solo quale soglia il Reale ha visto superare per prima, e quel minuto segue quella.
- Il Reale non è toccato: le sue candele non hanno mai il percorso (`pathOf` in shared/opening.js usa `b.path` solo se c'è).

**3. Giorni senza dati: come prima,** e la pagina lo dice giorno per giorno.
- Nella tabella «Giorno per giorno» della Simulazione c'è la colonna **Ordine**:
  - «vero · scambi»;
  - «vero · registro del Reale»;
  - «vero in parte (k/n)»;
  - «lista»: dati al secondo mancanti, mostrato in giallo.
- Sopra la tabella, il conteggio dei giorni di ogni tipo.
- Per Bitget si contano i segnali delle 9:30–9:34: lì si riempiono i posti, e lì ci sono i dati.

**4. Archivio dei dati al secondo** (server/secs.js, shared/secs.js)
- **Bitget:**
  - ogni giorno, dagli scambi pubblici (`fills-history`, conservati da Bitget circa 90 giorni), le 9:30–9:35 di New York dei titoli scelti nel Reale Bitget, salvate in forma compatta in wt_meta `secs:bitget:<giorno>`;
  - **Forma compatta, circa 70 KB al giorno:** primo scambio, nuovi massimi e nuovi minimi con il secondo, secondo del massimo e del minimo di ogni minuto.
  - Il controllo ogni minuto lo fa fuori orario, dopo l'archivio e il confronto serale. Recupera anche i giorni passati ancora disponibili (fino a 85 giorni), un pezzo alla volta.
  - Un titolo che Bitget non ha (HIMS) si segna come vuoto.
  - Ho già recuperato i 10 giorni del Reale; gli altri li completa il controllo ogni minuto nelle prossime notti.
- **Bitunix:** il registro `fast:first:<giorno>` è già permanente in wt_meta (nessuna pulizia lo tocca) e si legge da lì. Esiste dal 12/11; dal 9 all'11/11 mancano i dati.

**5. Confronto serale** (server/compare.js, versione 2)
- Usa lo **slittamento misurato nel Reale dell'exchange**, per tipo d'entrata e d'uscita, come la pagina, invece dello 0,05% fisso. Usa anche l'**ordine vero dei segnali**.
- Con la versione nuova il controllo ogni minuto rifà da solo gli ultimi 15 giorni, uno per giro, fuori orario.
- **Il 2/12 su Bitget darà −2,74%:** la pagina con la lista dava +6,28%, il Reale −2,49%.

**Prove:**
- `node tests/order.test.mjs`:
  - registro compatto;
  - segnali dello stesso minuto in fila per istante vero, con gli scambi e con il registro;
  - giorno con dati solo in parte;
  - lato dagli scambi nella prima candela;
  - giorni senza dati identici a prima.
- Le prove di prima passano tutte.

### Verifica sui giorni del Reale

**Colonne:**
- **Vecchia:** il confronto serale di prima (lista, 0,05%).
- **Pagina di prima:** lista con lo slittamento misurato.
- **Nuova:** ordine vero più slittamento misurato, cioè il confronto serale e la pagina da oggi.
- **Divario:** |Reale − Simulazione| in punti del capitale del giorno.

**Bitget**

| Giorno | Reale | Vecchia (confronto serale) | Pagina di prima (lista + slittamento misurato) | Nuova (ordine vero + slittamento misurato) | In comune: vecchia → nuova | Divario: vecchia → nuova | Ordine |
|---|---:|---:|---:|---:|---:|---:|---|
| 18/11 | **+5,41** | +12,39 | +7,10 | +13,02 | 7 → 8 su 10 | 6,97 → 7,60 | scambi, 26/26 |
| 19/11 | **−1,86** | −8,86 | −8,72 | +1,17 | 7 → 8 su 10 | 7,00 → 3,04 | scambi, 40/40 |
| 20/11 | **+1,66** | +11,90 | +6,18 | −0,44 | 8 → 9 su 10 | 10,24 → 2,10 | scambi, 63/63 |
| 23/11 | **+5,36** | +7,24 | +6,39 | +7,82 | 2 → 5 su 10 | 1,88 → 2,46 | scambi, 65/65 |
| 24/11 | **+3,31** | +1,87 | +1,52 | +12,15 | 6 → 6 su 10 | 1,44 → 8,84 | scambi, 58/58 |
| 25/11 | **+1,99** | +8,00 | +7,05 | +0,84 | 4 → 6 su 10 | 6,02 → 1,15 | scambi, 53/53 |
| 27/11 | **+6,52** | +8,92 | +7,43 | +7,89 | 5 → 8 su 10 | 2,40 → 1,37 | scambi, 56/56 |
| 30/11 | **−0,82** | +5,70 | +3,57 | −1,14 | 6 → 8 su 10 | 6,52 → 0,32 | scambi, 43/43 |
| 01/12 | **+4,16** | −9,99 | −12,09 | −10,96 | 9 → 9 su 10 | 14,15 → 15,12 | scambi, 33/33 |
| 02/12 | **−2,49** | +7,09 | +6,28 | −2,74 | 4 → 9 su 10 | 9,58 → 0,25 | scambi, 32/32 |

- tutti (10 giorni): divario medio 6,62 (vecchia) → 5,13 (pagina) → **4,22** (nuova), chiuso il 36% rispetto alla vecchia; titoli in comune 5,8 → 7,6; Reale meno nuova: media −0,44, deviazione 6,55, t −0,2; somma Reale +23,2, nuova +27,6
- prima del 1/12 (Reale lento in lettura) (8 giorni): divario medio 5,31 (vecchia) → 3,28 (pagina) → **3,36** (nuova), chiuso il 37% rispetto alla vecchia; titoli in comune 5,6 → 7,3; Reale meno nuova: media −2,47, deviazione 3,97, t −1,8; somma Reale +21,6, nuova +41,3
- dal 1/12 (ordini in parallelo) (2 giorni): divario medio 11,86 (vecchia) → 12,51 (pagina) → **7,68** (nuova), chiuso il 35% rispetto alla vecchia; titoli in comune 6,5 → 9,0; Reale meno nuova: media +7,68, deviazione 10,52, t 1,0; somma Reale +1,7, nuova −13,7
- trade uguali (titolo e lato): 71; Reale meno nuova per trade: media +0,17, deviazione 1,96 → da sola l'esecuzione spiega una deviazione giornaliera di circa 3,1 punti (10 trade, ognuno metà del capitale)

**Bitunix**

| Giorno | Reale | Vecchia (confronto serale) | Pagina di prima (lista + slittamento misurato) | Nuova (ordine vero + slittamento misurato) | In comune: vecchia → nuova | Divario: vecchia → nuova | Ordine |
|---|---:|---:|---:|---:|---:|---:|---|
| 09/11 | **−6,39** | −8,79 | −6,76 | −6,76 | 1 → 1 su 6 | 2,39 → 0,37 | lista (nessun dato) |
| 10/11 | **−10,36** | −9,15 | +4,96 | +4,96 | 3 → 3 su 10 | 1,21 → 15,31 | lista (nessun dato) |
| 11/11 | **+1,53** | −1,90 | +4,19 | +4,19 | 5 → 5 su 10 | 3,43 → 2,66 | lista (nessun dato) |
| 12/11 | **−7,10** | −9,10 | −9,66 | −9,66 | 10 → 10 su 10 | 2,00 → 2,56 | registro del Reale, 16/16 |
| 13/11 | **−0,97** | −1,75 | −1,45 | −1,45 | 10 → 10 su 10 | 0,79 → 0,49 | registro del Reale, 13/13 |
| 16/11 | **+4,10** | +4,10 | +4,42 | +4,22 | 8 → 9 su 10 | 0,00 → 0,12 | registro del Reale, 18/18 |
| 17/11 | **+0,65** | +3,37 | +3,63 | +3,63 | 9 → 9 su 10 | 2,71 → 2,97 | registro del Reale, 12/12 |
| 18/11 | **+9,22** | +9,82 | +10,16 | +10,16 | 10 → 10 su 10 | 0,60 → 0,95 | registro del Reale, 13/13 |
| 19/11 | **−2,07** | −2,99 | −2,59 | −2,72 | 10 → 10 su 10 | 0,92 → 0,65 | registro del Reale, 20/20 |
| 20/11 | **−0,87** | −2,88 | −2,56 | −2,56 | 10 → 10 su 10 | 2,00 → 1,68 | registro del Reale, 23/24 |
| 23/11 | **+6,65** | +7,07 | +7,45 | +7,23 | 8 → 9 su 10 | 0,43 → 0,59 | registro del Reale, 24/24 |
| 24/11 | **+6,21** | +6,64 | +6,55 | +6,55 | 9 → 9 su 10 | 0,42 → 0,33 | registro del Reale, 18/18 |
| 25/11 | **+8,58** | +9,39 | +9,62 | +9,62 | 9 → 9 su 10 | 0,82 → 1,04 | registro del Reale, 21/21 |
| 27/11 | **+8,15** | +8,12 | +8,32 | +9,08 | 7 → 9 su 10 | 0,03 → 0,93 | registro del Reale, 16/16 |
| 30/11 | **+3,48** | −2,41 | −2,15 | −2,15 | 6 → 6 su 10 | 5,89 → 5,63 | registro del Reale, 13/15 |
| 01/12 | **−5,38** | −8,32 | −9,09 | −9,09 | 9 → 9 su 10 | 2,93 → 3,70 | registro del Reale, 15/15 |
| 02/12 | **−6,37** | −5,75 | −4,82 | −4,82 | 10 → 10 su 10 | 0,62 → 1,55 | registro del Reale, 13/13 |

- tutti (17 giorni): divario medio 1,60 (vecchia) → 2,42 (pagina) → **2,44** (nuova), il 53% più largo della vecchia; titoli in comune 7,9 → 8,1; Reale meno nuova: media −0,67, deviazione 4,36, t −0,6; somma Reale +9,1, nuova +20,4
- con il registro (14 giorni): divario medio 1,44 (vecchia) → 1,62 (pagina) → **1,66** (nuova), il 15% più largo della vecchia; titoli in comune 8,9 → 9,2; Reale meno nuova: media +0,44, deviazione 2,27, t 0,7; somma Reale +24,3, nuova +18,0
- trade uguali (titolo e lato): 137; Reale meno nuova per trade: media −0,04, deviazione 1,06 → da sola l'esecuzione spiega una deviazione giornaliera di circa 1,7 punti (10 trade, ognuno metà del capitale)


**Bitunix dal 9 all'11/11:** mancano le impostazioni del giorno e il registro. La Simulazione è rifatta con impostazioni ricostruite diverse da quelle usate allora (per esempio il 10/11 +4,96 invece di −9,15), quindi quei tre giorni non vanno contati. Sui 14 giorni con il registro il conto è quello della riga «con il registro».

### Cosa dicono

**Bitget: il divario medio scende da 6,6 a 4,2 punti al giorno, e i titoli in comune salgono da 5,8 a 7,6 su 10.**
- **Dove l'ordine del Reale e quello vero coincidono la nuova Simulazione è quasi esatta:**
  - 2/12: −2,74 contro −2,49, 9 titoli su 10 in comune;
  - 30/11: −1,14 contro −0,82;
  - anche 20/11, 25/11 e 27/11 sono vicini.
- **Prima del 1/12 il Reale leggeva i prezzi ogni 5 secondi circa all'apertura** (ordini in fila, docs/slittamento-entrata.md). Il suo ordine non era quello vero del mercato, e la nuova Simulazione riproduce un Reale veloce.
  - Per questo il 18/11 e il 24/11 la nuova si allontana: il 24/11 ha 6 titoli in comune come prima, ma diversi, e +12,15 contro +3,31.
  - Dal 1/12 il Reale legge ogni secondo, e l'ordine vero è quello che conta.
- **Il 1/12 resta lontano** (−10,96 contro +4,16), per due motivi che l'ordine non tocca:
  - **BE:** il Reale ha preso come apertura il primo prezzo letto (211,81), la Simulazione l'apertura della candela (212,16). Lo 0,16% di differenza sposta la soglia short sotto il minimo del Reale.
  - **HUT:** negli scambi il prezzo supera per un attimo la soglia short prima della long. Il Reale, che legge una volta al secondo, non l'ha visto; la Simulazione con gli scambi sì.
  - Insieme portano la Simulazione allo stop e al freno delle 9:31.
  - **Per chiuderlo** servirebbe usare nella Simulazione l'apertura letta dal Reale (`fast:opens`), dove c'è. Non l'ho fatto, perché non era richiesto.

**Bitunix:** il divario era già piccolo e resta tale.
- Sui 14 giorni con il registro è 1,4 punti con la vecchia e 1,7 con la nuova.
- L'ordine cambia poco (in comune da 8,9 a 9,2 su 10).
- Il piccolo peggioramento viene dallo slittamento misurato, che sui giorni di Bitunix fa la Simulazione un po' più prudente del Reale (somma 18,0 contro 24,3).

### Fortuna o qualcosa da spiegare?

**Bitget:**
- **Nessun errore sistematico rimasto:** Reale meno nuova Simulazione fa in media −0,44 punti al giorno, t −0,2. La vecchia era a −2,1 al giorno a favore della Simulazione.
- **Dispersione:** 6,6 punti al giorno, contro i circa 3,1 che si aspetterebbero dalla sola esecuzione (71 trade uguali, scarto per trade 2,0%, 10 trade da metà capitale).
- **Senza il 1/12** la dispersione scende a circa 4 punti, vicina al rumore dell'esecuzione. Il resto si spiega con il Reale lento prima del 1/12.
- **Resta da spiegare un caso, e ha una causa precisa:** l'apertura e la lettura al secondo del 1/12.

**Bitunix:**
- Dispersione 2,3 punti al giorno (14 giorni con il registro), contro circa 1,7 dalla sola esecuzione.
- Media +0,44, t 0,7: **nei limiti della fortuna.**

**Prima del 1/12 su Bitget** la nuova fa in media 2,5 punti al giorno meglio del Reale (t −1,8, al limite). È coerente con il Reale lento in lettura di quei giorni, che costava più dello slittamento misurato medio.

**Campione:** con gli ordini in parallelo ci sono solo 2 giorni di Reale. I prossimi giorni diranno se la Simulazione nuova resta vicina al Reale. Il confronto serale lo calcola da solo ogni sera.

## Come rifare l'analisi

- **Confronto serale:** wt_meta `cmp:<giorno>` (Bitunix) e `cmp:bitget:<giorno>`, con le righe trade per trade e i motivi. Usa lo slittamento fisso dello 0,05% per lato, non quello misurato.
- **Simulazione rifatta:** con le impostazioni del giorno del Reale (`dayset:`), il capitale del primo trade e le varianti:
  - ordine dei titoli in fila con `fast:first:<giorno>`, oppure con il primo scambio oltre la soglia;
  - candela delle 9:30 con l'apertura di `fast:opens`.
  - Il motore non è stato toccato: si cambia solo l'ordine della lista dei titoli (la regola «list») e l'apertura della candela.
- **Scambi di Bitget:** `GET https://api.bitget.com/api/v2/mix/market/fills-history` (pubblico, ultimi 90 giorni).
- **Tempi d'entrata:** `node scripts/misura-entrate.mjs`.

## Tabelle giorno per giorno (dal confronto serale)

Per ogni trade: lato, ora d'entrata (Reale al secondo, Simulazione al minuto), risultato in % del valore della posizione e motivo d'uscita.

- Simulazione con lo slittamento dello 0,05%: i risultati sono un po' migliori di quelli della pagina.
- Il lato della Simulazione è quello del suo trade; «lato opposto» = il Reale ha preso l'altra direzione.
- Per i titoli presi solo dalla Simulazione perché nel Reale i posti erano finiti, tra parentesi l'ora in cui il Reale ha letto il prezzo oltre la soglia.

### Bitget

**18/11** — Reale +5,41% (10 trade), Simulazione +12,39% (10); in comune 7

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| TTWO | L 09:30:07 · −1,72% · chiusura | L 09:30 · +1,51% · ritracciamento |  |
| BSP | S 09:30:11 · −0,08% · nessuna conferma | S 09:30 · +0,98% · ritracciamento |  |
| NBIS | — | S 09:30 · +2,64% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:50) |
| AAOI | L 09:30:53 · −2,67% · chiusura | S 09:30 · +4,68% · ritracciamento | **lato opposto** |
| IREN | S 09:30:32 · +4,04% · ritracciamento | S 09:30 · +5,56% · nessuna conferma |  |
| LITE | — | S 09:30 · +5,06% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:32:24) |
| CBRS | S 09:30:03 · +6,05% · nessuna conferma | S 09:30 · +6,60% · nessuna conferma |  |
| COHR | S 09:30:22 · +2,15% · ritracciamento | S 09:30 · +3,20% · ritracciamento |  |
| GEV | L 09:30:41 · −3,53% · chiusura | L 09:30 · −3,22% · chiusura |  |
| WDC | — | L 09:31 · −2,19% · chiusura | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:16) |
| USAR | L 09:31:02 · +6,38% · ritracciamento | — | Simulazione: nessun segnale |
| IONQ | S 09:31:06 · +3,73% · nessuna conferma | — | Simulazione: nessun segnale |
| DJT | L 09:31:06 · −0,69% · nessuna conferma | — | Simulazione: nessun segnale |

**19/11** — Reale −1,86% (10 trade), Simulazione −8,86% (10); in comune 7 · Simulazione: freno alle 10:01

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| TTWO | L 09:30:27 · +0,88% · ritracciamento | L 09:30 · +1,32% · ritracciamento |  |
| BWET | S 09:30:23 · +0,02% · ritracciamento | S 09:30 · +1,06% · ritracciamento |  |
| NOW | L 09:30:32 · +0,35% · ritracciamento | L 09:30 · +0,54% · ritracciamento |  |
| USAR | S 09:30:15 · −7,06% · stop loss (Bitget) | S 09:30 · −7,16% · stop loss |  |
| CBRS | — | L 09:30 · +1,29% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:43) |
| NBIS | — | L 09:30 · −1,89% · freno di mercato | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:58) |
| LITE | S 09:30:38 · +2,25% · ritracciamento | S 09:30 · −2,83% · freno di mercato |  |
| COHR | S 09:30:09 · +1,22% · ritracciamento | S 09:30 · −4,65% · freno di mercato |  |
| WDC | S 09:30:32 · +1,98% · ritracciamento | S 09:30 · −4,47% · freno di mercato |  |
| ASTS | — | S 09:30 · −0,90% · freno di mercato | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:58) |
| IONQ | L 09:30:05 · +2,79% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| BABA | L 09:30:17 · +0,95% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| OKLO | L 09:30:21 · −6,52% · stop loss (Bitget) | — | Simulazione: limite posizioni al giorno |

**20/11** — Reale +1,65% (10 trade), Simulazione +11,90% (10); in comune 8

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| SKHY | — | S 09:30 · +0,73% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:30) |
| LITE | S 09:30:09 · +1,34% · ritracciamento | S 09:30 · +1,73% · ritracciamento |  |
| COHR | — | S 09:30 · +1,70% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:30) |
| BE | S 09:30:09 · +2,08% · ritracciamento | S 09:30 · +2,63% · ritracciamento |  |
| AXTI | S 09:30:09 · +1,24% · nessuna conferma | S 09:30 · +2,42% · ritracciamento |  |
| NBIS | S 09:30:09 · +2,26% · nessuna conferma | S 09:30 · +3,62% · nessuna conferma |  |
| LRCX | S 09:30:09 · +1,02% · nessuna conferma | S 09:30 · +2,15% · nessuna conferma |  |
| IREN | S 09:30:09 · +3,73% · ritracciamento | S 09:30 · +3,60% · ritracciamento |  |
| CRWV | S 09:30:09 · +3,62% · ritracciamento | S 09:30 · +3,61% · ritracciamento |  |
| MRNA | S 09:30:09 · +1,08% · ritracciamento | S 09:30 · +1,59% · ritracciamento |  |
| SHAZ | L 09:30:02 · −11,77% · stop loss (Bitget) | — | Simulazione: limite posizioni al giorno |
| ONDS | S 09:30:02 · +2,05% · ritracciamento | — | Simulazione: limite posizioni al giorno |

**23/11** — Reale +5,35% (10 trade), Simulazione +7,24% (10); in comune 2

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| NBIS | — | S 09:30 · +1,88% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:41) |
| AAOI | S 09:30:02 · +2,76% · ritracciamento | S 09:30 · +1,81% · ritracciamento |  |
| IREN | — | L 09:30 · +2,37% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:40) |
| DRAM | — | S 09:30 · +1,07% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:41) |
| SKHY | — | S 09:30 · +1,70% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:41) |
| BE | — | S 09:30 · +1,51% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:41) |
| MRVL | — | S 09:30 · +1,20% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:41) |
| LITE | L 09:30:18 · −4,37% · chiusura | S 09:30 · +1,30% · ritracciamento | **lato opposto** |
| CRCL | — | S 09:30 · +2,75% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:41) |
| AXTI | — | S 09:30 · −1,10% · chiusura | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:41) |
| CRDO | S 09:30:02 · +0,96% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| USAR | S 09:30:02 · +2,41% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| HPE | S 09:30:02 · +6,60% · ritracciamento | — | Simulazione: nessun segnale |
| APP | S 09:30:18 · −4,36% · stop loss (Bitget) | — | Simulazione: limite posizioni al giorno |
| TTWO | S 09:30:18 · +1,05% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| CIEN | S 09:30:18 · +0,17% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| ONDS | S 09:30:18 · +1,13% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| KLAC | S 09:30:18 · +1,67% · ritracciamento | — | Simulazione: limite posizioni al giorno |

**24/11** — Reale +3,30% (10 trade), Simulazione +1,87% (10); in comune 6

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| IREN | — | S 09:30 · +2,12% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:12) |
| BE | — | S 09:30 · +2,46% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:00) |
| AXTI | S 09:30:15 · +2,01% · ritracciamento | S 09:30 · +2,38% · ritracciamento |  |
| COHR | — | S 09:30 · +2,26% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:22) |
| CYPH | L 09:30:15 · +0,10% · nessuna conferma | L 09:30 · +0,09% · nessuna conferma |  |
| CIEN | S 09:30:21 · +2,35% · nessuna conferma | S 09:30 · +2,34% · nessuna conferma |  |
| BSP | S 09:30:31 · +2,45% · ritracciamento | S 09:30 · +1,53% · ritracciamento |  |
| BOT | — | S 09:30 · +2,45% · resistenza | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:11) |
| AAOI | L 09:30:28 · −5,62% · chiusura | L 09:30 · −5,11% · chiusura |  |
| DELL | L 09:30:31 · −7,11% · chiusura | L 09:30 · −6,78% · chiusura |  |
| SECZ | S 09:30:07 · −0,89% · chiusura | — | Simulazione: limite posizioni al giorno |
| FLNC | S 09:30:11 · +10,71% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| ONDS | S 09:30:24 · +0,21% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| SNOW | L 09:30:31 · −0,98% · chiusura | — | Simulazione: limite posizioni al giorno |

**25/11** — Reale +1,97% (10 trade), Simulazione +8,00% (10); in comune 4

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| BE | S 09:30:24 · +1,59% · ritracciamento | S 09:30 · +2,02% · ritracciamento |  |
| MRNA | S 09:30:24 · +1,14% · nessuna conferma | S 09:30 · +1,17% · ritracciamento |  |
| SHAZ | — | S 09:30 · +3,09% · ritracciamento | Reale: ordine inviato ma posizione non riconosciuta (posizione non trovata dopo l'ordine): da controllare |
| SPCX | — | S 09:30 · +1,31% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:21) |
| AAOI | — | S 09:30 · +1,55% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:34:09) |
| AXTI | — | S 09:30 · +0,95% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:10) |
| IREN | S 09:30:09 · +1,50% · nessuna conferma | S 09:30 · +2,32% · nessuna conferma |  |
| LITE | — | S 09:30 · +1,60% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:30) |
| COHR | — | S 09:30 · +0,73% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:13) |
| SMCI | L 09:30:24 · +1,12% · ritracciamento | L 09:30 · +1,26% · ritracciamento |  |
| ALAB | S 09:30:09 · +1,38% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| HUT | S 09:30:09 · +0,63% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| DJT | S 09:30:09 · −0,24% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| TEM | S 09:30:09 · +2,17% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| FLNC | S 09:30:09 · −7,58% · stop loss (Bitget) | — | Simulazione: limite posizioni al giorno |
| SECZ | S 09:30:24 · +2,48% · nessuna conferma | — | Simulazione: limite posizioni al giorno |

**27/11** — Reale +6,51% (10 trade), Simulazione +8,92% (10); in comune 5

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| AAOI | S 09:30:03 · +1,30% · ritracciamento | S 09:30 · +1,78% · ritracciamento |  |
| MRVL | S 09:30:23 · +1,43% · ritracciamento | S 09:30 · +1,08% · ritracciamento |  |
| IREN | — | S 09:30 · +1,95% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:23) |
| BMNR | — | S 09:30 · +1,43% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:43) |
| SKHY | S 09:30:23 · +0,73% · ritracciamento | S 09:30 · +0,77% · ritracciamento |  |
| SMCI | — | S 09:30 · +1,31% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:43) |
| BE | — | S 09:30 · +1,35% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:43) |
| NBIS | S 09:30:23 · +1,33% · nessuna conferma | S 09:30 · +2,17% · nessuna conferma |  |
| AXTI | S 09:30:03 · +3,55% · nessuna conferma | S 09:30 · +3,78% · nessuna conferma |  |
| LITE | — | S 09:30 · +2,22% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:23) |
| USAR | S 09:30:03 · +4,12% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| ONDS | S 09:30:12 · −0,19% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| CRML | S 09:30:12 · +1,60% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| SECZ | S 09:30:12 · +1,70% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| HPE | S 09:30:12 · −2,43% · chiusura | — | Simulazione: limite posizioni al giorno |

**30/11** — Reale −0,82% (10 trade), Simulazione +5,70% (10); in comune 6

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| MRNA | — | L 09:30 · +1,26% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:33) |
| COHR | L 09:30:28 · +2,17% · ritracciamento | L 09:30 · +1,51% · ritracciamento |  |
| SHAZ | L 09:30:24 · −0,07% · ritracciamento | L 09:30 · +3,79% · ritracciamento |  |
| ASTS | — | S 09:30 · −7,63% · stop loss | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:33) |
| AXTI | — | L 09:30 · +2,78% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:54) |
| NBIS | L 09:30:16 · +3,59% · ritracciamento | L 09:30 · +3,41% · ritracciamento |  |
| BMNR | — | L 09:30 · +1,65% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:07) |
| IREN | L 09:30:28 · +10,74% · nessuna conferma | L 09:30 · +11,02% · nessuna conferma |  |
| TTWO | S 09:30:16 · −4,19% · chiusura | S 09:30 · −4,44% · chiusura |  |
| USAR | S 09:30:03 · −1,62% · chiusura | S 09:30 · −1,95% · chiusura |  |
| CYPH | S 09:30:07 · −5,71% · chiusura | — | Simulazione: limite posizioni al giorno |
| DJT | S 09:30:07 · −6,61% · stop loss (Bitget) | — | Simulazione: limite posizioni al giorno |
| SECZ | S 09:30:07 · +1,48% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| AVGO | S 09:30:16 · −1,77% · chiusura | — | Simulazione: limite posizioni al giorno |

**01/12** — Reale +4,16% (10 trade), Simulazione −9,99% (10); in comune 9 · Simulazione: freno alle 9:31

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| BE | L 09:30:04 · +1,41% · ritracciamento | S 09:30 · −6,54% · stop loss | **lato opposto** |
| CBRS | L 09:30:02 · +2,95% · ritracciamento | S 09:30 · −2,65% · freno di mercato | **lato opposto** |
| BSP | S 09:30:09 · −0,65% · nessuna conferma | S 09:30 · −2,27% · freno di mercato |  |
| SHAZ | L 09:30:14 · +5,62% · ritracciamento | L 09:30 · −3,43% · freno di mercato |  |
| CYPH | — | L 09:30 · −1,73% · freno di mercato | Reale: limite posizioni al giorno (oltre la soglia alle 09:36:19) |
| NOW | L 09:30:30 · −0,47% · chiusura | L 09:30 · −0,20% · freno di mercato |  |
| IONQ | L 09:30:02 · +0,40% · nessuna conferma | L 09:30 · −2,15% · freno di mercato |  |
| HUT | L 09:30:25 · −0,21% · ritracciamento | S 09:30 · −3,01% · freno di mercato | **lato opposto** |
| CRML | L 09:30:14 · +2,19% · ritracciamento | L 09:30 · −0,25% · freno di mercato |  |
| NET | L 09:30:03 · +0,85% · nessuna conferma | L 09:30 · +1,79% · freno di mercato |  |
| HOOD | S 09:30:31 · −3,75% · stop loss (Bitget) | — | Simulazione: limite posizioni al giorno |

**02/12** — Reale −2,49% (10 trade), Simulazione +7,09% (10); in comune 4

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| COHR | — | L 09:30 · +1,06% · ritracciamento | Reale: saldo disponibile su Bitget insufficiente |
| AAOI | L 09:30:18 · +1,98% · ritracciamento | L 09:30 · +1,68% · ritracciamento |  |
| LITE | — | L 09:30 · +1,66% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:42) |
| CRWV | — | L 09:30 · +2,13% · ritracciamento | Reale: saldo disponibile su Bitget insufficiente |
| NBIS | L 09:30:08 · −0,22% · nessuna conferma | L 09:30 · +0,19% · nessuna conferma |  |
| AXTI | — | L 09:30 · +0,21% · nessuna conferma | Reale: saldo disponibile su Bitget insufficiente |
| IREN | L 09:30:08 · +2,15% · nessuna conferma | L 09:30 · +2,80% · nessuna conferma |  |
| MRNA | — | L 09:30 · +2,51% · nessuna conferma | Reale: saldo disponibile su Bitget insufficiente |
| WDC | L 09:30:14 · +0,07% · nessuna conferma | L 09:30 · +0,46% · nessuna conferma |  |
| DRAM | — | L 09:30 · +1,48% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:30:48) |
| CRDO | L 09:30:04 · +0,59% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| HUT | S 09:30:06 · −6,54% · stop loss (Bitget) | — | Simulazione: nessun segnale |
| BSP | S 09:30:06 · +1,53% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| SECZ | S 09:30:07 · −8,22% · stop loss (Bitget) | — | Simulazione: nessun segnale |
| CBRS | L 09:30:08 · +2,69% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| ALAB | L 09:30:15 · +0,98% · ritracciamento | — | Simulazione: limite posizioni al giorno |

### Bitunix

**09/11** — Reale −6,39% (6 trade), Simulazione −8,79% (10); in comune 3 · impostazioni del giorno mancanti, usate quelle del conto · Simulazione: freno alle 10:10

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| NVDA | — | S 09:30 · −2,79% · stop loss | Reale: stop loss non impostabile su Bitunix (Bitunix /api/v1/futures/tpsl/place_order: This trading pair does not currently support trading via OpenAPI.): posizione chiusa subito |
| ASTS | S 09:30:57 · −8,93% · stop loss (Bitunix) | S 09:30 · −8,26% · freno di mercato |  |
| SMCI | S 09:31:11 · −5,73% · stop loss (Bitunix) | S 09:31 · −5,74% · stop loss |  |
| INTC | — | S 09:31 · −3,69% · freno di mercato | Reale: stop loss non impostabile su Bitunix (Bitunix /api/v1/futures/tpsl/place_order: This trading pair does not currently support trading via OpenAPI.): posizione chiusa subito |
| TSLA | — | L 09:32 · +2,80% · nessuna conferma | Reale: stop loss non impostabile su Bitunix (Bitunix /api/v1/futures/tpsl/place_order: This trading pair does not currently support trading via OpenAPI.): posizione chiusa subito |
| MSTR | — | S 09:32 · −3,84% · freno di mercato | Reale: stop loss non impostabile su Bitunix (Bitunix /api/v1/futures/tpsl/place_order: This trading pair does not currently support trading via OpenAPI.): posizione chiusa subito |
| COIN | — | L 09:33 · +1,28% · nessuna conferma | Reale: stop loss non impostabile su Bitunix (Bitunix /api/v1/futures/tpsl/place_order: This trading pair does not currently support trading via OpenAPI.): posizione chiusa subito |
| HOOD | — | L 09:35 · +1,00% · nessuna conferma | Reale: stop loss non impostabile su Bitunix (Bitunix /api/v1/futures/tpsl/place_order: This trading pair does not currently support trading via OpenAPI.): posizione chiusa subito |
| SPCX | — | L 09:35 · +2,02% · nessuna conferma | Reale: stop loss non impostabile su Bitunix (Bitunix /api/v1/futures/tpsl/place_order: This trading pair does not currently support trading via OpenAPI.): posizione chiusa subito |
| BABA | S 09:35:42 · +0,34% · chiusura | S 09:35 · −0,35% · freno di mercato |  |
| ARM | L 09:39:24 · +1,30% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| QQQ | L 09:46:22 · +0,26% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| TSM | L 09:47:19 · +0,05% · nessuna conferma | — | Simulazione: limite posizioni al giorno |

**10/11** — Reale −10,36% (10 trade), Simulazione −9,15% (10); in comune 8 · impostazioni del giorno mancanti, usate quelle del conto · Simulazione: freno alle 9:54

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| USAR | L 09:30:08 · +0,02% · ritracciamento | L 09:30 · +1,56% · ritracciamento |  |
| ASTS | L 09:30:32 · +1,85% · ritracciamento | L 09:30 · +1,79% · ritracciamento |  |
| SNDK | S 09:30:50 · −4,45% · freno di mercato | S 09:30 · −4,13% · freno di mercato |  |
| COIN | S 09:31:38 · −2,91% · freno di mercato | S 09:31 · −2,85% · freno di mercato |  |
| MSTR | — | S 09:31 · −3,16% · freno di mercato | Reale: hai una posizione aperta su questo titolo: la strategia non lo tocca (né leva né margine) |
| MU | S 09:31:20 · −3,40% · freno di mercato | S 09:31 · −3,15% · freno di mercato |  |
| CRCL | S 09:31:28 · −3,96% · freno di mercato | S 09:31 · −4,01% · freno di mercato |  |
| SMCI | S 09:31:12 · −3,22% · freno di mercato | S 09:31 · −2,65% · freno di mercato |  |
| AMZN | L 09:32:44 · +0,30% · nessuna conferma | L 09:32 · +0,40% · nessuna conferma |  |
| PLTR | — | S 09:32 · −1,96% · freno di mercato | Reale: limite posizioni al giorno |
| SKHY | S 09:32:22 · −3,83% · freno di mercato | — | Simulazione: limite posizioni al giorno |
| ARM | S 09:32:25 · −2,78% · freno di mercato | — | Simulazione: limite posizioni al giorno |

**11/11** — Reale +1,53% (10 trade), Simulazione −1,90% (10); in comune 9 · impostazioni del giorno mancanti, usate quelle del conto

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| AMD | S 09:30:31 · +1,52% · ritracciamento | S 09:30 · +0,92% · ritracciamento |  |
| COIN | L 09:30:48 · +0,17% · nessuna conferma | L 09:30 · +0,43% · nessuna conferma |  |
| CRCL | L 09:30:43 · +0,52% · nessuna conferma | L 09:30 · +0,69% · nessuna conferma |  |
| BE | L 09:30:08 · +5,24% · resistenza | L 09:30 · −0,12% · nessuna conferma |  |
| ASTS | L 09:30:51 · +2,86% · resistenza | L 09:30 · +1,54% · ritracciamento |  |
| HOOD | L 09:30:43 · +1,37% · ritracciamento | L 09:30 · +1,29% · ritracciamento |  |
| MSTR | L 09:31:08 · −0,12% · nessuna conferma | L 09:31 · +0,20% · nessuna conferma |  |
| SNDK | L 09:31:14 · +1,21% · nessuna conferma | L 09:31 · +1,41% · nessuna conferma |  |
| USAR | S 09:32:31 · −5,71% · stop loss (Bitunix) | S 09:32 · −5,91% · stop loss |  |
| SPCX | — | L 09:33 · −4,24% · stop loss | Reale: limite posizioni al giorno |
| MU | S 09:35:18 · −4,50% · stop loss | — | Simulazione: limite posizioni al giorno |

**12/11** — Reale −7,10% (10 trade), Simulazione −9,10% (10); in comune 10 · Simulazione: freno alle 10:51

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| ARM | L 09:30:25 · +4,18% · nessuna conferma | L 09:30 · +3,85% · nessuna conferma |  |
| TSM | L 09:30:46 · +1,69% · nessuna conferma | L 09:30 · +1,63% · nessuna conferma |  |
| SNDK | S 09:30:14 · −7,10% · stop loss (Bitunix) | S 09:30 · −7,39% · freno di mercato |  |
| ASTS | L 09:30:32 · +0,83% · ritracciamento | L 09:30 · −0,21% · freno di mercato |  |
| NVDA | S 09:31:08 · −4,01% · stop loss (Bitunix) | S 09:31 · −4,10% · stop loss |  |
| QCOM | L 09:31:47 · +0,92% · nessuna conferma | L 09:31 · +0,93% · nessuna conferma |  |
| USAR | S 09:31:30 · −6,63% · stop loss (Bitunix) | S 09:31 · −6,67% · stop loss |  |
| AMD | S 09:31:04 · −5,25% · stop loss | S 09:31 · −2,69% · freno di mercato |  |
| MSTR | S 09:31:44 · −0,53% · nessuna conferma | S 09:31 · −3,12% · freno di mercato |  |
| BABA | S 09:32:51 · −0,63% · chiusura | S 09:32 · −0,44% · freno di mercato |  |

**13/11** — Reale −0,97% (10 trade), Simulazione −1,75% (10); in comune 10

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| BE | L 09:30:54 · −7,08% · stop loss (Bitunix) | L 09:30 · −7,17% · stop loss |  |
| SPCX | L 09:31:51 · −2,15% · chiusura | L 09:31 · −2,26% · chiusura |  |
| MSTR | S 09:34:56 · +1,15% · ritracciamento | S 09:34 · +1,15% · ritracciamento |  |
| USAR | S 09:34:24 · +1,65% · ritracciamento | S 09:34 · +1,59% · ritracciamento |  |
| TSLA | S 09:36:25 · +0,64% · ritracciamento | S 09:36 · +1,04% · ritracciamento |  |
| CRCL | S 09:37:02 · +1,46% · ritracciamento | S 09:37 · +0,87% · ritracciamento |  |
| SMCI | S 09:38:24 · +0,50% · nessuna conferma | S 09:38 · −0,14% · nessuna conferma |  |
| TSM | S 09:38:22 · +0,09% · nessuna conferma | S 09:38 · −0,07% · nessuna conferma |  |
| META | L 09:40:56 · +0,60% · ritracciamento | L 09:40 · +0,59% · ritracciamento |  |
| ARM | S 09:42:14 · +0,92% · nessuna conferma | S 09:42 · +0,90% · nessuna conferma |  |

**16/11** — Reale +4,10% (10 trade), Simulazione +4,10% (10); in comune 8

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| CRCL | L 09:30:22 · +1,32% · ritracciamento | L 09:30 · +1,28% · ritracciamento |  |
| ASTS | S 09:30:10 · +0,19% · nessuna conferma | S 09:30 · +0,27% · nessuna conferma |  |
| ARM | S 09:30:34 · +0,99% · ritracciamento | S 09:30 · +1,01% · ritracciamento |  |
| USAR | S 09:30:34 · +1,35% · ritracciamento | S 09:30 · +1,34% · ritracciamento |  |
| SNDK | S 09:30:18 · +1,16% · chiusura | S 09:30 · +0,89% · chiusura |  |
| MSTR | L 09:31:58 · +0,33% · nessuna conferma | L 09:31 · +0,11% · nessuna conferma |  |
| PLTR | S 09:31:07 · +1,18% · resistenza | S 09:31 · +1,29% · resistenza |  |
| MU | — | S 09:31 · +0,80% · chiusura | Reale: limite posizioni al giorno (oltre la soglia alle 09:32:53) |
| SMCI | S 09:31:35 · +0,63% · chiusura | S 09:31 · +0,84% · chiusura |  |
| NFLX | — | S 09:32 · +0,37% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:32:54) |
| COIN | L 09:32:22 · −0,18% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| AMD | L 09:32:25 · +2,10% · ritracciamento | — | Simulazione: limite posizioni al giorno |

**17/11** — Reale +0,65% (10 trade), Simulazione +3,37% (10); in comune 9

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| USAR | S 09:30:38 · +0,47% · nessuna conferma | S 09:30 · +0,78% · nessuna conferma |  |
| PLTR | L 09:30:58 · −4,43% · stop loss (Bitunix) | L 09:30 · −4,46% · stop loss |  |
| SNDK | S 09:30:12 · +3,42% · ritracciamento | S 09:30 · +3,60% · ritracciamento |  |
| SPCX | L 09:32:35 · +0,11% · nessuna conferma | L 09:32 · −0,12% · nessuna conferma |  |
| ASTS | L 09:33:10 · −4,85% · chiusura | L 09:32 · +0,24% · nessuna conferma |  |
| INTC | S 09:34:51 · −0,01% · nessuna conferma | S 09:34 · +0,29% · nessuna conferma |  |
| HOOD | S 09:34:54 · +2,97% · ritracciamento | S 09:34 · +2,71% · ritracciamento |  |
| TSM | — | S 09:36 · +0,55% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:52:34) |
| SKHY | S 09:36:57 · +1,79% · ritracciamento | S 09:36 · +2,04% · ritracciamento |  |
| EWY | S 09:37:01 · +0,91% · ritracciamento | S 09:36 · +1,08% · ritracciamento |  |
| NVDA | S 09:38:52 · +1,66% · ritracciamento | — | Simulazione: minimo di ieri troppo vicino |

**18/11** — Reale +9,22% (10 trade), Simulazione +9,82% (10); in comune 10

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| USAR | L 09:31:06 · +6,26% · ritracciamento | L 09:31 · +6,59% · ritracciamento |  |
| AMD | L 09:31:17 · +2,56% · chiusura | L 09:31 · +2,63% · chiusura |  |
| SNDK | S 09:32:47 · +1,74% · ritracciamento | S 09:32 · +1,77% · ritracciamento |  |
| BE | S 09:32:11 · +3,39% · ritracciamento | S 09:32 · +2,44% · ritracciamento |  |
| AMZN | L 09:32:56 · +1,08% · ritracciamento | L 09:32 · +0,99% · ritracciamento |  |
| MSTR | S 09:33:59 · +1,93% · ritracciamento | S 09:33 · +1,11% · ritracciamento |  |
| COIN | S 09:34:13 · +0,84% · ritracciamento | S 09:34 · +1,30% · ritracciamento |  |
| INTC | S 09:35:26 · +0,98% · ritracciamento | S 09:35 · +1,01% · ritracciamento |  |
| MU | S 09:35:22 · +1,09% · nessuna conferma | S 09:35 · +0,97% · nessuna conferma |  |
| QCOM | S 09:35:43 · +0,97% · nessuna conferma | S 09:35 · +0,82% · nessuna conferma |  |

**19/11** — Reale −2,07% (10 trade), Simulazione −2,99% (10); in comune 10

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| BABA | L 09:30:38 · +0,59% · ritracciamento | L 09:30 · +0,48% · ritracciamento |  |
| PLTR | L 09:30:43 · +1,10% · ritracciamento | L 09:30 · +0,68% · ritracciamento |  |
| USAR | S 09:30:09 · −7,47% · stop loss (Bitunix) | S 09:30 · −7,21% · stop loss |  |
| ASTS | S 09:30:27 · +2,46% · ritracciamento | S 09:30 · +1,99% · ritracciamento |  |
| SNDK | L 09:31:30 · +2,20% · ritracciamento | L 09:31 · +1,65% · ritracciamento |  |
| NVDA | L 09:31:12 · +1,98% · nessuna conferma | L 09:31 · +1,68% · nessuna conferma |  |
| CRCL | L 09:31:53 · −4,63% · stop loss (Bitunix) | L 09:31 · −4,59% · stop loss |  |
| INTC | L 09:32:43 · +1,19% · nessuna conferma | L 09:32 · +1,15% · nessuna conferma |  |
| MU | L 09:33:50 · +0,03% · nessuna conferma | L 09:33 · −0,07% · nessuna conferma |  |
| NVO | L 09:33:44 · −1,71% · stop loss (Bitunix) | L 09:33 · −1,73% · stop loss |  |

**20/11** — Reale −0,87% (10 trade), Simulazione −2,88% (10); in comune 10

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| SKHY | S 09:30:32 · +1,13% · ritracciamento | S 09:30 · +0,70% · ritracciamento |  |
| MU | S 09:30:45 · +2,09% · ritracciamento | S 09:30 · +1,32% · ritracciamento |  |
| AMD | S 09:30:37 · +1,21% · ritracciamento | S 09:30 · +1,38% · ritracciamento |  |
| BE | S 09:30:09 · +1,57% · ritracciamento | S 09:30 · +2,65% · ritracciamento |  |
| TSLA | S 09:30:57 · +0,82% · ritracciamento | S 09:30 · +0,67% · ritracciamento |  |
| META | S 09:30:50 · +0,34% · ritracciamento | S 09:30 · +0,36% · ritracciamento |  |
| NVDA | S 09:31:27 · +1,19% · nessuna conferma | S 09:31 · +1,37% · nessuna conferma |  |
| INTC | S 09:31:34 · −4,59% · stop loss (Bitunix) | S 09:31 · −4,61% · stop loss |  |
| MSTR | L 09:31:12 · −4,67% · stop loss (Bitunix) | L 09:31 · −4,81% · stop loss |  |
| CRCL | L 09:31:06 · −4,80% · stop loss (Bitunix) | L 09:31 · −4,79% · stop loss |  |

**23/11** — Reale +6,65% (10 trade), Simulazione +7,07% (10); in comune 8

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| SKHY | S 09:30:41 · +1,35% · ritracciamento | S 09:30 · +1,70% · ritracciamento |  |
| ASTS | S 09:30:41 · +0,90% · nessuna conferma | S 09:30 · +1,66% · ritracciamento |  |
| AMD | S 09:30:41 · +1,31% · ritracciamento | S 09:30 · +1,95% · ritracciamento |  |
| BNC | — | S 09:30 · +0,49% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:35:50) |
| BE | S 09:30:02 · +1,83% · ritracciamento | S 09:30 · +1,50% · ritracciamento |  |
| MSTR | S 09:30:41 · +0,72% · nessuna conferma | S 09:30 · +1,11% · nessuna conferma |  |
| ARM | S 09:30:18 · +2,25% · ritracciamento | S 09:30 · +2,88% · ritracciamento |  |
| CRCL | S 09:30:41 · +2,22% · ritracciamento | S 09:30 · +2,72% · ritracciamento |  |
| QCOM | — | S 09:30 · −2,76% · chiusura | Reale: limite posizioni al giorno (oltre la soglia alle 09:35:41) |
| USAR | S 09:30:41 · +1,75% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| TSM | S 09:31:03 · +2,21% · ritracciamento | S 09:30 · +2,90% · ritracciamento |  |
| MU | S 09:31:09 · +0,19% · nessuna conferma | — | Simulazione: limite posizioni al giorno |

**24/11** — Reale +6,21% (10 trade), Simulazione +6,64% (10); in comune 9

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| MU | S 09:31:42 · +2,29% · ritracciamento | S 09:31 · +0,93% · ritracciamento |  |
| SMCI | S 09:31:12 · +1,82% · ritracciamento | S 09:31 · +1,08% · ritracciamento |  |
| BE | S 09:31:02 · +2,05% · ritracciamento | S 09:30 · +2,45% · ritracciamento |  |
| ARM | S 09:31:34 · +1,31% · nessuna conferma | S 09:31 · +1,32% · nessuna conferma |  |
| ASTS | S 09:31:12 · +2,42% · nessuna conferma | S 09:31 · +3,37% · nessuna conferma |  |
| INTC | S 09:31:50 · +1,17% · ritracciamento | S 09:31 · +0,83% · ritracciamento |  |
| NVDA | S 09:31:46 · +1,28% · ritracciamento | — | Simulazione: minimo di ieri troppo vicino |
| SKHY | S 09:32:02 · +0,74% · ritracciamento | S 09:31 · +0,96% · ritracciamento |  |
| TSM | S 09:32:42 · +0,16% · nessuna conferma | S 09:32 · +0,09% · nessuna conferma |  |
| CRCL | S 09:32:20 · +1,37% · ritracciamento | S 09:32 · +1,65% · ritracciamento |  |
| QCOM | — | L 09:34 · +0,58% · ritracciamento | Reale: limite posizioni al giorno (oltre la soglia alle 09:34:29) |

**25/11** — Reale +8,58% (10 trade), Simulazione +9,39% (10); in comune 9

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| BE | — | S 09:30 · +1,75% · ritracciamento | Reale: minimo 5 giorni troppo vicino |
| TSLA | S 09:30:24 · +1,70% · nessuna conferma | S 09:30 · +1,70% · nessuna conferma |  |
| SMCI | L 09:30:24 · +1,20% · ritracciamento | L 09:30 · +1,34% · ritracciamento |  |
| SPCX | S 09:31:16 · +1,40% · ritracciamento | S 09:30 · +1,14% · ritracciamento |  |
| NVDA | S 09:31:49 · +0,17% · nessuna conferma | S 09:31 · +0,21% · nessuna conferma |  |
| AMD | S 09:31:37 · +0,18% · nessuna conferma | S 09:31 · +0,38% · nessuna conferma |  |
| ARM | S 09:31:10 · +1,88% · nessuna conferma | S 09:31 · +1,97% · nessuna conferma |  |
| CRCL | S 09:31:22 · +4,58% · nessuna conferma | S 09:31 · +4,63% · nessuna conferma |  |
| MSTR | S 09:32:39 · +3,57% · nessuna conferma | S 09:32 · +3,49% · nessuna conferma |  |
| ASTS | L 09:32:42 · +1,55% · ritracciamento | L 09:32 · +2,18% · ritracciamento |  |
| MU | S 09:34:09 · +1,41% · ritracciamento | — | Simulazione: limite posizioni al giorno |

**27/11** — Reale +8,15% (10 trade), Simulazione +8,12% (10); in comune 7

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| ARM | S 09:30:23 · +0,82% · ritracciamento | S 09:30 · +1,64% · ritracciamento |  |
| SKHY | S 09:30:23 · +0,77% · ritracciamento | S 09:30 · +0,79% · ritracciamento |  |
| AMD | — | S 09:30 · +1,30% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:32) |
| MSTR | S 09:30:23 · +2,96% · ritracciamento | S 09:30 · +3,25% · nessuna conferma |  |
| HOOD | S 09:30:23 · +2,18% · nessuna conferma | S 09:30 · +2,18% · nessuna conferma |  |
| BE | S 09:30:23 · +1,66% · nessuna conferma | S 09:30 · +1,56% · nessuna conferma |  |
| USAR | S 09:30:23 · +3,86% · nessuna conferma | S 09:30 · +4,22% · nessuna conferma |  |
| CRCL | S 09:30:52 · +1,68% · ritracciamento | — | Simulazione: limite posizioni al giorno |
| MU | S 09:31:09 · +1,15% · ritracciamento | S 09:30 · +1,09% · ritracciamento |  |
| NFLX | — | L 09:31 · +0,07% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:22) |
| INTC | — | S 09:31 · +0,14% · nessuna conferma | Reale: limite posizioni al giorno (oltre la soglia alle 09:31:34) |
| COIN | S 09:31:04 · +0,09% · nessuna conferma | — | Simulazione: limite posizioni al giorno |
| BNC | S 09:31:04 · +1,40% · ritracciamento | — | Simulazione: limite posizioni al giorno |

**30/11** — Reale +3,48% (10 trade), Simulazione −2,41% (10); in comune 6 · impostazioni del giorno mancanti, usate quelle del conto

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| ASTS | — | S 09:30 · −7,54% · stop loss | Reale: massimo 5 giorni troppo vicino |
| COIN | L 09:31:24 · +1,18% · nessuna conferma | L 09:31 · +1,01% · nessuna conferma |  |
| BE | — | L 09:31 · +4,06% · nessuna conferma | Reale: nessun segnale |
| MU | L 09:31:15 · +0,81% · nessuna conferma | L 09:32 · +0,27% · nessuna conferma |  |
| USAR | L 09:31:42 · +0,94% · nessuna conferma | S 09:30 · −1,80% · chiusura | **lato opposto** |
| MSTR | L 09:31:12 · +1,99% · ritracciamento | — | Simulazione: minimo di ieri troppo vicino |
| CRCL | L 09:31:37 · +1,29% · nessuna conferma | — | Simulazione: chiusura di ieri troppo vicino |
| TSLA | S 09:32:30 · +0,20% · nessuna conferma | S 09:32 · −0,16% · nessuna conferma |  |
| QCOM | S 09:34:10 · +0,70% · nessuna conferma | S 09:33 · +0,51% · ritracciamento |  |
| META | — | L 09:35 · −2,37% · stop loss | Reale: massimo di ieri troppo vicino |
| SKHY | — | L 09:35 · +0,81% · ritracciamento | Reale: massimo 5 giorni troppo vicino |
| INTC | L 09:35:42 · +0,58% · chiusura | L 09:36 · +0,35% · chiusura |  |
| AMD | L 09:35:51 · −2,14% · chiusura | — | Simulazione: massimo di ieri troppo vicino |
| BNC | S 09:52:42 · +1,31% · ritracciamento | — | Simulazione: limite posizioni al giorno |

**01/12** — Reale −5,38% (10 trade), Simulazione −8,32% (10); in comune 9 · Simulazione: freno alle 15:59

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| BE | S 09:30:03 · −2,21% · ritracciamento | S 09:30 · −6,48% · stop loss |  |
| HOOD | S 09:30:32 · −3,72% · stop loss (Bitunix) | S 09:30 · −3,79% · stop loss |  |
| ARM | S 09:30:56 · −3,02% · chiusura | S 09:30 · −3,24% · chiusura |  |
| SMCI | L 09:32:03 · +1,15% · nessuna conferma | L 09:32 · +0,89% · nessuna conferma |  |
| COIN | L 09:33:31 · −2,50% · chiusura | L 09:33 · −2,85% · chiusura |  |
| ASTS | L 09:35:58 · +2,30% · nessuna conferma | L 09:35 · +2,24% · nessuna conferma |  |
| MSTR | — | L 09:35 · −1,16% · chiusura | Reale: limite posizioni al giorno (oltre la soglia alle 09:47:54) |
| CRCL | S 09:36:22 · +0,50% · chiusura | S 09:36 · +0,47% · chiusura |  |
| BNC | S 09:37:59 · −3,48% · chiusura | S 09:37 · −3,32% · chiusura |  |
| QCOM | S 09:43:38 · +0,59% · ritracciamento | S 09:43 · +0,63% · ritracciamento |  |
| INTC | L 09:45:39 · −0,46% · nessuna conferma | — | Simulazione: limite posizioni al giorno |

**02/12** — Reale −6,37% (10 trade), Simulazione −5,75% (10); in comune 10

| Titolo | Reale | Simulazione | Perché uno dei due no |
|---|---|---|---|
| INTC | L 09:30:23 · −3,64% · stop loss (Bitunix) | L 09:30 · −3,70% · stop loss |  |
| ASTS | L 09:30:22 · +1,14% · nessuna conferma | L 09:30 · +0,65% · nessuna conferma |  |
| ARM | L 09:31:18 · −1,44% · chiusura | L 09:31 · −0,10% · nessuna conferma |  |
| PLTR | L 09:31:55 · +0,44% · chiusura | L 09:31 · +0,47% · chiusura |  |
| BE | S 09:34:57 · −4,62% · chiusura | S 09:31 · −4,38% · chiusura |  |
| NVDA | S 09:35:22 · +0,16% · nessuna conferma | S 09:35 · +0,01% · nessuna conferma |  |
| SNDK | S 09:35:22 · −2,88% · chiusura | S 09:35 · −2,60% · chiusura |  |
| MSFT | S 09:38:40 · −1,61% · chiusura | S 09:38 · −1,68% · chiusura |  |
| SMCI | L 09:48:17 · +0,53% · ritracciamento | L 09:48 · +0,86% · ritracciamento |  |
| EWY | L 09:50:36 · −0,95% · chiusura | L 09:50 · −1,03% · chiusura |  |

