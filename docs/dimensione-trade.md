# Dimensione dei trade nel Reale con il capitale dedicato

## Regola

Il capitale dedicato si divide in parti uguali. Ogni trade ha come margine la percentuale scelta del capitale dedicato (per esempio 10% di 50 = 5 USDT, posizione da 25 USDT con leva 5x), sempre la stessa, qualunque sia il numero di posizioni già aperte.

- **Limite:** il capitale dedicato non supera mai il saldo totale dell'exchange (equity: saldo libero + margine nelle posizioni + risultato aperto).
- **Protezione:** se il saldo libero non basta per il margine del singolo trade, il trade si salta ("saldo disponibile su X insufficiente"). Non si rimpicciolisce.
- **Arrotondamento:** la quantità si arrotonda per difetto alla precisione dell'exchange, quindi il valore della posizione può essere un po' sotto (molto sotto sui titoli con prezzo alto e passo 0,01, per esempio GEV o LITE su Bitget).
- **Exchange:** la regola vale per ogni exchange (`openSignal` in `server/strategy.js`, `sizing` in `shared/opening.js`).
- **Pannello capitale:** usa la stessa base (`/api/strategy`, `src/pages/Strategy.jsx`).
- **Prova e Simulazione:** calcolano già così. La base è il saldo del conto di prova o della simulazione, che cambia solo alla chiusura dei trade.

Prove: `node tests/sizing.test.mjs` usa un Bitunix finto in cui il saldo libero scende con il margine di ogni posizione aperta:

- 10 posizioni su un conto da 58,94 USDT con 50 dedicati, tutte da 5 di margine;
- un saldo totale sotto il dedicato;
- un trade saltato perché il saldo libero non basta.

## Errore corretto (25/11/2026)

Prima, con il capitale dedicato, la base nel Reale era il saldo **libero**, cioè senza il margine già nelle posizioni aperte, e il capitale usato era `min(dedicato, libero)`. Ogni posizione aperta rimpiccioliva quelle dopo.

Verifica sui trade veri del Reale (`wt_positions`, campi `capital` e `margin` salvati all'apertura). Dedicato 50, margine 10%, leva 5x:

| Giorno · conto | Primo trade (capitale · margine) | Ultimo trade (capitale · margine) | Posizioni già aperte all'ultimo |
|---|---|---|---|
| 24/11 Bitget | 56,81 · 5,68 | 26,98 · 2,70 | 9 |
| 24/11 Bitunix | 46,43 · 4,64 | 24,19 · 2,42 | 9 |
| 23/11 Bitget | 53,59 · 5,36 | 32,76 · 3,28 | 9 |
| 23/11 Bitunix | 43,54 · 4,35 | 28,12 · 2,81 | 9 |
| 20/11 Bitunix | 43,92 · 4,39 | 23,06 · 2,31 | 9 |
| 19/11 Bitget | 53,01 · 5,30 | 21,65 · 2,16 | 9 |

- **Il trade NVDA del 24/11 (0,11 × ~157 ≈ 17 USDT)** era nel Reale di **Bitunix**: capitale 36,41, margine 3,64, con 5 posizioni già aperte (22,45 USDT di margine).
- **Perché alcuni trade di fila avevano la stessa cifra:** il saldo si leggeva una volta per controllo. I segnali dello stesso controllo avevano la stessa cifra, quelli dei controlli dopo una cifra più bassa.
- **Primo trade sotto 50 su Bitunix:** anche il primo trade del giorno su Bitunix era sotto 50 (43–46), perché il saldo libero era sotto il dedicato, per esempio per il margine delle posizioni manuali. Ora conta il saldo totale.
- **Altre cause viste:**
  - arrotondamento della quantità, per esempio GEV 8,01 e LITE 5,69 USDT su Bitget con quantità 0,01;
  - capitale dedicato che cambia ogni giorno con i risultati: per esempio Bitget a 56,81 il 24/11.
