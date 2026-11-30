# Regole della strategia: confronto Reale · Simulazione (30/11/2026)

Confronto parametro per parametro tra Reale Bitunix, Reale Bitget e Simulazione, in vista del congelamento delle regole. Nel Reale resterebbero solo tre scelte:

- capitale iniziale;
- numero massimo N di posizioni contemporanee (margine per trade = capitale / N);
- titoli attivi.

**Solo analisi: l'app non è cambiata.**

## Fonti

- **Codice:** valori di partenza `STRATEGY_DEFAULTS` in `shared/opening.js` e regole fisse di `shared/engine.js`.
- **Database** (letto il 30/11, solo lettura):
  - impostazioni dei conti `live` e `live:bitget` (`wt_accounts.settings`);
  - impostazioni salvate con un nome (`wt_presets`, 4);
  - configurazione attiva (`active:live`, `active:live:bitget`);
  - impostazioni registrate ogni mattina alle 9:25 (`dayset:live:*`, `dayset:live:bitget:*`).
- **Simulazione:** le sue impostazioni stanno solo nel browser (`simSettings`, `simSettings:bitget`), che da qui non si può leggere. Senza nulla di salvato la Simulazione parte dai valori di `STRATEGY_DEFAULTS`: sono quelli della colonna «Simulazione».
  - Se nel browser hai impostazioni diverse, valgono quelle.
  - Le due Simulazioni (Bitunix e Bitget) partono dagli stessi valori.

**Impostazioni registrate ogni mattina.** Sono identiche ogni giorno dal 12/11 per Bitunix e dal 18/11 per Bitget: il Reale non è cambiato in questo periodo.

**Configurazione attiva.**
- Bitunix: «Attuale · originali + nuovi (modificata)», partita dall'impostazione salvata n. 4 e poi cambiata l'8/11.
- Bitget: «default dell'app (modificata)», del 18/11.

## Tabella dei parametri

Legenda: **=** uguale nei tre contesti · **≠** diverso (vedi la colonna «Differenza»).

### Entrata

| Parametro | Reale Bitunix | Reale Bitget | Simulazione (Bitunix e Bitget) | | Differenza |
|---|---|---|---|---|---|
| Tipo di entrata | controllo veloce: prezzi al secondo dalle 9:29:30, entra appena il prezzo supera la soglia; poi controllo al minuto | uguale | candele da 1 minuto chiuse: entra alla soglia, più lo slittamento impostato | ≠ | voluta: è la differenza tra vivo e storico. Lo slittamento misurato serve a colmarla (vedi Costi) |
| Soglia (`movePct`) | 1 → entra a 1,25 × movimento | 1 | 1 | = | |
| Finestra d'entrata (`entryWin`) | 30 min | 30 | 30 | = | |
| Ritardo d'entrata (`entryDelay`) | 0 *(non salvato: vale quello del codice)* | 0 | 0 | = | residuo: nel Reale Bitunix il valore non è salvato. Oggi coincide, ma cambierebbe da solo se cambiasse il valore nel codice |
| Spazio dal livello (`room`) | 1 (almeno tutto il movimento) | 1 | 1 | = | |
| Filtro volume all'entrata (`volIn`) | 0 *(non salvato)* | 0 | 0 | = | residuo, come sopra |
| Scelta tra segnali dello stesso minuto (`pick`) | ordine della lista | uguale | uguale | = | |
| Indice di attività (`idxMode`) | spento (soglia 50, posizioni 2 inattive) | spento | spento | = | il Reale calcola l'indice sulle candele di Bitunix anche per Bitget; con l'indice spento non conta |

### Uscite e stop

| Parametro | Reale Bitunix | Reale Bitget | Simulazione | | Differenza |
|---|---|---|---|---|---|
| Stop loss (`sl`) | 1,5 unità | 1,5 | 1,5 | = | |
| Stop che segue (`trail`) | 1 | 1 | 1 | = | |
| Protezione guadagno (`giveback`) | 40% | 40% | 40% | = | |
| «Nessuna conferma» (volume e VWAP al primo quarto d'ora) | sempre attiva, è nel motore | uguale | uguale | = | non è un'impostazione |
| Resistenza (livello non superato) | sempre attiva | uguale | uguale | = | non è un'impostazione |
| Trade fermi dopo 60 min (`stale`) | lascia correre | uguale | uguale | = | |
| «Nessun progresso» (`npMin`) | spenta | spenta | spenta | = | |
| «Metà subito» (`halfAt`) | spenta | spenta | spenta | = | |
| Conferma volume dopo l'entrata (`volConfirm`) | spenta *(non salvata)* | spenta | spenta | = | residuo, come `entryDelay` |
| Chiusura di fine giornata | 15:59 | 15:59 | 15:59 | = | |
| Stop sull'exchange | dentro l'ordine, verificato ogni minuto | uguale, più modalità one-way | stop simulato sulle candele | ≠ | voluta |

### Rischio, capitale e limiti

| Parametro | Reale Bitunix | Reale Bitget | Simulazione | | Differenza |
|---|---|---|---|---|---|
| Leva | 5x | 5x | 5x | = | il Reale non supera la leva massima dell'exchange per titolo (Bitget: per titolo); la Simulazione usa i limiti dell'exchange simulato |
| Margine per trade (`marginPct`) | 10% del capitale | 10% | 10% | = | |
| Posizioni (`maxPos`) | 10 **al giorno** | 10 al giorno | 10 al giorno | = | **attenzione:** oggi è un limite di trade aperti nel giorno, non di posizioni contemporanee |
| Modalità capitale | dedicato | dedicato | % del saldo (100%) | ≠ | voluta: il Reale lavora sul capitale dedicato, la Simulazione sul saldo simulato. Dal 25/11 entrambi danno a ogni trade la stessa dimensione |
| Capitale | dedicato 50 USDT di partenza (oggi 57,91) | dedicato 50 (oggi 64,63) | capitale iniziale della pagina (300 se non cambiato) | ≠ | voluta |
| Perdita massima giornaliera | 10% | 10% | 10% | = | |
| Perdita massima totale | 30% | 30% | 30% | = | |
| **Freno di mercato (`brakePct`)** | **8%** | **8%** | **spento (0)** | **≠** | **residuo da sistemare:** la Simulazione non prova il freno che il Reale usa. Anche l'impostazione salvata n. 4, da cui viene il Reale, lo ha spento |
| Blocco stop oltre la liquidazione | sempre | sempre | attivo (`liqGuard`) | = | |

### Titoli

| | Reale Bitunix | Reale Bitget | Simulazione | | Differenza |
|---|---|---|---|---|---|
| Titoli scelti | 115 (32 originali + 83 nuovi) | 114 (gli stessi senza DIS) | 34 originali (compresi MA e BA, che su Bitunix non ci sono) | ≠ | voluta tra i due Reali: DIS non ha il perpetuo su Bitget. **Residuo** per la Simulazione, che parte da una lista diversa da quella del Reale |
| Titoli usati davvero (operabili) | 32 | 110–111 | tutti i 34, perché «Solo titoli operabili» è spento | ≠ | voluta per l'exchange, perché le liste degli operabili sono diverse. **Residuo** per la Simulazione, che usa anche titoli che il Reale non può comprare |

### Costi (solo Simulazione; nel Reale sono quelli veri)

| Parametro | Reale Bitunix (misurato) | Reale Bitget (misurato) | Simulazione | Differenza |
|---|---|---|---|---|
| Commissione per lato | 0,050% (media vera su 136 trade) | 0,060%, ma **teorica**: vedi «Errore trovato» | 0,06% | Bitunix: la Simulazione è un po' prudente, va bene. Bitget: non misurabile finché non si corregge l'errore |
| Slittamento in entrata (veloce) | 0,076% (30 trade) | **0,221%** (30 trade) | 0,05% per lato | **residuo:** la Simulazione è ottimista, molto su Bitget |
| Slittamento uscite a candela chiusa | 0,076% (30) | non misurato | 0,05% | come sopra |
| Slittamento stop che segue | 0,000% (30) | non misurato | 0,05% | |
| Slittamento chiusura 15:59 | 0,026% (7) | non misurato | 0,05% | |
| Slittamento freno | 0,22% + 0,037% per posizione (7) | non misurato | 0,05% | |
| Funding | quasi 0 (si chiude in giornata) | 0 | 0,01% per periodo | prudente, va bene |
| Margine di mantenimento / liquidazione | quelli dell'exchange | quelli dell'exchange | quelli dell'exchange simulato (`mmr` 1% e `liqFee` 0,1% solo se mancano) | voluta |

### Impostazioni salvate con un nome (non in uso)

| | «Attuale · originali + nuovi» (n. 4, base del Reale Bitunix) | «Ottimizzata A / B / C · nov 26» |
|---|---|---|
| Posizioni al giorno | **8** (il Reale ne ha 10) | 2 |
| Freno, limiti di perdita | **spenti** (il Reale: 8%, 10%, 30%) | freno spento, 10% / 30% |
| Stop, stop che segue, protezione | come il Reale | stop 2; stop che segue 1,5 (A, B) o 2,75 (C); protezione spenta |
| Finestra d'entrata | 30 | 10 (A), 5 (B, C) |
| Metà subito, nessun progresso | spente | metà a +1,25; nessun progresso a 90 min (A, C) |
| Spazio dal livello, trade fermi | come il Reale | 0,75; chiudi se in perdita |

Sono residui degli esperimenti di novembre. Il Reale ha preso la n. 4 e l'ha modificata. Con le regole congelate si possono togliere, o tenere solo come riferimento storico.

## Errore trovato: Bitget non registra le uscite vere

In tutti i 70 trade chiusi del Reale Bitget mancano tre dati che dovrebbero arrivare dall'exchange:

- il prezzo d'uscita vero (`exchange.slip.fillOut`);
- le commissioni vere;
- il funding.

Perché succede (verificato con una lettura dello storico Bitget):

- `positionHistory` in `server/exchanges/bitget.js` riconosce la posizione chiusa confrontando il campo `cTime`;
- l'API di Bitget (`history-position`) lo chiama `ctime`, in minuscolo;
- il confronto quindi non trova mai la posizione e restituisce `null`.

Conseguenze:

- risultato dei trade e capitale dedicato di Bitget sono calcolati sul prezzo letto dall'app e sulla commissione teorica dello 0,06%, non sui dati veri;
- lo slittamento in uscita di Bitget non si misura;
- il confronto serale non ha le uscite vere di Bitget.

La correzione è piccola: leggere `ctime` oltre a `cTime`, poi far ricalcolare i trade passati. **Non l'ho fatta**, perché qui non si doveva cambiare il comportamento.

## Segnali, posizioni contemporanee e capitale fermo

### Come sono contati

- **Reale, trade:** posizioni aperte davvero (`wt_positions`).
- **Reale, segnali validi:** titoli aperti più titoli scartati solo per «limite posizioni al giorno». Sono i segnali che le regole avrebbero aperto senza il limite di 10. Non contano gli scarti per regole come lo spazio dal livello o lo stop oltre la liquidazione. Il registro dei segnali c'è dal 12/11.
- **Simulazione:** motore della Simulazione sull'archivio di ogni exchange, con le regole del Reale e i suoi titoli operabili (32 su Bitunix, 111 su Bitget).
  - Due versioni: con i limiti del Reale (10 al giorno, freno 8%) e senza limiti (tutti i segnali).
  - Periodo: 27/10 – 27/11 (23 giorni di borsa).

Con le regole del Reale la Simulazione apre 10 trade ogni giorno su tutti e due gli exchange, come il Reale. Senza limiti conta gli stessi segnali validi del Reale: Bitunix 17,1 contro 17,4 al giorno, Bitget 59 contro 64.

### Segnali al giorno

| | Media | Min | Max | Picco di posizioni aperte insieme |
|---|---:|---:|---:|---|
| Reale Bitunix: trade aperti (14 giorni dal 9/11) | 9,7 | 6 | 10 | 9,4 di media, massimo 10 (fermato dal limite di 10 al giorno) |
| Reale Bitunix: segnali validi (11 giorni) | 17,4 | 13 | 23 | — |
| Simulazione Bitunix: tutti i segnali (23 giorni) | 16,4 | 9 | 23 | 13,2 di media, **massimo 18** |
| Reale Bitget: trade aperti (7 giorni dal 18/11) | 10 | 10 | 10 | 10 ogni giorno |
| Reale Bitget: segnali validi (7 giorni) | 64,0 | 44 | 76 | — |
| Simulazione Bitget: tutti i segnali (23 giorni) | 58,9 | 44 | 78 | 45,2 di media, **massimo 62** |

Giorno per giorno, dal primo giorno del Reale:

**Bitunix**

| Giorno | Reale: trade | Reale: segnali validi | Reale: picco aperte | Simulazione: segnali | Simulazione: picco aperte |
|---|---:|---:|---:|---:|---:|
| 09/11 | 6 | — | 5 | 17 | 14 |
| 10/11 | 10 | — | 9 | 16 | 13 |
| 11/11 | 10 | — | 10 | 17 | 16 |
| 12/11 | 10 | 15 | 10 | 16 | 13 |
| 13/11 | 10 | 13 | 9 | 13 | 9 |
| 16/11 | 10 | 18 | 10 | 18 | 17 |
| 17/11 | 10 | 13 | 10 | 12 | 10 |
| 18/11 | 10 | 15 | 10 | 13 | 12 |
| 19/11 | 10 | 20 | 8 | 20 | 13 |
| 20/11 | 10 | 22 | 10 | 23 | 16 |
| 23/11 | 10 | 23 | 10 | 23 | 18 |
| 24/11 | 10 | 18 | 10 | 17 | 13 |
| 25/11 | 10 | 19 | 10 | 20 | 18 |
| 27/11 | 10 | 15 | 10 | 15 | 15 |

**Bitget**

| Giorno | Reale: trade | Reale: segnali validi | Reale: picco aperte | Simulazione: segnali | Simulazione: picco aperte |
|---|---:|---:|---:|---:|---:|
| 18/11 | 10 | 44 | 10 | 44 | 34 |
| 19/11 | 10 | 53 | 10 | 54 | 37 |
| 20/11 | 10 | 76 | 10 | 78 | 62 |
| 23/11 | 10 | 73 | 10 | 78 | 57 |
| 24/11 | 10 | 71 | 10 | 69 | 57 |
| 25/11 | 10 | 69 | 10 | 70 | 61 |
| 27/11 | 10 | 62 | 10 | 62 | 53 |

### Durata dei trade (Reale)

- Bitunix: mediana 15 minuti, metà dei trade tra 10 e 60 minuti; 33 su 136 oltre l'ora, 8 fino alla chiusura.
- Bitget: mediana 15 minuti, metà tra 13 e 56 minuti; 18 su 70 oltre l'ora, 8 fino alla chiusura.

### Capitale fermo con N posizioni contemporanee

Regola ipotizzata:

- margine per trade = capitale / N;
- al massimo N posizioni aperte insieme;
- i segnali che arrivano con N posizioni già aperte si saltano;
- un posto che si libera si può riusare solo dentro la finestra d'entrata.

«Fermo» = quota media del capitale non impegnata in posizioni:

- su tutta la seduta (9:30–16:00);
- nella prima ora (9:30–10:30), dove si concentrano i trade.

Si contano le posizioni aperte nel tempo, minuto per minuto.

**Simulazione, tutti i segnali (23 giorni, 27/10 – 27/11)**

| N | Bitunix: fermo nella seduta | Bitunix: fermo nella prima ora | Bitunix: segnali saltati al giorno | Bitget: fermo nella seduta | Bitget: fermo nella prima ora | Bitget: segnali saltati al giorno |
|---:|---:|---:|---:|---:|---:|---:|
| 5 | 79% | 43% | 8,7 | 73% | 35% | 45,7 |
| 8 | 78% | 46% | 5,3 | 75% | 39% | 40,6 |
| 10 | 79% | 48% | 3,6 | 76% | 41% | 38,0 |
| 15 | 82% | 56% | 0,6 | 77% | 43% | 32,2 |
| 20 | 86% | 65% | 0,0 | 75% | 43% | 26,6 |

**Al picco del giorno:**

- **Bitunix:** tutti gli N posti sono pieni
  - con N = 5: in tutti i 23 giorni;
  - con N = 10: in 19 giorni;
  - con N = 15: in 9 giorni;
  - con N = 20: mai (si arriva a 18).
- **Bitget:** tutti i posti sono pieni ogni giorno anche con N = 20.

**Reale (trade veri, già limitati a 10 al giorno):** fermo nella seduta 83–87% su Bitunix e 81–86% su Bitget con N tra 5 e 10. Con N = 15 il capitale fermo sale al 91% su Bitunix e all'87% su Bitget, con N = 20 al 93% e al 91%. Sono valori sopra quelli della Simulazione: il limite attuale di 10 trade al giorno taglia i segnali che riempirebbero i posti.

### Cosa dicono i numeri

1. **"Sempre tutto allocato" non è possibile con questa strategia.**
   - Si entra solo nei primi 30 minuti e metà dei trade dura meno di 15 minuti.
   - Dopo le 10:00 i posti che si liberano restano vuoti fino a domani.
   - Qualunque N si scelga, nella seduta resta fermo circa il 75–85% del capitale.
   - Anche nella prima ora resta fermo il 35–65%.
   - Con margine = capitale / N, il capitale è tutto impegnato solo al picco, nei minuti subito dopo l'apertura.
2. **N decide quanti segnali si prendono, non quanto capitale lavora.**
   - Su Bitunix i segnali validi sono circa 17 al giorno, con un picco di 13 posizioni insieme (massimo 18).
     - Con N = 10 se ne saltano in media 3,6 al giorno.
     - Con N = 15 quasi nessuno (0,6).
     - Ma un N più alto vuol dire margine più piccolo per ogni trade.
   - Su Bitget i segnali sono 45–78 al giorno, con picchi di 30–62 posizioni insieme: qualunque N ragionevole lascia fuori la maggior parte dei segnali.
     - Conta molto quali si prendono: oggi l'ordine della lista dei titoli.
3. **Passare da "10 al giorno" a "N insieme" cambia la strategia.**
   - Oggi il Reale apre al massimo 10 trade al giorno.
   - Con N contemporanee, quando una posizione si chiude entro le 10:00 se ne apre un'altra: su Bitunix si passerebbe da 10 a circa 13–17 trade al giorno, su Bitget anche di più.
   - Prima di congelare conviene simulare la nuova regola, che oggi il motore non ha.

## Residui da sistemare prima di congelare le regole

1. **Uscite di Bitget non registrate** (errore `ctime`): da correggere per primo, perché falsa risultato, capitale dedicato e slittamento di Bitget.
2. **Freno di mercato:** 8% nel Reale, spento nella Simulazione e nell'impostazione salvata di partenza. Va deciso un valore unico. Nei test (docs/freno-robustezza.md) il freno riduce il rischio ma non migliora il rendimento in modo stabile.
3. **Slittamento della Simulazione:** è 0,05% fisso, mentre il misurato nel Reale è 0,076% in entrata su Bitunix e 0,22% su Bitget. Con le regole congelate conviene usare nella Simulazione lo slittamento misurato di ogni exchange (docs/slittamento-reale.md).
4. **Titoli della Simulazione:** partono dai 34 originali (compresi MA e BA) con «Solo titoli operabili» spento. Per confrontarsi con il Reale dovrebbero essere i titoli attivi del Reale di quell'exchange, solo quelli operabili.
5. **Valori non salvati nel Reale Bitunix** (`entryDelay`, `volIn`, `volConfirm`, `onlyBitunix`): oggi seguono il codice. Congelando, vanno fissati.
6. **`maxPos` = posizioni al giorno**, non contemporanee: la nuova regola va aggiunta al motore (Simulazione e Reale insieme, in `shared/engine.js`) e provata prima nella Simulazione.
7. **Impostazioni salvate A/B/C e n. 4:** non sono in uso e sono diverse dal Reale. Da togliere o tenere solo come storico quando le regole sono congelate.
