# Slittamento vero del Reale

Serve a tarare la Simulazione: quanto il Reale esegue peggio del prezzo del segnale, per tipo d'entrata e d'uscita e per exchange.

## Misura per tipo (come funziona oggi)

Codice: `server/slippage.js`, calcolo serale in `server/compare.js`. Prove: `node tests/slippage.test.mjs`.

- **Quando:** ogni sera, dopo il confronto serale, e almeno una volta al giorno.
- **Su quali trade:** gli ultimi 30 trade chiusi del Reale di ogni tipo, per exchange.
- **Dove si salva:** wt_meta `liveslip` (Bitunix) e `liveslip:bitget`.
- **Dove si vede:** nella pagina del Reale, sezione «Slittamento nel Reale», riquadro «Per tipo · per tarare la Simulazione».
- **Tipi:**
  - entrata veloce e entrata al minuto;
  - uscite a candela chiusa (nessuna conferma, resistenza, nessun progresso, volume in calo, fermo dopo 60 min);
  - stop che segue e protezione del guadagno;
  - chiusura delle 15:59;
  - freno di mercato.
- **Cosa si misura:**
  - Entrata: prezzo letto al segnale → prezzo eseguito sull'exchange.
  - Uscite: prezzo letto nel controllo che ha deciso l'uscita (`exchange.rec.exits[].readPx`) → prezzo eseguito.
  - Freno: una retta, costo = base + passo × posizione (0 = la prima chiusa; `rank` registrato a ogni chiusura).
  - Stop dell'exchange, liquidazioni e chiusure a mano non contano.
- **Valori:** costo in % del prezzo letto, positivo = peggio per te. Una media a favore conta 0. Con meno di 5 trade di un tipo resta il valore predefinito 0,05%, e si vede quanti trade ci sono.

La Simulazione li usa al posto dello slittamento fisso, con l'interruttore «Slittamento misurato nel Reale X» acceso di default:

- entrata = entrata veloce **dalla soglia del segnale** (`in_soglia`, rilevazione + esecuzione: 0,180% Bitunix, 0,613% Bitget al 30/11), perché la Simulazione entra alla soglia; con meno di 5 trade, entrata dal prezzo letto;
- uscite secondo il motivo (candela, segue per stop e stop che segue, chiusura);
- freno = base + passo × posizione.

Verifica sugli stessi giorni del Reale: Bitget +12,43 simulati contro +12,40 veri; Bitunix +11,95 contro +15,31 (un po' prudente). Slittamento per titolo, impatto della dimensione degli ordini e capitale più alto: docs/capitale-e-liquidita.md.

Su Bitget le uscite si misurano dal 30/11/2026, quando è stato corretto lo storico delle posizioni (campo `ctime`) e ricalcolati i trade passati (docs/regole-strategia.md).

Fino al 30 novembre 2026 questi valori servivano anche ai prezzi della Prova, che ora non c'è più. Le misure qui sotto sono il referto da cui la misura è nata.

## 1. Referto: perché il Reale non ha chiuso BE alle 9:45 (11 novembre)

**Causa: il prezzo d'entrata eseguito.** Dati della candela, orario del controllo e preparazione non c'entrano.

La regola «nessuna conferma» (in `stepBar`, `shared/engine.js`) si valuta una volta, alla chiusura della candela da 15 minuti dell'entrata. Il volume deve essere almeno 1,5 volte il normale e il prezzo dalla parte giusta del VWAP. Se manca la conferma, **si chiude solo se il trade è in guadagno** in quel momento. Altrimenti la posizione resta aperta e la regola non si ricontrolla più (`confirmed` diventa vero comunque).

BE, long, chiusura della candela 9:30–9:44 = **203,57**:

| | Entrata | 203,57 rispetto all'entrata | Decisione |
|---|---|---|---|
| Prova | 203,44 (prezzo letto dal controllo veloce) | +0,06% → in guadagno | chiude alle 9:45 per «nessuna conferma» |
| Simulazione | 203,46 (soglia 203,36 + slittamento 0,05%) | +0,05% → in guadagno | chiude alle 9:45 per «nessuna conferma» |
| Reale | **203,61** (eseguito su Bitunix) | **−0,02% → non in guadagno** | resta aperta; esce alle 11:45 per «resistenza» (massimo 5 giorni 214,36), eseguita a 214,50 |

Tutto il resto era uguale:
- **Conferma:** stessa per tutti e due, volume 0,83 volte il normale (sotto 1,5), quindi conferma mancata. Lo stesso valore `volx` = 0,8256 nel Reale e in Prova dice che hanno visto le stesse candele. La conferma mancava anche per il VWAP (203,57 sotto 203,76).
- **Controllo:** stesso giro. Le due posizioni sono state controllate insieme nel controllo delle 9:45 (Prova chiusa alle 9:45:33).
- **Livelli:** stessa preparazione e stesso livello (massimo 5 giorni 214,36).

**Cosa ha fatto la differenza.** Il segnale è scattato alle 9:30:08,3 a 203,44, l'ordine è partito alle 9:30:09,2 ed è stato eseguito a 203,61: +0,08% rispetto al prezzo letto. Bastavano 4 centesimi sotto l'entrata vera perché la regola non si applicasse. È andata bene (+5,2% invece di circa 0%), ma per caso: con un'esecuzione 0,05% migliore il Reale avrebbe chiuso come gli altri.

**Cosa ne segue:**
- Non è un errore del motore: il Reale ha applicato la regola scritta.
- La regola però è sul filo per i trade che alle 9:45 sono vicini al prezzo d'entrata. Lì lo slittamento d'entrata decide se il trade si chiude o resta aperto per ore. Lo stesso vale per le altre regole con «solo se in guadagno»: «resistenza» e la conferma del volume dopo l'entrata.
- La Simulazione e la Prova non possono riprodurre questi casi, perché entrano a un prezzo diverso da quello vero.
- Il confronto serale lo segnala ogni volta: stesso trade, motivo d'uscita diverso (`sameReason: false`). Con più giorni si potrà contare quanto spesso succede.

## 2. Prime misure (Reale, 26 trade, 9–11 novembre)

Slittamento in % del prezzo, negativo = peggio per te.

**Entrata**

| | Reale | Prova oggi |
|---|---|---|
| Entrata veloce, soglia → eseguito | −0,12% (24 trade) | −0,09% (soglia → prezzo letto) |
| di cui soglia → prezzo letto (rilevazione) | −0,11% | uguale |
| di cui prezzo letto → eseguito | −0,01% in media, ma fino a −0,08% (BE) | 0 |
| Dal segnale all'invio dell'ordine | 1,3 s | 0 |

**Uscite** (livello del motore → prezzo eseguito vero, ritardo dalla chiusura della candela che le decide)

| Uscita | Reale: slittamento | Ritardo | Prova oggi |
|---|---|---|---|
| Stop su Bitunix | +0,01% (3) | istantaneo | al livello: va bene |
| Uscite a candela chiusa dell'app (nessuna conferma, resistenza, nessun progresso…) | −0,13% (9) | ~40 s | alla chiusura della candela |
| Stop che segue e protezione del guadagno (app) | −0,10% (6) | ~17 s | al livello |
| Chiusura delle 15:59 | −0,14% (1) | ~14 s | al prezzo letto |
| Freno di mercato | −0,33% per posizione (7) | 7 posizioni chiuse una dopo l'altra in 10 s | al prezzo letto, tutte insieme |

Sugli stessi trade con lo stesso motivo d'uscita, il Reale esce peggio della Prova:
- di 0,12 punti nelle uscite a candela chiusa;
- di 0,14 punti nello stop che segue.

Nel freno del 10 novembre la differenza è −0,85 punti. Ma lì la Prova è scattata un minuto prima del Reale (9:54:21 contro 9:55:41, con posizioni e capitale diversi) e il mercato si muoveva contro. Quindi è solo in parte esecuzione: quella misurata, livello → eseguito, è −0,33%.

**Da dove viene il ritardo:**
- Il controllo ogni minuto parte in media **17 s dopo l'inizio del minuto**: avvio da cron-job.org più le candele delle posizioni aperte.
- Le uscite partono circa 2,5 s dopo l'avvio.
- Nel freno ogni chiusura su Bitunix aspetta la precedente, compreso lo storico della posizione: in media 1,5 s per posizione.

## 3. Tempi

**Tempi da guardare:**
- Nel Reale passano 1,3 s dal segnale all'ordine, per i controlli prima dell'ordine.
- Il controllo ogni minuto parte 17 s dopo l'inizio del minuto.

Accorciare questi due tempi ridurrebbe lo slittamento vero del Reale.
