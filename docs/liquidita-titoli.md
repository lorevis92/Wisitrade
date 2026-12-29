# Liquidità sui 10 titoli dell'elenco iniziale, a 5 minuti

Analisi del 29/12/2026, stesso conto di `docs/liquidita-btc.md`. Nessuna regola è stata cambiata e nessun ordine è partito.

## In breve
- **Dopo i costi non guadagna nessun titolo.** Si va da −0,27R (SNDK) a −0,56R (QQQ) a trade. Con il percorso più favorevole tra i due calcolati, da −0,19R a −0,53R. Nessun mese in utile, su nessun titolo.
- **Prima dei costi c'è forse un vantaggio minuscolo** su ETH, SOL, SNDK, NVDA, MSTR e TSLA: tra +0,03R e +0,08R nel periodo di verifica. Si vede solo con il percorso «probabile» dentro il minuto; nel caso peggiore sparisce. Quindi non è dimostrato.
- **Anche se fosse vero non basterebbe.** Per andare in pari il costo totale dovrebbe scendere da 0,07% a 0,01–0,02% per lato, a seconda del titolo.
- **«Vero» non conviene accenderlo** con queste regole, su nessuno dei 10 titoli.

## Come è fatto il conto
- Candele Bitunix da 1 minuto e stesso motore dell'app, una candela chiusa alla volta. I segnali partono circa 36 giorni dopo la prima candela.
- **Storico disponibile**: BTC, ETH e SOL dal 2022 (4 anni e mezzo). Oro dal 19/03/2026. Azioni e QQQ da fine aprile o inizio maggio 2026: circa 8 mesi.
- **Controllo**: su NVDA e TSLA i segnali registrati dal vivo tra il 27 e il 28/12 escono uguali, 50 su 50, con stesso voto e stesso stop. Su TSLA altri 7 non si possono rifare: nascono da un livello disegnato a mano, e qui ci sono solo i livelli automatici.
- **Costi**: commissione 0,06% per lato, la tariffa standard impostata. Slittamento: ho misurato sul book quanto costa davvero un ordine da 2000 USDT. Viene meno di 0,01% per lato su tutti i titoli (il più caro è SOL, 0,0085%; poi MSTR 0,008% e SNDK 0,006%), quindi ho usato 0,01% come minimo prudente. **Il costo è perciò lo stesso per tutti: 0,07% per lato.** Funding e cashback esclusi.
- 1R = perdita allo stop, costi compresi. Uscita «Pareggio e segui». Tra parentesi l'intervallo al 95%, ricampionando settimane intere.
- **Caso peggiore e probabile**: in molti minuti la candela contiene sia lo scatto dello stop sia il ritorno. L'app conta il caso peggiore; «probabile» usa il percorso più plausibile. I casi dubbi vanno dall'8% (QQQ) al 56% (SNDK) dei segnali: sui titoli più mossi la distanza tra i due conti pesa di più.

## 1. Tutti i segnali
| Titolo | Segnali | Stop mediano | Costi | Prima dei costi: caso peggiore | Prima dei costi: probabile | Dopo i costi: caso peggiore | Dopo i costi: probabile |
|---|---|---|---|---|---|---|---|
| BTC | 32.534 | 0,25% | 0,38 | −0,05 (−0,06; −0,05) | +0,01 (−0,00; +0,01) | −0,43 (−0,44; −0,42) | −0,37 (−0,38; −0,36) |
| ETH | 31.640 | 0,34% | 0,31 | −0,04 (−0,05; −0,03) | +0,03 (+0,02; +0,03) | −0,35 (−0,36; −0,34) | −0,29 (−0,30; −0,27) |
| SOL | 36.138 | 0,47% | 0,25 | −0,05 (−0,05; −0,04) | +0,03 (+0,02; +0,04) | −0,30 (−0,31; −0,28) | −0,22 (−0,23; −0,21) |
| XAU | 4.560 | 0,13% | 0,54 | −0,01 (−0,03; +0,01) | +0,02 (+0,00; +0,05) | −0,55 (−0,58; −0,52) | −0,52 (−0,55; −0,48) |
| SNDK | 4.640 | 0,54% | 0,25 | −0,02 (−0,04; −0,01) | +0,06 (+0,04; +0,08) | −0,27 (−0,30; −0,24) | −0,19 (−0,22; −0,16) |
| NVDA | 4.105 | 0,20% | 0,43 | +0,00 (−0,02; +0,03) | +0,06 (+0,04; +0,09) | −0,43 (−0,47; −0,39) | −0,37 (−0,42; −0,32) |
| MSTR | 5.170 | 0,44% | 0,27 | −0,01 (−0,03; +0,01) | +0,07 (+0,05; +0,10) | −0,28 (−0,30; −0,26) | −0,20 (−0,22; −0,17) |
| MU | 5.043 | 0,46% | 0,27 | −0,04 (−0,06; −0,01) | +0,04 (+0,01; +0,06) | −0,31 (−0,34; −0,29) | −0,24 (−0,27; −0,21) |
| QQQ | 4.050 | 0,10% | 0,57 | +0,02 (−0,01; +0,05) | +0,04 (+0,01; +0,07) | −0,56 (−0,59; −0,52) | −0,53 (−0,57; −0,49) |
| TSLA | 4.160 | 0,18% | 0,44 | +0,01 (−0,01; +0,04) | +0,07 (+0,05; +0,10) | −0,43 (−0,46; −0,40) | −0,37 (−0,40; −0,34) |

Le altre due uscite non cambiano il quadro: «Attuale» va da −0,23R (MSTR) a −0,56R (QQQ), «Stretta» da −0,27R (SNDK) a −0,57R (QQQ).

I titoli perdono in modo diverso soprattutto perché lo stop è a distanze diverse. QQQ e oro hanno lo stop a poco più dello 0,10%: lì i costi si mangiano più di mezzo R a ogni trade.

## 2. Verifica su un periodo separato
Scelta sui primi due terzi, verifica sull'ultimo terzo di ogni titolo.

| Titolo | Verifica dal | Segnali: scelta / verifica | Prima, probabile: scelta | Prima, probabile: verifica | Prima, caso peggiore: verifica | Dopo i costi: scelta | Dopo i costi: verifica |
|---|---|---|---|---|---|---|---|
| BTC | 15/06/2025 | 21.661 / 10.873 | +0,00 (−0,01; +0,01) | +0,01 (−0,00; +0,02) | −0,05 (−0,06; −0,04) | −0,42 (−0,44; −0,41) | −0,44 (−0,46; −0,42) |
| ETH | 14/06/2025 | 21.407 / 10.233 | +0,02 (+0,01; +0,03) | +0,03 (+0,02; +0,05) | −0,04 (−0,05; −0,03) | −0,35 (−0,37; −0,34) | −0,35 (−0,37; −0,33) |
| SOL | 14/06/2025 | 24.293 / 11.845 | +0,03 (+0,02; +0,04) | +0,03 (+0,02; +0,04) | −0,05 (−0,06; −0,04) | −0,27 (−0,29; −0,26) | −0,34 (−0,36; −0,33) |
| XAU | 22/09/2026 | 3.034 / 1.526 | +0,04 (+0,01; +0,07) | −0,00 (−0,04; +0,04) | −0,04 (−0,07; −0,00) | −0,54 (−0,57; −0,50) | −0,59 (−0,63; −0,54) |
| SNDK | 07/10/2026 | 2.848 / 1.792 | +0,06 (+0,04; +0,08) | +0,06 (+0,02; +0,10) | −0,03 (−0,05; −0,01) | −0,28 (−0,32; −0,25) | −0,25 (−0,29; −0,23) |
| NVDA | 05/10/2026 | 2.597 / 1.508 | +0,06 (+0,03; +0,09) | +0,07 (+0,01; +0,12) | −0,02 (−0,06; +0,03) | −0,46 (−0,50; −0,42) | −0,38 (−0,45; −0,33) |
| MSTR | 03/10/2026 | 3.329 / 1.841 | +0,07 (+0,05; +0,11) | +0,07 (+0,04; +0,10) | −0,01 (−0,04; +0,01) | −0,29 (−0,32; −0,26) | −0,26 (−0,30; −0,23) |
| MU | 09/10/2026 | 3.367 / 1.676 | +0,04 (+0,01; +0,08) | +0,03 (−0,00; +0,06) | −0,04 (−0,07; −0,01) | −0,31 (−0,35; −0,28) | −0,31 (−0,35; −0,27) |
| QQQ | 06/10/2026 | 2.588 / 1.462 | +0,06 (+0,02; +0,11) | +0,00 (−0,02; +0,03) | −0,03 (−0,06; −0,01) | −0,56 (−0,61; −0,51) | −0,55 (−0,60; −0,50) |
| TSLA | 03/10/2026 | 2.775 / 1.385 | +0,07 (+0,03; +0,10) | +0,08 (+0,05; +0,12) | +0,01 (−0,02; +0,04) | −0,44 (−0,47; −0,40) | −0,40 (−0,44; −0,37) |

Dopo i costi la perdita si conferma ovunque. Prima dei costi, nel conto probabile, la verifica resta sopra zero per ETH, SOL, SNDK, NVDA, MSTR e TSLA; per BTC, oro, MU e QQQ non si distingue da zero. Nel caso peggiore nessun titolo è sopra zero in modo chiaro.

## 3. Con i filtri dell'automatico
| Titolo | Segnali | Stop mediano | Costi | Prima dei costi: caso peggiore | Prima dei costi: probabile | Dopo i costi: caso peggiore | Dopo i costi: probabile |
|---|---|---|---|---|---|---|---|
| BTC | 7.516 | 0,26% | 0,37 | −0,07 (−0,09; −0,06) | −0,01 (−0,03; +0,00) | −0,44 (−0,46; −0,42) | −0,38 (−0,40; −0,36) |
| ETH | 8.756 | 0,33% | 0,32 | −0,06 (−0,07; −0,04) | +0,01 (−0,01; +0,03) | −0,37 (−0,39; −0,35) | −0,31 (−0,33; −0,29) |
| SOL | 12.104 | 0,44% | 0,26 | −0,06 (−0,07; −0,05) | +0,02 (+0,01; +0,03) | −0,32 (−0,33; −0,30) | −0,24 (−0,26; −0,22) |
| XAU | 726 | 0,13% | 0,52 | −0,01 (−0,07; +0,04) | +0,02 (−0,04; +0,08) | −0,53 (−0,59; −0,47) | −0,50 (−0,56; −0,44) |
| SNDK | 1.553 | 0,55% | 0,23 | −0,03 (−0,06; −0,00) | +0,05 (+0,01; +0,08) | −0,26 (−0,30; −0,23) | −0,18 (−0,22; −0,15) |
| NVDA | 938 | 0,23% | 0,42 | −0,00 (−0,05; +0,05) | +0,07 (+0,01; +0,13) | −0,42 (−0,48; −0,36) | −0,35 (−0,42; −0,28) |
| MSTR | 1.716 | 0,44% | 0,27 | −0,02 (−0,05; +0,02) | +0,08 (+0,03; +0,13) | −0,29 (−0,33; −0,25) | −0,19 (−0,24; −0,14) |
| MU | 1.678 | 0,45% | 0,27 | −0,04 (−0,07; −0,01) | +0,04 (−0,00; +0,08) | −0,31 (−0,35; −0,27) | −0,23 (−0,28; −0,18) |
| QQQ | 602 | 0,11% | 0,55 | −0,02 (−0,08; +0,04) | −0,01 (−0,06; +0,06) | −0,57 (−0,64; −0,51) | −0,56 (−0,63; −0,49) |
| TSLA | 952 | 0,21% | 0,42 | +0,02 (−0,02; +0,06) | +0,09 (+0,04; +0,14) | −0,40 (−0,45; −0,36) | −0,33 (−0,38; −0,28) |

I filtri non migliorano il risultato. Anche i soli voti A e B restano in perdita su ogni titolo, da −0,25R (SNDK) a −0,53R (oro e QQQ).

## 4. Scartare gli stop vicini
Soglia scelta sui primi due terzi (almeno 100 segnali), verificata sull'ultimo.

| Titolo | Stop almeno | Scelta: segnali | Scelta | Verifica: segnali | Verifica: caso peggiore | Verifica: probabile |
|---|---|---|---|---|---|---|
| BTC | 1% | 955 | −0,13 | 283 | −0,14 (−0,20; −0,09) | −0,06 (−0,13; +0,00) |
| ETH | 1% | 1.740 | −0,10 | 679 | −0,12 (−0,16; −0,09) | −0,07 (−0,11; −0,03) |
| SOL | 1% | 4.448 | −0,10 | 895 | −0,11 (−0,14; −0,08) | −0,05 (−0,09; −0,02) |
| XAU | 0,4% | 212 | −0,24 | 78 | −0,17 (−0,32; −0,04) | −0,13 (−0,28; −0,01) |
| SNDK | 1% | 655 | −0,07 | 428 | −0,06 (−0,09; −0,03) | −0,01 (−0,05; +0,03) |
| NVDA | 0,6% | 252 | −0,21 | 322 | −0,18 (−0,22; −0,13) | −0,09 (−0,13; −0,04) |
| MSTR | 1% | 452 | −0,10 | 331 | −0,07 (−0,11; −0,04) | −0,02 (−0,07; +0,02) |
| MU | 1% | 660 | −0,13 | 256 | −0,11 (−0,12; −0,08) | −0,05 (−0,07; −0,02) |
| QQQ | 0,3% | 200 | −0,26 | 249 | −0,30 (−0,35; −0,24) | −0,22 (−0,29; −0,16) |
| TSLA | 1% | 136 | −0,15 | 79 | −0,11 (−0,18; −0,04) | −0,01 (−0,10; +0,08) |

È quello che riduce di più la perdita per trade. Su SNDK, MSTR e TSLA, con stop da 1% in su, il conto probabile arriva vicino a zero (−0,01R, −0,02R e −0,01R): non è un guadagno, e restano pochi segnali (TSLA 79). Il motivo è lo stesso di BTC: uno stop lontano fa pesare meno i costi, non rende il segnale migliore.

## 5. Borsa USA aperta o chiusa
| Titolo | Borsa | Segnali | Costi | Prima, probabile | Dopo i costi, caso peggiore |
|---|---|---|---|---|---|
| SNDK | aperta | 1.151 | 0,13 | +0,07 (+0,04; +0,09) | −0,15 (−0,18; −0,11) |
| SNDK | chiusa | 3.489 | 0,29 | +0,06 (+0,03; +0,08) | −0,31 (−0,34; −0,28) |
| NVDA | aperta | 996 | 0,27 | +0,04 (−0,00; +0,08) | −0,31 (−0,35; −0,27) |
| NVDA | chiusa | 3.109 | 0,49 | +0,07 (+0,04; +0,11) | −0,47 (−0,51; −0,43) |
| MSTR | aperta | 1.290 | 0,16 | +0,06 (+0,03; +0,09) | −0,19 (−0,21; −0,16) |
| MSTR | chiusa | 3.880 | 0,31 | +0,08 (+0,05; +0,10) | −0,31 (−0,34; −0,29) |
| MU | aperta | 1.234 | 0,16 | +0,04 (+0,01; +0,07) | −0,19 (−0,22; −0,16) |
| MU | chiusa | 3.809 | 0,31 | +0,04 (+0,01; +0,07) | −0,35 (−0,38; −0,32) |
| QQQ | aperta | 911 | 0,42 | +0,04 (−0,02; +0,11) | −0,42 (−0,49; −0,36) |
| QQQ | chiusa | 3.139 | 0,62 | +0,04 (+0,01; +0,08) | −0,60 (−0,63; −0,55) |
| TSLA | aperta | 1.079 | 0,24 | +0,01 (−0,03; +0,05) | −0,30 (−0,34; −0,27) |
| TSLA | chiusa | 3.081 | 0,51 | +0,09 (+0,06; +0,13) | −0,47 (−0,51; −0,43) |

A borsa aperta si perde meno, perché gli stop sono più lontani e i costi pesano la metà circa. Prima dei costi non c'è una differenza chiara. Resta comunque in perdita.

## 6. Quanto dovrebbe costare per andare in pari
Costo totale per lato, conto probabile, tutti i segnali. È una stima: con costi diversi cambierebbero un po' anche le uscite.

| BTC | ETH | SOL | XAU | SNDK | NVDA | MSTR | MU | QQQ | TSLA |
|---|---|---|---|---|---|---|---|---|---|
| 0,001% | 0,006% | 0,009% | 0,003% | 0,016% | 0,010% | 0,019% | 0,009% | 0,005% | 0,011% |

Oggi è 0,07%. Con il cashback del 30% sarebbe circa 0,052%: ancora lontano.

## 7. Combinazioni
191 combinazioni di titolo, comportamento, voto, lato e borsa aperta o chiusa con abbastanza segnali. In utile nei primi due terzi: **nessuna**, quindi nessuna da verificare.

## Cosa regge
- La perdita dopo i costi: ogni titolo, ogni mese, scelta e verifica, con gli intervalli lontani da zero.
- Il motivo: costi grandi rispetto alla distanza dello stop.

## Cosa può essere caso
- Il piccolo vantaggio prima dei costi. Dipende da come si ricostruisce il minuto, e per le azioni la verifica copre meno di tre mesi.
- La classifica tra i titoli e i valori vicini a zero con stop da 1% in su: pochi segnali, e la soglia è stata scelta tra sei.

## Limiti
- **Slittamento**: misurato una sola volta, circa 2 ore a borsa aperta e mezz'ora di notte. Il book del passato non si conosce. Nei movimenti veloci, nei fine settimana e quando scatta uno stop può costare di più: il risultato vero può essere peggiore.
- Azioni, QQQ e oro hanno meno di un anno di storia, un solo periodo di mercato.
- I livelli disegnati a mano non sono compresi.
- Non sono provate regole diverse.

## Cosa ne segue
Cambiare titolo non risolve. Se si vuole continuare, la strada più sensata è provare segnali con stop da 1% in su su MSTR, SNDK e TSLA nella Prova, e contare solo i dati dopo il 29/12/2026: quelli di prima sono già stati guardati.
