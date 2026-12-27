# Pulizia facoltativa del database

Due pulizie separate, tutte e due facoltative: le funzioni tolte a fine novembre 2026 (qui sotto) e la Prova (sezione «Prova», tolta il 30/11/2026).

A fine novembre 2026 l'app è diventata solo la strategia Apertura USA. Alcune tabelle e chiavi del database non le usa più nessuno. L'app non le cancella. Lo SQL qui sotto è **facoltativo** e va eseguito a mano su Supabase → SQL Editor.

**Cancellare è definitivo**: fai prima un backup se vuoi tenere quei dati.

## Cosa non usa più nessuno (conteggi del 29/11/2026)

| Dove | Cosa | Righe |
|---|---|---|
| tabella `wt_state` | stato dello scanner per asset | 48 |
| tabella `wt_signals` | segnali dello scanner | 1.899 |
| tabella `wt_context` | Contesto AI (e date delle trimestrali) | 0 |
| tabella `wt_range_trades` | registro dei setup di Range | 425 |
| tabella `wt_icc_signals` | segnali dell'ICC Scanner | 89 |
| `wt_meta` `icc:*` | candele, stato, universo e impostazioni dell'ICC | circa 335 |
| `wt_meta` `range:*` | titoli seguiti, stato, registro, avvisi e Prova di Range | 5 |
| `wt_meta` `macro:events` | notizie macro del Calendario | 1 |
| `wt_meta` `manual:*`, `manualp:*` | ordini manuali e Prova della pagina RSI | 0 (nessun ordine manuale aperto) |
| colonne `wt_subs.watchlist`, `wt_subs.all_alerts` | preferenze degli avvisi dello scanner | 0 iscrizioni |

**Da tenere.** Queste chiavi servono ancora alla strategia, anche se hanno nomi simili:

- `liq:*`: sezione Liquidità (docs/liquidita.md);
- `pairs`: le coppie di Bitunix;
- `spread:*`: spread all'apertura;
- `sig:*`: registrazione dei segnali;
- `mindex:*`: indice di attività.

Lo SQL qui sotto non le tocca.

## SQL

```sql
-- Wisi Trade · pulizia facoltativa dei dati delle funzioni tolte (definitivo)
begin;

delete from wt_meta where key like 'icc:%';
delete from wt_meta where key like 'range:%';
delete from wt_meta where key = 'macro:events';
delete from wt_meta where key like 'manual:%' or key like 'manualp:%';

drop table if exists wt_state;
drop table if exists wt_signals;
drop table if exists wt_context;
drop table if exists wt_range_trades;
drop table if exists wt_icc_signals;

alter table wt_subs drop column if exists watchlist;
alter table wt_subs drop column if exists all_alerts;

commit;
```

Se non lo esegui non succede niente: l'app non legge né scrive più quei dati.

## Prova (tolta il 30/11/2026)

La strategia usa solo i conti del Reale (`live`, `live:bitget`). Le righe della Prova restano nel database, ma il codice non le legge mai. Si può filtrare sulle chiavi dei conti (`ACCOUNT_KEYS` in `shared/venues.js`).

**Cosa non usa più nessuno (conteggi del 30/11/2026):**

| Dove | Cosa | Righe |
|---|---|---|
| `wt_accounts` | conti `paper` (era acceso) e `paper:bitget` | 2 |
| `wt_positions` con `mode` = `paper` | trade della Prova Bitunix (nessuno aperto) | 140 |
| `wt_positions` con `mode` = `paper:bitget` | trade della Prova Bitget | 0 |
| `wt_meta` `claim:paper:*` | prenotazioni dei titoli della Prova | 140 |
| `wt_meta` `dayset:paper:*` | impostazioni del giorno della Prova | 11 |
| `wt_meta` `sig:<giorno>:paper:*` | segnali registrati della Prova | 277 |
| `wt_meta` `active:paper` | nome della configurazione della Prova | 1 |

Restano anche dati della Prova **dentro** righe usate dal Reale. Non vanno toccati: sono solo campi in più che nessuno legge.

- `modes.paper` e `livePaper` nei confronti serali già salvati (`cmp:*`);
- le voci della Prova in `orbskip:*` e `brake:*`.

Le colonne `balance` e `start_balance` di `wt_accounts` servivano solo alla Prova. Restano: toglierle non serve.

```sql
-- Wisi Trade · pulizia facoltativa della Prova (definitivo: i trade della Prova si perdono)
begin;

delete from wt_positions where mode in ('paper', 'paper:bitget');
delete from wt_accounts where mode in ('paper', 'paper:bitget');
delete from wt_meta where key like 'claim:paper:%';
delete from wt_meta where key like 'dayset:paper:%';
delete from wt_meta where key like 'sig:%:paper:%';
delete from wt_meta where key = 'active:paper';

commit;
```

Il vincolo su `wt_accounts.mode` accetta ancora `paper`. Lasciarlo così non fa danni, e serve finché le righe della Prova ci sono.
