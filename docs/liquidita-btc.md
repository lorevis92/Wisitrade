# Liquidità su BTC a 5 minuti: perché è in perdita

Analisi del 28/12/2026. Nessuna regola è stata cambiata e nessun ordine è partito.

## In breve
- **Perde per i costi, ma il problema vero è che senza costi non guadagna.** Prima dei costi i segnali fanno circa zero (tra −0,05R e +0,01R a trade). I costi tolgono in media 0,38R. Totale: circa −0,4R a trade.
- **Nessuna uscita la salva.** Attuale −0,42R, «Pareggio e segui» −0,43R, stretta −0,41R.
- **Scartare gli stop vicini riduce la perdita, non la elimina.** Con stop da 0,40% in su resta −0,26R sul periodo di verifica.
- **Nessun gruppo è in utile**: né un comportamento, né un voto, né un lato, né una distanza dello stop, né un anno.
- **«Vero» non conviene accenderlo** con queste regole.

## Come è fatto il conto
- Candele Bitunix BTCUSDT da 1 minuto, dal 17/04/2022 (la prima disponibile) al 27/12/2026: 1716 giorni. I segnali vanno dal 25/05/2022 al 25/12/2026, perché servono 36 giorni prima per il contesto a 4 ore e 48 ore dopo per l'esito.
- Stesso motore dell'app (`advance` e `replaySignal` in `shared/liquidity.js`), una candela chiusa alla volta, con le stesse finestre della produzione.
- **Controllo**: rigiocando le ore già registrate dal vivo escono 20 segnali su 20 uguali, con stesso voto, stesso stop e stesso risultato per tutte e tre le uscite.
- Costi: 0,06% di commissione e 0,01% di slittamento per lato, come nell'app. Lo 0,06% è la tariffa standard impostata, non letta dal conto. Funding e cashback esclusi.
- 1R = perdita allo stop, costi compresi. Tra parentesi l'intervallo al 95%, ottenuto ricampionando settimane intere.
- **Dubbi**: nel 30% dei segnali una candela da 1 minuto contiene sia lo scatto dello stop sia il ritorno. L'app conta il caso peggiore. «Probabile» è la stessa uscita «Pareggio e segui» con il percorso più plausibile dentro il minuto. Il valore vero dovrebbe stare vicino a questi due, che non sono però limiti certi.

## 1. Segnali già registrati
Dal 27/12 ore 18:45 al 28/12 ore 15:25 UTC. Somma in R dei segnali conclusi.

| | Segnali | Conclusi | Attuale | Pareggio e segui | Stretta | Pareggio prima dello stop | Stop mediano |
|---|---|---|---|---|---|---|---|
| BTC | 21 | 20 | −5,3 | +0,5 | −3,6 | 16 su 21 | 0,26% |
| Altri titoli (NVDA, TSLA) | 45 | 44 | −18,9 | −18,4 | −21,2 | 21 su 44 | 0,15% |
| Tutti | 66 | 64 | −24,2 | −17,9 | −24,8 | 37 su 65 | 0,20% |

Con i filtri dell'automatico: BTC 9 segnali, −6,4 / −2,4 / −2,7; altri 11 segnali, −6,1 / −2,1 / −3,9.

È meno di un giorno. Il +0,5R di BTC non cambia il quadro: viene da un solo movimento del 28/12, preso da due segnali nati a 5 minuti di distanza (+2,18R e +2,16R). Senza quello sarebbe −3,8R. Nello storico lungo 20 segnali di fila fanno +0,5R o più solo nello 0,5% dei casi: una giornata rara, non la regola. 16 dei 20 conclusi erano dubbi.

## 2. Storico lungo
32.534 segnali, circa 19 al giorno. R medio a trade.

| | Segnali | Attuale | Pareggio e segui | Stretta | Probabile | Costi | Pareggio raggiunto |
|---|---|---|---|---|---|---|---|
| **Tutti** | 32.534 | −0,42 (−0,43; −0,40) | −0,43 (−0,44; −0,42) | −0,41 (−0,42; −0,40) | −0,37 (−0,38; −0,36) | 0,38 | 51% |
| **Filtri automatico** | 7.516 | −0,43 (−0,46; −0,39) | −0,44 (−0,46; −0,42) | −0,41 (−0,42; −0,39) | −0,38 (−0,40; −0,36) | 0,37 | 51% |
| Sweep con rifiuto | 13.802 | −0,38 | −0,39 | −0,37 | −0,33 | 0,33 | 55% |
| Falso breakout | 1.231 | −0,36 | −0,38 | −0,38 | −0,34 | 0,35 | 54% |
| Breakout accettato | 12.311 | −0,46 | −0,47 | −0,45 | −0,40 | 0,42 | 47% |
| Retest che tiene | 4.426 | −0,41 | −0,45 | −0,42 | −0,38 | 0,40 | 49% |
| Sweep bilaterale | 764 | −0,50 | −0,51 | −0,48 | −0,46 | 0,42 | 43% |
| Voto A | 5.600 | −0,38 | −0,40 | −0,36 | −0,33 | 0,33 | 56% |
| Voto B | 11.065 | −0,41 | −0,42 | −0,40 | −0,36 | 0,36 | 52% |
| Voto C | 15.869 | −0,44 | −0,45 | −0,43 | −0,39 | 0,40 | 48% |
| Long | 16.497 | −0,43 | −0,43 | −0,41 | −0,37 | 0,38 | 50% |
| Short | 16.037 | −0,41 | −0,43 | −0,41 | −0,37 | 0,37 | 51% |

Per anno, «Pareggio e segui»: 2022 −0,38 · 2023 −0,46 · 2024 −0,40 · 2025 −0,45 · 2026 −0,43. Mesi in utile: 0 su 56 (il migliore −0,32R a trade).

Con «Pareggio e segui» il 49% finisce allo stop pieno (−1R), il 36% in pareggio, il 15% con un guadagno medio di +0,47R. Quel 15% non ripaga gli stop.

### Per distanza dello stop
| Stop | Segnali | Attuale | Pareggio e segui | Stretta | Probabile | Costi | Pareggio e segui senza costi |
|---|---|---|---|---|---|---|---|
| sotto 0,20% | 12.587 | −0,58 | −0,59 | −0,58 | −0,54 | 0,55 | −0,04 |
| 0,20–0,25% | 3.614 | −0,43 | −0,42 | −0,41 | −0,37 | 0,38 | −0,04 |
| 0,25–0,30% | 3.007 | −0,37 | −0,40 | −0,38 | −0,33 | 0,34 | −0,06 |
| 0,30–0,40% | 4.354 | −0,34 | −0,36 | −0,33 | −0,30 | 0,29 | −0,07 |
| 0,40–0,60% | 4.664 | −0,29 | −0,29 | −0,26 | −0,22 | 0,23 | −0,07 |
| 0,60–1% | 3.070 | −0,20 | −0,22 | −0,18 | −0,14 | 0,16 | −0,06 |
| oltre 1% | 1.238 | −0,10 | −0,13 | −0,09 | −0,07 | 0,09 | −0,04 |

L'ultima colonna spiega tutto. Lo stop più lontano non rende il segnale migliore: fa solo pesare meno i costi. Senza costi il risultato è lo stesso ovunque, poco sotto zero.

## 3. Scartare gli stop vicini
Criterio deciso prima di guardare i risultati: R medio più alto con «Pareggio e segui» nei primi due terzi (fino al 15/06/2025), almeno 100 segnali. Verifica sull'ultimo terzo.

| Stop almeno | Scelta: segnali | Scelta: R medio | Verifica: segnali | Verifica: R medio | Verifica, probabile |
|---|---|---|---|---|---|
| nessun filtro | 21.661 | −0,42 | 10.873 | −0,44 (−0,46; −0,42) | −0,39 |
| 0,20% | 13.805 | −0,32 | 6.142 | −0,34 (−0,35; −0,33) | −0,28 |
| 0,25% | 11.432 | −0,30 | 4.901 | −0,32 (−0,33; −0,30) | −0,25 |
| 0,30% | 9.389 | −0,28 | 3.937 | −0,30 (−0,31; −0,28) | −0,23 |
| **0,40% (scelta)** | 6.417 | −0,24 | 2.555 | **−0,26 (−0,28; −0,24)** | −0,18 |

Con i filtri dell'automatico la soglia scelta è la stessa: −0,26 nella scelta, −0,27 (−0,31; −0,24) nella verifica, 583 segnali.

## 4. Altre verifiche
- **Commissioni più basse** (tutti i segnali, «Pareggio e segui»): 0,042%, cioè con il cashback del 30%, −0,33R; 0,02% −0,21R; costi zero −0,05R. Con il percorso probabile e costi zero +0,01R (−0,00; +0,01).
- **Entrare un minuto dopo**: −0,43R, uguale. La velocità d'ingresso non è il problema.
- **Una posizione alla volta**, come l'automatico: −0,41R.
- **Combinazioni** di comportamento, voto, lato e distanza (62 con abbastanza segnali): nessuna in utile nei primi due terzi, quindi nessuna da verificare.

## Cosa regge
- La perdita. È uguale in ogni anno, lato e gruppo, e tutti gli intervalli principali stanno lontano da zero.
- La causa: segnali senza vantaggio misurabile, più costi grandi rispetto a uno stop mediano dello 0,25%.
- Il filtro sulla distanza dello stop: riduce la perdita per trade anche sull'ultimo terzo. Il motivo è aritmetico, non una previsione migliore.

## Cosa può essere caso
- I risultati registrati finora, buoni o cattivi: 20 segnali di BTC sono troppo pochi, e pochi movimenti li decidono.
- Le differenze di pochi centesimi di R tra le tre uscite o tra voto A e B. Il voto A perde un po' meno soprattutto perché i suoi costi pesano meno: senza costi A, B e C sono uguali.
- Il segno prima dei costi. Dipende da cosa succede dentro il minuto: va da −0,05R (caso peggiore) a +0,01R (probabile). In ogni caso non copre i costi.

## Limiti
- Le candele da 1 minuto non dicono l'ordine dei prezzi al loro interno.
- Non sono provate regole diverse: il risultato vale per queste.
- Slittamento fisso allo 0,01%: nei movimenti veloci può essere peggio.

## Cosa ne segue
Alzare la soglia dello stop o abbassare le commissioni fa perdere meno, ma non porta in utile. Servirebbe un vantaggio prima dei costi, che oggi non si vede. Prima di «Vero» andrebbe cambiato il modo di scegliere i segnali e rifatta questa stessa verifica, tenendo da parte un periodo mai guardato. L'ultimo terzo ormai è stato visto: per idee nuove varranno di più i dati dopo il 28/12/2026.
