# Wisi Trade

App personale (PWA) della strategia **Apertura USA** sui perpetual dei titoli USA, su **Bitunix** e **Bitget**. Ogni exchange è un conto a sé:
- **Simulazione:** la strategia sulle candele da 1 minuto vere dell'exchange, con lo stesso motore di Prova e Reale (`shared/engine.js`).
- **Prova:** tutto uguale, con capitale fittizio.
- **Reale:** ordini veri, bloccati finché non li sblocchi tu.

Stack: GitHub + Vercel (app e API) + Supabase (database) + cron-job.org (controllo ogni minuto e controllo veloce dell'apertura). I dati arrivano dalle API degli exchange.

---

## 1. Supabase
1. Crea un progetto su supabase.com (o usane uno esistente: tutte le tabelle iniziano con `wt_`).
2. **SQL Editor → New query:** incolla tutto `supabase/schema.sql` e premi **Run**.
3. **Project Settings → API:** copia **Project URL** e la chiave **service_role** (segreta).

## 2. Chiavi per le notifiche
Nel terminale, dentro la cartella del progetto:
```
npm install
npx web-push generate-vapid-keys
```
Copia la *Public Key* e la *Private Key*.

## 3. GitHub + Vercel
1. Carica la cartella su un nuovo repository GitHub.
2. Su Vercel: **Add New → Project**, importa il repository (Vercel riconosce Vite da solo) e fai **Deploy**.
3. In **Settings → Environment Variables** aggiungi le variabili di `.env.example`:

| Variabile | Cosa mettere |
|---|---|
| `SUPABASE_URL` | Project URL di Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | chiave service_role |
| `ADMIN_TOKEN` | una password lunga inventata da te: è il **codice di controllo** dell'app |
| `CRON_SECRET` | un'altra password lunga, per cron-job.org |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | dal punto 2 |
| `VAPID_SUBJECT` | `mailto:` + la tua email |
| `BITUNIX_API_KEY` / `BITUNIX_SECRET_KEY` | solo per il Reale su Bitunix (punto 6) |
| `BITGET_API_KEY` / `BITGET_API_SECRET` / `BITGET_API_PASSPHRASE` | solo per il Reale su Bitget (punto 6) |
| `LIVE_TRADING` | `off` (lascialo così finché provi in Prova) |

4. **Deployments → Redeploy**, così le variabili diventano attive.

## 4. cron-job.org
Due job, con `?key=IL_TUO_CRON_SECRET` alla fine dell'URL e il timeout al massimo:
1. **Controllo ogni minuto:** `https://TUA-APP.vercel.app/api/cron/tick`, ogni minuto.
2. **Controllo veloce dell'apertura:** `https://TUA-APP.vercel.app/api/cron/fast`, alle 9:29, 9:41 e 9:53 di New York, dal lunedì al venerdì.

Se cron-job.org segna "timeout" ogni tanto non è un problema: su Vercel il controllo finisce comunque. Verifica: `https://TUA-APP.vercel.app/api/health` deve rispondere `{"ok":true}`.

## 5. Primo uso
1. Apri l'app dal telefono e installala (su iPhone: Condividi → Aggiungi alla schermata Home).
2. L'app si apre sulla strategia: inserisci il codice di controllo (`ADMIN_TOKEN`).
3. In **Impostazioni** attiva le notifiche e accendi **Aperture e chiusure della strategia**.

Dalle 8:00 di New York l'app prepara i titoli (livelli di ieri e dei 5 giorni, volatilità, volume normale). Alle 9:30 parte la strategia.

## 6. Reale (quando la Prova ti convince)
1. Sull'exchange crea una API key con **solo permesso di trading, MAI prelievi** e mettila su Vercel.
2. Imposta `LIVE_TRADING=on` e fai **Redeploy**. È l'interruttore generale: con `off` non parte nessun ordine vero.
3. In **Reale** scegli l'exchange, il capitale dedicato e le regole, poi **Avvia la strategia**.
4. Ogni ordine è a mercato, in margine isolato, con lo stop loss già dentro l'ordine e verificato ogni minuto. Le uscite della strategia le gestisce l'app. Le posizioni aperte a mano sull'exchange non vengono mai toccate.

Inizia con poco capitale e controlla le prime operazioni sull'exchange.

## 7. Simulazione
1. Scegli **Simula su Bitunix** o **Simula su Bitget**. La prima volta premi **Completa lo scaricamento**: l'archivio si scarica a blocchi e riparte da dove si era fermato. Poi si aggiorna da solo fuori orario.
2. Scegli capitale, regole e periodo e premi **Avvia la simulazione**. Tocca un trade per vedere il grafico della sua giornata.
3. **Impostazioni salvate:** le salvi con un nome e le ricarichi in Prova, Reale o Simulazione.

## Prove e comandi utili
- `npm test`: tutte le prove (`tests/*.test.mjs`), nessuna chiamata vera.
- `POST /api/admin/tick` (con `Authorization: Bearer ADMIN_TOKEN`): lancia subito un controllo.

Non è consulenza finanziaria. Il trading con leva può far perdere più del capitale investito.
