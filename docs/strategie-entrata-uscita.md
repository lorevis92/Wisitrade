# Strategia Apertura USA: entrate e uscite

Descrizione completa delle regole d'entrata e d'uscita presenti nel codice, con i valori in uso nel Reale al 1/12/2026. Valgono uguali su Bitunix e Bitget, perché le impostazioni dei due Reali sono identiche.

## Quadro generale

- **Tutte le regole sono in `shared/engine.js` e `shared/opening.js`:**
  - le usano sia il Reale (`server/strategy.js`, `server/fast.js`) sia la Simulazione (`simulationSteps`);
  - cambiarle in quei due file cambia tutti e due.
- **Ogni giorno di borsa, dalle 8:00 di New York, si prepara ogni titolo** (`prepFromBars`), dalle candele da 15 minuti degli ultimi ~13 giorni:
  - **livelli:** massimo, minimo e chiusura di ieri; massimo e minimo degli ultimi 5 giorni;
  - **unità di volatilità** (`unit`): il valore più alto tra l'ATR di Wilder a 14 periodi sulle candele da 15 minuti in orario di borsa e la media dell'escursione della prima candela da 15 minuti (9:30) degli ultimi giorni. Tutte le distanze (stop, stop che segue, «Metà subito»…) sono in unità;
  - **volume normale:** volume normale delle candele da 15 minuti delle 9:30 e delle 9:45 (`slotVol`), più quello minuto per minuto 9:30–10:05 (`minVol`).
  - Servono almeno 5 giorni di storico, altrimenti il titolo si scarta per oggi.
- **Due controlli nel Reale:**
  - **controllo veloce** dell'apertura (`server/fast.js`, `runFast`): dalle 9:29:30 alle 10:00 legge i prezzi di tutti i titoli una volta al secondo, **solo entrate**;
  - **controllo ogni minuto** (`server/tick.js` → `runStrategy`): uscite, freno, verifica degli stop sull'exchange, entrate dalle candele chiuse (se il controllo veloce non segue quel conto).
- **La Simulazione** fa tutto sulle candele da 1 minuto dell'archivio. Dentro ogni candela il prezzo segue il percorso apertura → estremo più vicino → altro estremo → chiusura (`pathOf`).

### Parametri in uso nel Reale (Bitunix e Bitget)

| Parametro | Valore | Cosa fa |
|---|---|---|
| `movePct` | 1 | segnale a 1,25 × 1% = **1,25% dall'apertura delle 9:30** |
| `entryWin` | 30 | entrate dalle 9:30 alle **10:00** |
| `entryDelay` | 0 | nessun ritardo d'entrata |
| `room` | 1 | spazio dal livello più vicino: almeno **tutto il movimento** già fatto |
| `volIn` | 0 | filtro volume all'entrata spento |
| `pick` | lista | segnali nello stesso momento: ordine della lista dei titoli |
| `idxMode` | spento | regola dell'indice di attività spenta |
| `sl` | 1,5 | stop loss a **1,5 unità** dall'entrata |
| `trail` | 1 | stop che segue a **1 unità** dal punto migliore |
| `giveback` | 0,4 | protezione guadagno: esce se restituisce il **40%** del guadagno massimo |
| `halfAt` | 0 | «Metà subito» spenta |
| `npMin` | 0 | «Nessun progresso» spenta |
| `volConfirm` | 0 | conferma volume dopo l'entrata spenta |
| `stale` | lascia correre | trade fermi dopo 60 minuti: nessuna azione |
| `maxPos` | 10 | al massimo **10 trade al giorno** |
| `leverage` | 5x | leva |
| `marginPct` | 10% | margine per trade = 10% del capitale dedicato |
| `capitalMode` | dedicato | 50 USDT di partenza, aggiornato con i risultati |
| `brakePct` | 8% | freno di mercato |
| `maxDayLoss` | 10% | perdita massima giornaliera |
| `maxTotalLoss` | 30% | perdita massima totale |
| `liqGuard` | sì | non apre se lo stop è oltre la liquidazione |

## Entrate

### 1. Segnale: rottura del 1,25% dall'apertura

- **Quando scatta:** dalle 9:30 alle 10:00 di New York (finestra `entryWin`, ritardo `entryDelay`; con la regola dell'indice dalle 9:35), il prezzo supera:
  - **long:** apertura × (1 + 1,25 × 1%), cioè apertura + 1,25%;
  - **short:** apertura × (1 − 1,25%).
- **Apertura:** nel Reale è il primo prezzo letto dalle 9:30:00 (salvato in `fast:opens`); nella Simulazione è l'apertura della candela delle 9:30.
- **Un segnale per titolo al giorno:** il primo lato che rompe. Se un titolo viene scartato, non si ritenta più quel giorno.
- **Codice:** soglie `thresholds`; segnale dalle candele `findEntry` (shared/engine.js); segnale dai prezzi al secondo in `runFast` (server/fast.js).

### 2. Controllo dello spazio dal livello (`room`)

- **Cosa controlla:** il livello più vicino nella direzione del trade (tra i 5 livelli del mattino) deve stare ad almeno `room` × il movimento già fatto (|soglia − apertura|).
- **Esempio:** se il titolo è salito dell'1,25% e il massimo di ieri è solo lo 0,8% più su, il titolo si scarta («massimo di ieri troppo vicino»).
- **Quando:** al momento del segnale, sul prezzo della soglia (nel Reale, anche se il prezzo letto è già oltre).
- **Codice:** `roomCheck`.

### 3. Entrata veloce (Reale)

- **Come funziona:** il controllo veloce legge i prezzi una volta al secondo. Appena un titolo supera la soglia e passa il controllo dello spazio, apre il trade a mercato.
- **Tempi misurati:** circa 1–2 secondi dal segnale all'esecuzione.
- **Ordine tra più segnali nello stesso giro:** ordine della lista (`fastRank`).
- **Codice:** `runFast` → `accountGate` + `openSignal` (server/strategy.js).

### 4. Entrata al minuto (Reale, di riserva)

- **Come funziona:** il controllo ogni minuto cerca i segnali sulle candele chiuse (`findEntry`) per i conti che il controllo veloce non sta seguendo. Per esempio, se il controllo veloce non è partito o se è acceso il filtro volume.
- **Limite di tempo:** si entra solo se il segnale ha al massimo 2 minuti; altrimenti si scarta («segnale scattato mentre il controllo era fermo»).
- **Codice:** `entries` (server/strategy.js).
- **Uso reale:** quasi tutte le entrate reali sono veloci (Bitunix 134 su 136; Bitget 70 su 70).

### 5. Controlli del conto e dell'ordine (prima di ogni entrata)

**Controlli sul conto** (`accountGate`):
- freno scattato oggi;
- perdita massima giornaliera;
- perdita massima totale;
- capitale dedicato presente;
- regola dell'indice.

**Controlli sull'ordine** (`openSignal`):
- **limite di 10 trade al giorno;**
- **dimensione del trade:** margine = 10% del capitale dedicato, sempre lo stesso (docs/dimensione-trade.md), posizione = margine × 5;
- **saldo libero** sufficiente per il margine;
- **leva** non oltre il massimo dell'exchange;
- **stop oltre la liquidazione:** il trade non si apre;
- **prenotazione del titolo** (niente doppi ordini);
- **ordine con le regole di server/live.js:**
  - nessuna posizione o ordine manuale sul titolo;
  - margine isolato e leva verificati (one-way su Bitget);
  - stop loss dentro l'ordine, verificato dopo;
  - quantità sopra il minimo dell'exchange.

### 6. Opzioni d'entrata presenti ma spente

| Opzione | Cosa fa | Codice |
|---|---|---|
| Ritardo d'entrata (`entryDelay`) | nessuna entrata prima di 9:30 + N minuti | `entryFrom` |
| Filtro volume (`volIn`) | entra solo se la candela chiusa prima del segnale ha volume ≥ N × il normale di quel minuto | `volInBlock` |
| Indice di attività (`idxMode`) | sotto una soglia non si opera, oppure si usano meno posizioni; si entra dalle 9:35 | `indexRule` |
| Scelta tra segnali (`pick`) | movimento più forte, più liquido o più volatile, invece dell'ordine della lista | `signalRank` |
| Posizioni aperte insieme (`posMode` `open`) | **solo Simulazione:** al massimo N posizioni insieme, margine = capitale / N | `simulationSteps` |

## Uscite

**Ordine in cui si controllano**, per ogni candela da 1 minuto chiusa (funzione `stepBar`, chiamata dal controllo ogni minuto nel Reale e da `simulationSteps` nella Simulazione):

1. **Stop loss, stop che segue, protezione guadagno e liquidazione**, sul percorso del prezzo dentro la candela (`walk`). È lì che scatta anche «Metà subito».
2. Conferma volume dopo l'entrata (spenta).
3. «Nessun progresso» (spenta).
4. **Solo alla chiusura di una candela da 15 minuti** (9:44, 9:59, 10:14…):
   - **conferma** del primo quarto d'ora del trade («nessuna conferma»);
   - poi, nei quarti d'ora successivi, «trade fermi» e **resistenza**.

**Poi, nel Reale:**

5. **Controllo sul prezzo attuale:** con la candela ancora in corso si guarda se il prezzo letto adesso ha superato il livello d'uscita o la liquidazione (funzione `manage`).
6. **Freno di mercato**, per tutto il conto (`brakeCheck`).
7. **Chiusura di fine giornata**, alle 15:59.

**Sull'exchange**, intanto, c'è sempre lo **stop loss** dentro l'ordine, che scatta da solo.

### 1. Stop loss

- **Dove sta:** entrata − 1,5 unità (long), entrata + 1,5 unità (short).
- **Nel Reale:** è messo **sull'exchange dentro l'ordine d'apertura** e verificato ogni minuto (`stopWatch` / `checkStop`): se manca si rimette, se non si riesce la posizione si chiude.
  - Scatta istantaneamente sull'exchange: motivo «stop loss (Bitunix)» o «stop loss (Bitget)».
  - Se l'app vede il prezzo oltre lo stop prima dell'exchange, chiude lei a mercato: motivo «stop loss».
- **Nella Simulazione:** si esce al livello dello stop. Se la candela apre già oltre lo stop (salto), si esce all'apertura della candela, che è peggio.
- **Codice:** `newPosition` (`init_stop`), `walk`, `exitLevel`.

### 2. Stop che segue e protezione del guadagno (motivo «ritracciamento»)

**Livello d'uscita** (`exitLevel`):
- **finché il guadagno massimo è sotto 0,5 unità:** resta lo stop loss;
- **da 0,5 unità in su:** il livello è il più favorevole tra tre valori:
  - lo stop loss;
  - **stop che segue:** punto migliore − 1 unità (long);
  - **protezione guadagno:** entrata + 60% del guadagno massimo (long). Esce se si restituisce il 40%.

**Esempio:** entrata 100, unità 2.
- Al massimo di 104 (guadagno 2 unità): stop che segue 102, protezione 100 + 0,6 × 4 = 102,4 → **esce a 102,4**.
- Con un guadagno massimo più grande, per esempio 110: stop che segue 108, protezione 106 → **conta lo stop che segue (108)**.
- Con trail 1 e giveback 40%, la protezione conta fino a 2,5 unità di guadagno; oltre conta lo stop che segue.

**Nel Reale:**
- **non è sull'exchange.** La controlla l'app ogni minuto, sulla candela chiusa e sul prezzo letto in quel momento;
- quando il prezzo passa il livello chiude a mercato. Ritardo tipico: 15–40 secondi dall'inizio del minuto;
- il motivo è «ritracciamento» se si esce in guadagno, «stop loss» altrimenti.

**Nella Simulazione:** si esce al livello, dentro la candela.

**Codice:** `exitLevel`, `walk`, `exitReason` (shared/opening.js); `manage` (server/strategy.js).

### 3. Conferma del primo quarto d'ora (motivo «nessuna conferma»)

- **Quando:** una volta sola, alla chiusura della candela da 15 minuti in cui è avvenuta l'entrata:
  - entrata tra 9:30 e 9:44 → controllo alle **9:45**;
  - entrata tra 9:45 e 9:59 → controllo alle **10:00**.
- **Cosa controlla:**
  - volume di quella candela da 15 minuti ≥ **1,5 volte** il normale (media delle stesse candele dei giorni prima);
  - **e** chiusura dalla parte giusta del **VWAP** della giornata: sopra per i long, sotto per gli short.
- **Se la conferma manca e il trade è in guadagno** alla chiusura della candela da 15 minuti: si chiude a quel prezzo.
- **Se la conferma manca ma il trade è in perdita: non si fa niente**, il trade resta aperto.
- **Ricerche fatte:** docs/nessuna-conferma-in-perdita.md, docs/nessuna-conferma-soglia-stretta.md, docs/nessuna-conferma-predizione.md. Chiudere in perdita non migliorava il risultato.
- **Codice:** `stepBar` (shared/engine.js).

### 4. Resistenza (motivo «resistenza»)

- **Quando:** a ogni chiusura di candela da 15 minuti dopo il primo quarto d'ora.
- **Regola:** se la candela ha toccato il livello più vicino (quello trovato all'entrata) ma ha chiuso prima di superarlo, e il trade è in guadagno, si chiude alla chiusura della candela.
- **Codice:** `stepBar`.

### 5. Trade fermi dopo 60 minuti (`stale`)

- **Quando:** un'ora dopo il quarto d'ora d'entrata, se il guadagno massimo non ha mai raggiunto 0,5 unità.
- **Cosa fa, secondo l'impostazione:**
  - «lascia correre» (**in uso**): niente;
  - «dimezza lo stop»: stop a 0,75 unità;
  - «chiudi se in perdita»: chiude se la chiusura della candela da 15 minuti non è in guadagno.
- **Codice:** `stepBar`.

### 6. «Metà subito» (spenta, `halfAt` = 0)

- **Come funziona:** al primo tocco di entrata + N unità chiude metà posizione a quel livello e porta lo stop al prezzo d'entrata.
- **Nel Reale:** chiude davvero metà sull'exchange (`closeHalfLive`) e sposta lo stop dell'exchange al prezzo d'entrata.
- **Codice:** `walk` (shared/opening.js), `manage` (server/strategy.js).

### 7. Altre uscite presenti ma spente

| Uscita | Cosa fa | Codice |
|---|---|---|
| «Nessun progresso» (`npMin`, `npUnits`) | dopo N minuti, se il guadagno massimo non ha raggiunto X unità, chiude | `stepBar` |
| Conferma volume dopo l'entrata (`volConfirm`) | nei primi N minuti: volume sotto il normale e prezzo tornato all'entrata → chiude | `stepBar` |

### 8. Liquidazione

- **Margine isolato:** se il prezzo arriva alla liquidazione prima dello stop, la posizione perde tutto il margine.
- **Prevenzione:** un trade con lo stop oltre il prezzo di liquidazione non si apre mai nel Reale.
  - Con leva 5x e stop a 1,5 unità non succede quasi mai.
- **Codice:** `liqPriceOf`, `stopPastLiq`, `walk`.

### 9. Freno di mercato (8%)

- **Quando scatta:** quando la perdita della giornata (trade chiusi + posizioni aperte) arriva all'8% del capitale di inizio giornata.
- **Cosa fa:** chiude tutte le posizioni della strategia di quel conto e blocca le nuove entrate fino a domani.
- **Quando si controlla:**
  - nel Reale, ogni minuto, sui prezzi letti;
  - nella Simulazione, alla chiusura di ogni minuto: si esce all'apertura della candela dopo.
- **Ricerca:** docs/freno-robustezza.md. Riduce il rischio solo a volte e non migliora il rendimento.
- **Codice:** `lossCheck` (shared/engine.js), `brakeCheck` (server/strategy.js).

### 10. Limiti di perdita

- **Giornaliera, 10%:** contano solo i trade chiusi. Superata, niente nuovi trade oggi; le posizioni aperte restano.
- **Totale, 30%:** sul capitale dedicato. Superata, la strategia si ferma (conto spento) finché non la riavvii; le posizioni aperte si gestiscono fino alla chiusura.
- **Codice:** `lossCheck`, `checkLimits` (server/capital.js), `accountGate`.

### 11. Chiusura di fine giornata (motivo «chiusura»)

- **Quando:** alle **15:59** (13:00 nei giorni di chiusura anticipata) si chiude tutto quello che è ancora aperto.
  - **Reale:** al prezzo del momento.
  - **Simulazione:** all'apertura della candela delle 15:59.
- **Codice:** `manage` (server/strategy.js), fine del giorno in `simulationSteps`.

## Reale e Simulazione: le differenze

| | Reale | Simulazione |
|---|---|---|
| Segnale | prezzi letti al secondo (controllo veloce) | percorso stimato dentro la candela da 1 minuto |
| Prezzo d'entrata | prezzo eseguito sull'exchange | soglia + slittamento misurato «dalla soglia» (Bitunix 0,180%, Bitget 0,613%) |
| Ordine dei segnali | chi supera per primo la soglia al secondo | minuto del segnale, poi ordine della lista |
| Stop loss | sull'exchange, istantaneo | al livello, o all'apertura se c'è un salto |
| Stop che segue, protezione, conferma, resistenza | l'app ogni minuto, sulla candela chiusa e sul prezzo attuale, poi ordine a mercato | dentro la candela, più lo slittamento misurato per tipo |
| Freno | prezzi letti nel controllo | chiusura del minuto, uscita all'apertura del minuto dopo |
| Costi | commissioni, funding e prezzi veri dell'exchange | commissione 0,06% per lato, slittamento misurato, funding stimato |

Lo stesso giorno il Reale e la Simulazione possono prendere titoli diversi. Il 30/11 su Bitget la Simulazione ha preso ASTS, AXTI, BMNR e MRNA; il Reale invece CYPH, DJT, SECZ e AVGO. Al secondo li ha visti rompere prima, e i 10 posti del giorno si sono riempiti in 30 secondi.

## Esempio completo: IREN long su Bitget, 30/11/2026

| Passo | Valore |
|---|---|
| Capitale dedicato | 62,40 USDT |
| Margine (10%) · leva | 6,24 USDT · 5x → posizione da 31,20 USDT |
| Unità di volatilità (preparazione) | 0,8634 |
| Apertura delle 9:30 | 13,679 |
| Soglia long (+1,25%) | 13,679 × 1,0125 = **13,850** |
| Spazio dal livello | livello più vicino sopra: massimo 5 giorni 16,00. Distanza 2,15 ≥ 1 × movimento fatto (0,171) → ok |
| Segnale | 9:30:28,156, prezzo letto 13,850 |
| Ordine inviato · eseguito | 9:30:28,962 · 9:30:30,013, prezzo **13,874** (slittamento dalla soglia +0,17%) |
| Quantità | 31,20 / 13,874 = 2,249 → arrotondata al passo di Bitget: **2,25** |
| Stop loss sull'exchange | 13,874 − 1,5 × 0,8634 = **12,579** |
| Prezzo di liquidazione | 11,39 (sotto lo stop: il trade si può aprire) |
| Punto migliore prima delle 9:45 | **15,419** (+1,79 unità) |
| Livello d'uscita in quel momento | stop che segue 15,419 − 0,8634 = 14,556; protezione 13,874 + 0,6 × 1,545 = **14,801** → vale 14,801 |
| 9:45, conferma del primo quarto d'ora | volume 0,73 × il normale (sotto 1,5) → **conferma mancata**; chiusura 15,409 in guadagno → **«nessuna conferma»: si chiude** |
| Uscita | prezzo letto 15,409 → eseguito **15,381** alle 9:45:36 (slittamento 0,18%) |
| Risultato | lordo (15,381 − 13,874) × 2,25 = 3,391; commissioni 0,039 → **netto +3,35 USDT** |

Senza la conferma mancata, il trade sarebbe rimasto aperto con il livello d'uscita a 14,801, che poi sarebbe salito con il prezzo.
