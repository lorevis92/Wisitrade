# Entrate in parallelo del controllo veloce

In vigore dal 2/12/2026. Nasce dall'analisi in docs/slittamento-entrata.md: all'apertura il controllo veloce smetteva di leggere i prezzi mentre mandava gli ordini uno dopo l'altro. Su Bitget ogni ordine richiede circa 3 secondi di verifiche, quindi tra due letture passavano in media 6 secondi.

**Nessuna regola della strategia cambia:** entrate, uscite, soglie, stop, conferme, scelta tra segnali e dimensione dei trade restano uguali. Cambia solo quando partono gli ordini.

## Cosa è cambiato

### Controllo veloce (`server/fast.js`)

- **La lettura dei prezzi non si ferma più.** A ogni giro (circa 1 al secondo) i segnali nuovi fanno partire subito il loro ordine, senza aspettare che finisca. Il giro dopo legge di nuovo i prezzi mentre gli ordini sono ancora in volo.
- **Gli ordini di titoli diversi partono in parallelo,** anche su Bitunix e Bitget insieme. L'ordine di priorità tra segnali dello stesso giro resta quello di prima (`fastRank`): decide chi prende i posti liberi.
- **Mai due ordini sullo stesso titolo o sullo stesso segnale:**
  - un titolo con un ordine in volo non riparte (`inflight`, per conto e titolo);
  - un titolo già tentato in questa chiamata non si ritenta (`tried`), come prima;
  - resta la prenotazione nel database (`claim:<conto>:<giorno>:<titolo>`, chiave primaria). Vale anche quando la funzione viene richiamata mentre un ordine è in volo o quando due chiamate girano insieme.
- **Fine della chiamata:** si aspettano gli ordini ancora in volo, poi si salvano scarti e notifiche e si rilascia il blocco `fast:lock`. Il controllo ogni minuto non apre trade finché il blocco c'è, come prima.

### Posti e margine (`openSignal` in `server/strategy.js`)

Valgono per il controllo veloce e per il controllo ogni minuto.

- **Prenotazione senza attese in mezzo.** Il controllo dei posti liberi e del saldo libero e la prenotazione avvengono nello stesso istante, senza nessuna chiamata in mezzo. Così due ordini in parallelo non possono prendere lo stesso posto né lo stesso margine.
- **Posti:**
  - si contano le posizioni di oggi più gli ordini in volo o aperti in questo giro;
  - con il massimo raggiunto da posizioni vere, il titolo è scartato per «limite posizioni al giorno», come prima;
  - se il posto è tenuto da un ordine ancora in volo, il segnale **aspetta il giro dopo**. Se quell'ordine fallisce, il posto si libera e il segnale successivo entra, come succedeva con gli ordini in fila.
- **Margine:**
  - il saldo libero letto dall'exchange si riduce del margine degli ordini aperti e di quelli in volo;
  - se il margine non ci sta neanche senza gli ordini in volo: scartato per «saldo disponibile insufficiente», come prima;
  - se non ci sta solo per un ordine in volo: aspetta il giro dopo.
  - Prima, nello stesso giro, ogni trade veniva confrontato da solo con il saldo letto all'inizio. Ora gli ordini dello stesso giro si sommano. È una protezione più stretta, non più larga.
- **Letture comuni a più ordini:** saldo dell'exchange e posizioni della strategia si leggono una volta sola anche con più ordini insieme.
- **Scarti e registro dei segnali:** si salvano uno dopo l'altro, così non si perde uno scarto che arriva durante un salvataggio.

### Tutto il resto è come prima, per ogni ordine

- segnale non vecchio (al massimo 2 minuti);
- saldo libero;
- leva massima dell'exchange;
- stop oltre la liquidazione (prima e dopo l'esecuzione);
- **Bitunix:** margine isolato e leva impostati e verificati prima dell'ordine;
- **Bitget:** one-way, margine isolato e leva impostati e verificati prima dell'ordine;
- stop dentro l'ordine e verificato dopo;
- posizioni manuali mai toccate;
- titoli rifiutati esclusi per 7 giorni;
- ordine fallito o incerto: stessa gestione di prima, nessun ordine fantasma e nessuna posizione senza stop.

**Verifiche di tutto il conto:** one-way, margine isolato e leva **restano per ogni ordine** e non si riusano tra ordini. Il guadagno viene già dal parallelo, e riusarle avrebbe indebolito la verifica proprio quando cambia qualcosa sul conto. Margine isolato e leva restano anche preparati alle 9:05 (`presetLive`), come prima.

### Limite di richieste

- **Bitunix:** ha un solo limite (8 richieste al secondo) per prezzi e chiamate firmate. Ora la lettura dei prezzi ha un posto riservato (9 al secondo in tutto, sempre sotto i 10 di Bitunix), così non resta mai in coda dietro gli ordini. Gli ordini in parallelo si mettono in coda tra loro nel limite di 8.
- **Bitget:** limiti già separati per prezzi (15/s) e conto/ordini (8/s), invariati.

## Correzione del 3/12: il limite di posizioni non dipende più dal saldo

**Difetto** (trovato il 3/12, docs/reale-vs-simulazione.md sezione 5). Lo stato del giorno si ricarica ogni 10 secondi. Una lettura partita mentre un ordine era in volo poteva arrivare dopo che quell'ordine aveva salvato la posizione. Per qualche secondo il conto dei posti in `openSignal` era più basso del vero e si potevano aprire più posizioni del massimo.

Il 2/12 su Bitget l'ha fermato solo il controllo del saldo libero: 8 titoli scartati per «saldo insufficiente» invece che per «limite posizioni».

**Correzione:**
1. **Ricarico dello stato (`server/fast.js`, `mergePos`):** le posizioni già conosciute che la lettura nuova non contiene restano. Così una lettura vecchia non toglie mai una posizione, e il conto dei posti è sempre almeno quello vero.
2. **Posti pieni:** quando le posizioni del giorno più quelle aperte nella chiamata raggiungono il massimo, il controllo veloce scarta il segnale da solo («limite posizioni al giorno»), senza passare da `openSignal`.
3. **Ultima barriera prima di ogni ordine (`openSignal`, `strategySymbols`), con qualunque saldo:**
   - prima di inviare si leggono le posizioni della strategia **fuori dalla memoria**: quelle del giorno salvate nel database, più quelle aperte sull'exchange sui titoli prenotati oggi da quel conto (anche appena eseguite e non ancora salvate);
   - si aggiungono gli altri ordini in volo;
   - con le posizioni vere già al massimo: scartato per «limite posizioni al giorno»;
   - con il posto tenuto solo da un ordine in volo: rimandato al giro dopo, togliendo la prenotazione del titolo, perché l'ordine non è partito;
   - se la lettura non riesce l'ordine non parte e si riprova al giro dopo.
   - Costa una lettura delle posizioni sull'exchange e due letture del database in parallelo, circa 0,3 secondi per ordine.

**Prove** (`tests/parallel.test.mjs`):
- lettura dello stato lenta che arriva dopo il salvataggio di un ordine, con massimo 3 e 5 segnali: al massimo 3 posizioni. Vale anche con capitale dedicato 100 e margine 5%, molto sotto il saldo di 1000;
- l'ultima barriera da sola, con la memoria vuota: le posizioni nel database e sull'exchange bloccano l'ordine oltre il massimo.
- Con il codice di prima la prova della lettura lenta apre 5 posizioni. Con solo la barriera, o solo la correzione del controllo veloce, ne apre al massimo 3.

**Come tornare indietro:** `git revert` del commit di questa correzione. Non serve e non è consigliato: senza la correzione torna il difetto.

## Misura prima e dopo

**Per ogni entrata veloce,** in `wt_positions.exchange.timing`:

| Campo | Contenuto | Novità |
|---|---|---|
| `signalAt` | ora della lettura che ha visto il segnale | già prima |
| `sigPx` | prezzo letto | già prima |
| `level` | soglia | già prima |
| `orderAt` | invio dell'ordine | già prima |
| `fillAt` | riempimento | già prima |
| `prevAt` | ora della lettura precedente: il superamento della soglia è tra `prevAt` e `signalAt` | nuovo |
| `prevPx` | prezzo della lettura precedente | nuovo |
| `pollGapMs` | intervallo tra le due letture | nuovo |
| `inflight` | ordini già in volo sullo stesso exchange quando è partito questo | nuovo |

**Per ogni chiamata del controllo veloce,** in `fast:runs:<giorno>`: `gaps` con il numero di letture nella finestra d'entrata, la mediana, il 90° percentile, il massimo e quante superano 2 e 5 secondi.

**Confronto:**
- `node scripts/misura-entrate.mjs` aggiorna la sezione «Misura dopo gli ordini in parallelo» in fondo a docs/slittamento-entrata.md (tra i segni `misura:inizio` e `misura:fine`), senza toccare il resto del documento.
- Per ogni exchange, prima e dopo il 2/12: costo dalla soglia, soglia → letto, letto → eseguito, tempi tra le letture, dalla lettura all'invio e dall'invio al riempimento.
- I numeri «prima» coincidono con quelli dell'analisi.

## Prove

`node tests/parallel.test.mjs`: percorso completo nel Reale con le funzioni vere, un Bitunix finto e un database finto.

- 6 segnali nello stesso istante con massimo 3 posizioni: esattamente 3 ordini, partiti insieme; gli altri scartati per il limite.
- Ordine lento (5 s): la lettura dei prezzi continua a circa 1 secondo; tempi registrati nell'entrata.
- Segnale che arriva mentre un altro ordine è in volo: parte subito.
- Ordine rifiutato dall'exchange: nessuna posizione, titolo scartato. Il posto si libera e il segnale successivo, che aspettava, entra.
- Saldo libero per 2 margini (una posizione manuale tiene il resto) e 5 segnali insieme: si aprono solo 2 trade e la posizione manuale resta intatta.
- Stessa funzione richiamata due volte insieme: un solo ordine per titolo, una sola prenotazione.

Restano valide tutte le prove di prima: `tests/fast.test.mjs`, `tests/live.test.mjs`, `tests/exchanges.test.mjs`, `tests/sizing.test.mjs`, `tests/operable.test.mjs`. Nessun ordine vero durante lo sviluppo.

## Come tornare indietro

**Commit precedente:** `5ac4f3b` (solo l'analisi dello slittamento d'entrata).

Per annullare solo questa modifica, mantenendo quello che viene dopo:

```
git revert <commit di questa modifica>
git push
```

Il deploy su Vercel parte da solo. Senza revert, si possono rimettere i file di prima con:

```
git checkout 5ac4f3b -- server/fast.js server/strategy.js server/bitunix.js
```

Le prove `tests/parallel.test.mjs` vanno tolte insieme, perché richiedono gli ordini in parallelo.

I dati in più (`prevAt`, `prevPx`, `pollGapMs`, `inflight`, `gaps`) sono solo registrazione e non servono per tornare indietro.
