# Sezione Liquidità

Lavora su **tutti i titoli di Bitunix, solo a 5 minuti** (contesto a 1 e 4 ore): sorveglia, avvisa quando la mossa è stata fatta e suggerisce. Apre Lorenzo, oppure l'automatico se Lorenzo lo mette su «Vero». È separata da Apertura USA. Metodo dal manuale «Dalla parte della liquidità» (il PDF non è nel repository, che è pubblico). **Risultati su BTC dal 2022 in docs/liquidita-btc.md: con queste regole la sezione è in perdita, circa −0,4R a trade, con tutte e tre le uscite.** Le soglie segnate con ◆ sono scelte di chi ha scritto il codice, non del manuale.

File: `shared/liquidity.js` (motore), `server/liquidity.js` (giro ogni minuto, notifiche, dati della pagina), `server/liquidity-orders.js` (ordini), `src/pages/Liquidity.jsx`, `src/components/LiqChart.jsx`, `LiqTrade.jsx`, `LiqGuide.jsx`.

## Titoli
Dal 28/12/2026 sera la sezione è tornata su tutti i titoli di Bitunix, sempre solo a 5 minuti (`inScope`). Le regole di segnali e stop non sono cambiate.
- **Seguiti** (`liq:watch`, al massimo 40): l'app cerca i segnali solo su questi. Al primo avvio (`liq:list`) ai titoli già seguiti (BTC, NVDA, TSLA, con i loro disegni) si aggiungono i consigliati: BTC, ETH, SOL, XAU (oro), SNDK, NVDA, MSTR, MU, QQQ, TSLA. Un titolo tolto non torna da solo.
- L'elenco consigliato (`STARTERS` in `shared/titles.js`) usa gli scambi medi di 14 giorni. Gli ETF a leva sono esclusi: Bitunix non accetta i loro ordini via API.
- Gruppi in `shared/titles.js`: crypto, oro, azioni, altro. Bitunix non dice di che tipo è una coppia: un'azione nuova finisce tra le crypto finché non si aggiunge lì.
- Titoli sopra il grafico: puntino = segnale attivo, Long o Short = posizione aperta. «Cerca titoli» apre tutti i titoli con gli scambi di 24 ore (`/api/liq/titles`).
- Azioni USA fuori dalle 9:30–16:00 di New York: segnali registrati senza notifica, se non si accende «Anche a borsa USA chiusa» per quel titolo. In quelle ore anche l'automatico «Vero» non apre, «Solo registra» sì.
- **Notifiche:** di base solo voto A e B e nessun avviso per i range. Più segnali dello stesso giro diventano una notifica sola (`groupSignals`).
- I segnali di BTC a 15 minuti restano salvati ma fuori da elenco e statistiche.
- **Richieste a Bitunix**, misurate con prezzi veri: 10 titoli dopo un riavvio 40 richieste in 14 secondi, mai più di 5 al secondo; 40 titoli circa un minuto. Mentre lavora Apertura USA le candele hanno 1 richiesta al secondo, quindi con tanti titoli gli avvisi arrivano più tardi.

## Prova con più posizioni
- Una per titolo, massimo 5 (`pvMax`, da 1 a 10 in Regole). Tutte stanno nella stessa riga `liq:pv:acc` (`ps`): il saldo è comune, dal libero si tolgono margine e commissione d'entrata.
- Si entra e si esce al prezzo vero del book (15 livelli, `walk` in `shared/paper.js`): chi compra paga la vendita. Lo stop scatta sul prezzo degli scambi ed esce al prezzo del book, mai meglio di quello che lo ha fatto scattare. Nei tratti ricostruiti dalle candele vale lo slittamento stimato.
- Un solo flusso (`shared/stream.js`) per tutti i titoli: aggiungerne o toglierne uno non fa ricollegare. Un titolo muto si legge a richieste senza fermare gli altri. Se cade tutto: fino a 3 titoli il book di ognuno, di più una richiesta sola per tutti (`server/liquidity-prices.js`), con 1–3 secondi di ritardo.
- **Ritardo misurato con 5 posizioni insieme** (BTC, ETH, SOL, oro, NVDA; prezzi veri, conto finto, 12 minuti con soglie strette per avere tanti casi, su un computer e non su Vercel): spostamento dello stop 0,17 secondi in media, 1,0 al massimo (1,4 contando dal primo prezzo visto dall'app); chiusura 0,15 in media, 0,8 al massimo. Circa 100 spostamenti e 80 chiusure.
- Prove: `node tests/liquidity-titles.test.mjs`.

## Prezzo in tempo reale
`src/lib/liveFeed.js` (flusso) e `src/lib/live.js` (React). Solo per mostrare: i segnali nascono sul server da candele chiuse.
- Un WebSocket pubblico di Bitunix (`market_kline_5min`), senza chiavi. Muove linea del prezzo, candela in corso, prezzo in alto e profitto della posizione, scivolando in 0,3 secondi. Il grafico è sempre lo stesso: vista e zoom non cambiano (`feed` in `ChartFrame.jsx`; gli altri grafici non lo usano).
- Flusso muto da 5 secondi o caduto: il prezzo si legge dal server ogni 3 secondi (`/api/liq/price`, perché Bitunix non risponde ai browser), nel limite di richieste comune. Il ricollegamento è automatico, con attese da 1 a 30 secondi. Muto da 15 secondi: si chiude e si riapre.
- **Prezzo fermo**: nessun dato da 20 secondi, o prezzo identico da 60. Avviso rosa.
- Pagina non visibile: si ferma tutto. Al ritorno si rileggono subito candele, segnali e posizioni.
- **Tempo alla prossima candela** (m:ss) sotto l'etichetta del prezzo, con l'ora dell'exchange letta dai messaggi. Se il flusso non è mai partito si usa l'ora del nostro server.

## Cosa sorveglia
- Solo candele chiuse. Entrata a 5 minuti, contesto a 1 e 4 ore.
- Il motore avanza una candela alla volta e salva lo stato: quello che ha deciso non cambia dopo. Al primo giro ricostruisce la situazione dalle candele passate; quei segnali sono grigi sul grafico, non vanno in notifiche né storico.
- **Range**: da 24 a 120 candele ◆, almeno 2 tocchi per bordo, candele non più lunghe di prima, nessuna coppia di chiusure fuori, niente pendenza, altezza tra 2,5 e 12 volte la volatilità (ATR 14) ◆. I bordi sono fasce tra chiusure e code. Finisce con un breakout accettato o dopo troppe chiusure fuori senza direzione.
- **Stretto rispetto ai costi**: altezza sotto 4 volte i costi di andata e ritorno ◆ (0,06% di commissione + 0,01% di slittamento per lato = 0,14%).
- **Livelli**: massimi/minimi uguali, swing visibili, swing e code lunghe a 1 e 4 ore, massimo/minimo di ieri e dell'ultima sessione (Asia 0–8, Londra 8–13, New York 13–21 UTC ◆), numeri tondi, bordi dei range. Un livello già superato non conta più. Quelli quasi allo stesso prezzo si uniscono.
- **Disegni tuoi**: range e livelli, seguiti con le stesse regole. Un range tuo sostituisce quello automatico che gli si sovrappone.

## Comportamenti (long e short)
| Comportamento | Regola | Mossa |
|---|---|---|
| Sweep con rifiuto | la coda buca, la candela chiude dentro, quella dopo chiude nella direzione del rientro senza un nuovo estremo | falsa |
| Falso breakout | una o due chiusure fuori dal range, rientro, candela di conferma | falsa |
| Breakout accettato | chiusura oltre il livello e candela dopo ancora fuori nella stessa direzione | vera |
| Retest che tiene | dopo la rottura il prezzo si allontana, torna sul livello, non richiude dentro, riparte | vera |
| Sweep bilaterale | presi tutti e due i bordi del range, poi un breakout accettato | vera |

Nessun avviso per centro del range, zona grigia, code isolate, oscillatori o order block da soli. Un segnale al massimo per candela; stesso comportamento sullo stesso livello non si ripete per 12 candele ◆.

**Voto** ◆ (somma dei punti, mostrata in «Perché voto…»): livello del timeframe superiore +2 (evidente +1), trend a 1 e 4 ore +1/−1, coda e chiusura forti +1, conferma forte +1, volume +1 (nel falso breakout +1 se l'uscita ne aveva poco, −1 se tanto), R:R netto da −1 a +2, bilaterale +1. A da 5 punti, B da 3, C sotto.

**Suggerimento**: «valuta long/short» con voto A o B e R:R netto almeno al minimo; «aspetta il retest» se il breakout è già lontano o l'R:R è basso; altrimenti «meglio stare fuori».

## Stop e target
- Stop oltre l'estremo dello sweep, o oltre il bordo rotto per breakout e retest, più 0,15 volte la volatilità ◆. Mai a distanza fissa.
- Target sulla liquidità opposta, poi sulla struttura a 1 o 4 ore, 0,1 volte la volatilità prima del livello ◆. Senza livelli davanti: 2 volte il rischio, segnato come stima.
- R:R netto = (guadagno − costi) / (perdita + costi). 1R è la perdita allo stop costi compresi.
- Storico: ogni segnale si segue fino a stop o target; se cadono nella stessa candela conta lo stop; dopo 48 ore si chiude al prezzo del momento.

## Uscita «Pareggio e segui»
Accesa di base, long e short, solo per le posizioni nuove: i valori delle Regole si fissano all'apertura (`t.rule`). Regole in `shared/liquidity.js` (`bePrice`, `followStep`), controllo in `server/liquidity-follow.js`, modifica dello stop in `raiseStop` (`server/liquidity-orders.js`).
- **Pareggio netto** = entrata vera + commissioni vere dei due lati (quella d'entrata letta sulla posizione) + slittamento medio d'uscita. Lo slittamento è la media degli ultimi 30 stop della sezione (almeno 5); prima, quello misurato nel Reale di Apertura USA per gli stop che seguono; mai sotto 0,01%. Funding e cashback non si contano.
- Prezzo oltre il pareggio dello 0,10%: stop al pareggio. Poi il più favorevole tra pareggio e prezzo migliore meno la distanza, mai indietro. Distanza di partenza 0,20% fissa (minima e massima uguali in Regole; se sono diverse vale 1,5 ATR a 5 minuti tra le due); dopo il target 0,15%. Le impostazioni salvate prima del 28/12/2026 con 0,20%–0,35% passano a 0,20% fisso (`v: 2` in `liq:settings`).
- Sotto lo stop la pagina scrive a che prezzo comincerà a muoversi (`riseAt`): stop + distanza + spostamento minimo.
- Cambiando i valori dell'uscita in Regole con una posizione aperta, la pagina chiede se usarli anche per quella (`/api/liq/exit/apply`, Reale e Prova). Lo stop non torna mai indietro.
- Il target non va su Bitunix. Si aggiorna solo se migliora almeno dello 0,02%, al massimo una volta al secondo.
- Lo stop esistente si modifica, non si cancella, e si rilegge. Modifica rifiutata: vale quello di prima, si riprova subito e poi ogni secondo (avviso dopo 10 rifiuti). Prezzo già oltre lo stop voluto: chiusura a mercato.
- **Controllo ogni secondo**: solo con posizioni da gestire. Parte da `/api/cron/tick`, dopo un'apertura e dalla pagina. Uno solo per volta (`liq:follow`); dopo 10 minuti la chiamata del minuto prende il posto e il vecchio si ferma. Ogni operazione su una posizione passa da `liq:op:<id>`. Il prezzo migliore sta in `liq:fx:<id>`. Fermo o senza prezzi da più di un minuto: notifica (se è tutto il giro a fermarsi, arriva quando riparte).
- **Modifiche su Bitunix**: stop tolto = rimesso con avviso (se non si riesce, chiusura). Stop spostato, target o secondo stop aggiunto, quantità o leva cambiate = «presa in mano» (`t.hand`) con avviso: l'app non sposta più niente. «Ridai all'app» riparte dallo stop attuale e toglie il target da Bitunix. Il margine aggiunto a mano non si riconosce.
- **Storico**: `server/liquidity-replay.js` rivede ogni segnale su candele da 1 minuto (le più fini di Bitunix) con stop o target, «Pareggio e segui» e la stretta (0,03%; 1 ATR tra 0,10% e 0,25%). Dentro una candela conta il caso peggiore, segnato come dubbio. Risultati in `liq:x:<id>`, ricalcolati se cambiano i valori nelle Regole.

## Prezzi del controllo ogni secondo
- `shared/stream.js`: flusso pubblico di Bitunix (ogni scambio, ultimo prezzo, candela in corso). A ogni giro il controllo riceve in ordine tutti i prezzi arrivati: un massimo o un minimo di un attimo conta. Un prezzo che fa muovere o scattare lo stop sveglia subito il giro. Se il prezzo di adesso è già oltre lo stop nuovo si chiude; nel Reale prima si conferma con una richiesta.
- Flusso muto da 4 secondi: prezzo a richieste ogni secondo, con la priorità delle posizioni anche per la Prova, mentre si ricollega. Fino a 3 titoli si legge il book, che è in tempo reale: il ticker ha 1–3 secondi di ritardo.
- **Mai usare `klines` per il prezzo di adesso: a richiesta Bitunix dà solo minuti già chiusi.** Fino al 28/12/2026 la Prova lo faceva e vedeva il prezzo una volta al minuto: per questo stop, chiusura ed entrata erano in ritardo fino a 60 secondi. Il Reale leggeva il ticker.
- I minuti chiusi si confrontano con la loro candela: quello che il controllo non ha visto si recupera ed è segnato.
- `server/liquidity-beat.js`: segnale di vita separato dal giro, vale anche mentre si aspetta un prezzo. Nessun altro controllo parte al suo posto; se il giro resta fermo oltre 45 secondi si può sostituire.
- Ogni spostamento salva `cross` (soglia superata) e `at` (stop mosso); `lag` = numero, somma e massimo dei ritardi. Alla chiusura `hitAt` = ora in cui lo stop è stato toccato. Si vedono nel dettaglio del trade. Senza flusso l'ora esatta non si conosce e il ritardo non si scrive.
- Prove: `node tests/liquidity-stream.test.mjs`.

## Prova (conto finto)
Scheda «Prova», azzurra (`--prova`, colore usato solo lì), con la scritta PROVA sempre in vista. La scheda di prima si chiama «Reale». Codice: calcoli in `shared/paper.js`, server in `server/liquidity-paper.js`, pagina in `src/components/LiqProva.jsx`. Prove: `node tests/liquidity-paper.test.mjs`.

- **Mai ordini veri.** `server/liquidity-paper.js` importa da `bitunix.js` solo dati pubblici e non importa mai `liquidity-orders.js`, `liquidity-follow.js`, `live.js` o gli exchange. Una prova controlla le importazioni; un'altra fa un giro completo con chiavi e `LIVE_TRADING` accesi e verifica che partano solo letture pubbliche senza firma. Non toglierle.
- **Conto.** 2000 USDT. Il saldo cambia solo con i trade chiusi, al netto di commissioni e funding. Il cashback (30% delle commissioni, anche quella d'entrata) è a parte.
- **Entrata.** A mercato, al prezzo vero del book per quella quantità; commissione 0,06% per lato. Stop strutturale come nel Reale: quello del segnale se il lato è lo stesso e il segnale è vivo, altrimenti oltre la liquidità più vicina, o 1,5 volte l'ATR. Se lo stop è cambiato di oltre un quarto della distanza rispetto a quello mostrato, si fa rivedere. Margine consigliato: rischio delle Regole (0,4%) sul saldo della Prova, mai più del saldo. Bloccano solo: minimo di Bitunix, leva massima, saldo, stop oltre la liquidazione.
- **Uscita.** `followStep` e `bePrice` del Reale, senza target e quindi senza stretta. Slittamento d'uscita: quello misurato nel Reale, almeno 0,01%.
- **Stop manuale.** Si trascina dall'etichetta (con il mouse anche dalla linea) e si conferma con «Sposta». Può allontanarsi, mai oltre il prezzo o la liquidazione. Il calcolo automatico continua dietro le quinte; «Torna automatico» prende il più favorevole. Se il prezzo ha già superato lo stop calcolato non si chiude: il calcolo riparte da quel momento.
- **Controllo ogni secondo**, anche ad app chiusa, con il suo turno (`liq:pv:follow`) e i prezzi del flusso (sopra). Se resta fermo oltre 15 secondi recupera dalle candele da 1 minuto: prima lo stop, poi il guadagno.
- **Chiusura.** La decide solo il server, una volta sola: al primo scambio che tocca lo stop, quindi al prezzo dello stop o al primo disponibile se il mercato lo ha saltato. A pagina aperta, appena il prezzo in tempo reale tocca lo stop si legge «Stop toccato» e la pagina chiede la verifica (`/api/liq/prova/check`).
- **«Torna automatico»** può lasciare uno stop più vicino della distanza: è quello messo a mano, se era più favorevole.
- **Funding** con tariffa, orario e prezzo veri di Bitunix. **Liquidazione** in margine isolato: si perdono margine e commissione d'entrata. Si guarda l'ultimo prezzo, mentre Bitunix usa il mark price.
- **Chiusi da me.** Ogni 5 minuti si guarda come sarebbero finiti lasciando fare allo stop com'era in quel momento, per 7 giorni al massimo.
- **Storico.** Vinto o perso oltre ±0,1R, pareggio in mezzo. 1R è la perdita allo stop iniziale, anche se poi lo stop viene allontanato. «Ricomincia da 2000» archivia la prova.
- **Etichette del grafico**: come nel Reale (sotto, «Grafico e pannello»).
- **Notifiche** con PROVA nel titolo: pareggio protetto dallo stop automatico, posizione chiusa.

## Automatico
`server/liquidity-auto.js`, scelta in wt_meta `liq:auto`, spento di base: **Spento**, **Solo registra** (nessun ordine), **Vero** (solo con conferma, `LIVE_TRADING=on` e chiavi).
- Filtri nelle Regole: comportamenti, voto minimo B, solo convenienti, leva. Al massimo 2 posizioni insieme di base (`autoMax` in Regole), una per titolo, contando anche le tue. «Conveniente» = strada fino al target rispetto allo stop, tolti i costi (R:R netto) almeno pari al minimo. Entra solo se il lato è suggerito; con i filtri allargati da Lorenzo (voto C o anche non convenienti) anche con «meglio stare fuori», mai con «aspetta il retest».
- Un segnale si decide una volta sola (`liq:au:<id>`, chiave primaria, scritta prima dell'ordine) e una decisione alla volta (`liq:op:auto`). Non entra con più di 2 minuti di ritardo dalla chiusura della candela, segnale finito, prezzo spostato oltre il 25% della distanza dello stop, titolo già in posizione, massimo raggiunto. Il motivo si salva e si vede nello Storico.
- L'ordine passa da `openTrade` con tutte le protezioni; gli avvisi che a mano chiedono conferma qui fermano l'entrata. Uscita sempre «Pareggio e segui».
- Capitale = quello delle Regole, mai oltre il saldo vero di Bitunix meno i fondi dedicati ad Apertura USA non impegnati (solo se il suo Reale Bitunix è acceso). Rischio, margine e limite del giorno si calcolano su quello.
- Limite del giorno: conta tutto, anche i trade a mano. Pausa: due perdite di fila oltre 0,25R; i risultati tra −0,25R e +0,25R non contano e non interrompono la fila. Un avviso solo per ogni fermata.
- **Solo registra**: trade in `liq:sim:*` con gli stessi filtri e limiti (calcolati sui trade registrati), seguiti ogni minuto su candele da 1 minuto. L'entrata è al prezzo letto in quel momento, senza lo slittamento di un ordine vero.
- Spegnere ferma solo le nuove entrate. «Chiudi tutto» chiude le posizioni della sezione e non cambia l'automatico.

## Limite di richieste
`server/rate.js`. Bitunix accetta circa 10 richieste al secondo. Quelle di Apertura USA non passano da qui e non aspettano mai (8 al secondo, 9 con la lettura dei prezzi del controllo veloce). Liquidità prende un posto per richiesta in `liq:rate:<secondo>:<posto>`, comune a tutte le funzioni: 5 al secondo, 2 mentre Apertura USA lavora. I primi posti sono solo per posizioni e ordini, mai per le candele.

## Segnali finiti
- Un segnale finisce quando stop o target sono toccati o dopo 48 ore. Contano le candele chiuse, la candela in corso e il prezzo attuale: l'esito si vede subito e si salva (al più al giro del minuto). Se stop e target cadono nella stessa candela conta lo stop.
- Finito va in «Passati», con l'esito in evidenza, e non propone più il lato. Si può comunque aprire una posizione: stop e target si ricalcolano sul prezzo attuale.

## Grafico e pannello
- Il grafico si crea una volta sola: gli aggiornamenti non spostano vista né zoom. Si trascina in ogni direzione, si pizzica, si allarga la scala dei prezzi dall'asse; «Auto» torna alla vista normale; c'è lo schermo intero. Sul telefono il primo tocco lo attiva, così il dito può ancora scorrere la pagina.
- Vista di base: range attuale, livello più vicino sopra e sotto, segnali attivi (pallini) e i tuoi disegni. Filtri Range, Livelli, Segnali, Passati (spento), ricordati sul dispositivo.
- **Schermo diviso** (`Sheet.jsx` con `see`, `src/lib/split.js`, `src/lib/lock.js`): con un pannello aperto il grafico occupa lo spazio sopra ed è sempre attivo, anche a schermo intero; il pannello scorre solo dentro di sé e la pagina sta ferma, senza ingrandirsi. Toccare il grafico non chiude: si chiude con la X, trascinando in basso o con Indietro.
- **Tre altezze** dalla maniglia (o toccandola): ridotto (titolo, lato, risultato, pulsante principale), metà, quasi intero. Al grafico restano sempre almeno 168 pixel. Da ridotto non si conferma mai un ordine vero: la conferma e gli avvisi riaprono il pannello.
- **Linee con nome e prezzo** (`lineTags` in `src/lib/tags.js`), uguali in Prova e Reale. Segnale: entrata, stop, pareggio, target (e lo stop della tua posizione, se c'è). Ordine: entrata, stop, pareggio, liquidazione se vicina (entro l'1,5% dal prezzo o tre volte la distanza dello stop). Posizione: entrata, stop, pareggio, «Stop sale» (prezzo da cui lo stop si muove), liquidazione se vicina, e «Target riferimento» tratteggiato solo se nasce da un segnale. Senza «Pareggio e segui» il target chiude davvero: linea piena, «Target».
- Le etichette stanno nello spazio a destra e non si sovrappongono: se si spostano, un trattino le collega alla linea. All'apertura la scala si adatta una volta per farle entrare tutte, poi resta com'è. Una linea fuori vista diventa una freccia sul bordo: toccandola il grafico torna a comprenderla.
- Il tocco su un segnale (grafico, elenco, storico o notifica) apre il pannello: spiegazione, poi ordine, poi conferma. Indietro chiude una schermata alla volta.

## Notifiche
- **Per titolo**: la riga «Notifiche» sotto i titoli (Reale e Prova) apre un interruttore per ogni titolo seguito, più «Accendi tutte» e «Spegni tutte» (`LiqAlerts.jsx`, `/api/liq/alerts`, un solo salvataggio). Spento = segnali cercati e registrati, senza notifica. Non cambia l'automatico. Ordini e posizioni avvisano sempre.
- **Quali segnali**: sezione «Notifiche di …» sotto i segnali di ogni titolo, in Reale e Prova (`LiqNotices.jsx`): voto, tipi, solo convenienti, borsa USA chiusa e altri avvisi (sweep in corso, setup annullato, range riconosciuto, spenti di base). Accanto a ogni scelta c'è quanti segnali degli ultimi 7 giorni avrebbero avvisato (`/api/liq/notices`). «Togli i filtri» non accende la borsa chiusa, perché quella scelta vale anche per l'automatico «Vero».
- **Perché non ha avvisato**: una regola sola, `muteWhy`, per invio e pagina. I motivi si salvano nel segnale (`nt`, elenco vuoto = avvisa; anche «visto tardi» e «nessun dispositivo raggiunto») e si leggono negli elenchi. Verifica del 1/1/2027 su BTC ed ETH: mancavano i voti C, esclusi dal filtro di base (circa metà dei segnali), e dalle 22:05 del 30/12 alle 10:31 del 1/1 (UTC) non c'era nessun dispositivo iscritto. Ogni segnale ammesso con il telefono iscritto era partito.
- Una volta sola: ogni segnale ha una riga con chiave unica e si avvisa solo se l'inserimento riesce. Niente avvisi più vecchi di 6 minuti dopo un'interruzione.
- Un solo interruttore (Liquidità o Impostazioni) per operazioni e Liquidità. All'apertura l'app controlla l'iscrizione e la rifà se è scaduta, sparita, rifiutata o creata con un'altra chiave.
- Esito di ogni invio in `push:dev:<id>` (ultimi 12), con la conferma del telefono quando la notifica compare. In pagina: dispositivo, ultimo invio, esito, motivo, «Prova notifica» e passi per Samsung. Un invio fallito non ferma mai il giro né gli ordini.
- Causa delle notifiche mai arrivate fino al 28/12/2026: `VAPID_SUBJECT` senza `mailto:` bloccava ogni invio e l'errore era ignorato. Ora si corregge da solo (`vapidSubject` in `server/push.js`).
- Il tocco apre il pannello di quel segnale, sul suo grafico; «Cos'è?» apre la Guida (dove il sistema non mostra i pulsanti nelle notifiche, come iPhone, il link è nel segnale).

## Giro ogni minuto e precedenza di Apertura USA
Parte dalla stessa chiamata `/api/cron/tick`, in background e con il suo blocco (`liq:lock`). Tra le 7:50 e le 16:35 di New York comincia solo quando il controllo della strategia ha finito. Le candele hanno al massimo una richiesta al secondo mentre Apertura USA lavora, altrimenti tre (vedi «Limite di richieste»).

## Ordini veri
Dalla pagina, con il codice di controllo, o dall'automatico su «Vero». Sempre con `LIVE_TRADING=on` e le chiavi Bitunix.

Sempre attivo, non si spegne:
- margine isolato impostato e riletto prima dell'ordine;
- stop (e target, se l'uscita «Pareggio e segui» è spenta) dentro l'ordine e riletti dopo. Se lo stop manca si prova una volta a metterlo; se non risulta attivo o non è leggibile, la posizione si chiude subito con avviso. Poi si ricontrolla ogni minuto (se la lettura fallisce non si aggiunge niente; avviso dopo 3 minuti);
- stop mai oltre la liquidazione; dopo l'entrata solo più vicino;
- una posizione per titolo, niente apertura se sul titolo c'è già una posizione o un ordine, prenotazione contro il doppio tocco (`liq:claim:`);
- dalle 9:25 alle 10:00 di New York i titoli di Apertura USA sono riservati a lei, se il suo Reale Bitunix è attivo.

A mano, avvisi con seconda conferma, poi si procede: rischio oltre lo 0,4%, perdita del giorno 2% (giorno italiano), pausa di 20 minuti dopo due perdite di fila oltre 0,25R, R:R netto sotto 1,5, lato contro il suggerimento, prezzo mosso di oltre un quarto della distanza dello stop, uso dei fondi dedicati ad Apertura USA. L'opzione «Blocca» trasforma in blocco solo la perdita del giorno.

Separazione: clientId `wl…`, registro in `liq:tr:*`, positionId aperti in `liq:pos`. Apertura USA non li tocca (non sono suoi) e non li conta nel limite di posizioni (`strategySymbols` in `server/strategy.js`). Il saldo del conto Bitunix resta comune.

## Dati (tutti in `wt_meta`, nessuna tabella nuova)
`liq:watch`, `liq:state:<titolo>`, `liq:sig:<ora>:<titolo>:<tipo>`, `liq:devices`, `liq:settings`, `liq:tr:<ora>`, `liq:pos`, `liq:noapi`, `liq:claim:<titolo>`, `liq:lock`, `liq:last`, `liq:follow`, `liq:fx:<id>`, `liq:op:<id>`, `liq:x:<id>`, `liq:auto`, `liq:au:<id>`, `liq:sim:*`, `liq:autostop`, `liq:rate:*` (si puliscono da soli). Non vanno cancellati.

Prove (exchange finto, nessun ordine vero): `node tests/liquidity-engine.test.mjs`, `node tests/liquidity-orders.test.mjs`, `node tests/liquidity-exit.test.mjs`, `node tests/liquidity-auto.test.mjs`, `node tests/liquidity-live.test.mjs`.
