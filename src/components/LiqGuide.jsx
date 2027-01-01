// Guida della sezione Liquidità: una scheda per comportamento con il disegno a candele, la checklist e il glossario
// (metodo dal manuale «Dalla parte della liquidità»). I disegni sono schemi, non grafici veri.
import { useEffect, useState } from 'react'

import { C } from '../lib/theme.js'

const UP = C.long, DN = C.short, WARN = C.goldLight, TXT = C.slate
// candele: [apertura, massimo, minimo, chiusura]; lv = livelli; marks = [candela, testo, sopra?]; lines = entrata, stop, target
function Drawing({ d }) {
  const W = 340, H = 190, R = 80
  const vals = [...d.k.flatMap(k => [k[1], k[2]]), ...(d.lv || []).map(l => l[0]), ...Object.values(d.lines || {})]
  const lo = Math.min(...vals), hi = Math.max(...vals), y = v => 24 + (hi - v) / (hi - lo) * (H - 48), step = (W - R - 8) / d.k.length, x = i => 8 + step * (i + 0.5)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="liq-draw" role="img" aria-label={d.alt}>
      {d.box && <rect x="4" y={y(d.box[0])} width={d.box[2] ? x(d.box[2]) : W - R} height={y(d.box[1]) - y(d.box[0])} fill={TXT} opacity=".09" />}
      {(d.lv || []).map(([v, t], i) => <g key={i}><line x1="4" x2={W - R} y1={y(v)} y2={y(v)} stroke={WARN} strokeDasharray="4 3" /><text x={W - R + 4} y={y(v) + 3.5} fill={WARN} fontSize="10">{t}</text></g>)}
      {d.lines && Object.entries(d.lines).map(([t, v]) => <g key={t}><line x1={x(d.from ?? d.k.length - 2)} x2={W - R} y1={y(v)} y2={y(v)} stroke={t === 'stop' ? DN : t === 'target' ? UP : '#EDEAE2'} strokeWidth="1.5" /><text x={W - R + 4} y={y(v) + 3.5} fill={t === 'stop' ? DN : t === 'target' ? UP : '#EDEAE2'} fontSize="10">{t}</text></g>)}
      {d.k.map(([o, h, l, c], i) => { const col = c >= o ? UP : DN; return <g key={i}><line x1={x(i)} x2={x(i)} y1={y(h)} y2={y(l)} stroke={col} strokeWidth="1.5" /><rect x={x(i) - step * 0.32} width={step * 0.64} y={y(Math.max(o, c))} height={Math.max(1.5, Math.abs(y(o) - y(c)))} fill={col} /></g> })}
      {(d.marks || []).map(([i, t, top]) => <text key={t} x={x(i)} y={top ? y(d.k[i][1]) - 6 : y(d.k[i][2]) + 13} textAnchor="middle" fill="#EDEAE2" fontSize="10" fontWeight="700">{t}</text>)}
    </svg>
  )
}
const rng = [[5, 5.4, 4.8, 5.2], [5.2, 7, 5.1, 6.8], [6.8, 8, 6.6, 7.7], [7.7, 7.9, 6, 6.2], [6.2, 6.4, 4.6, 4.8], [4.8, 5, 4, 4.4], [4.4, 6.2, 4.3, 6], [6, 8, 5.9, 7.6], [7.6, 7.8, 6.1, 6.3], [6.3, 6.4, 4.1, 4.5]]
const CARDS = [
  { k: 'range', t: 'Il range', one: 'Due bordi che il prezzo rispetta: nessuno riesce a tenerlo fuori.',
    d: { alt: 'Range con due tocchi per bordo', k: rng, lv: [[8, 'bordo alto'], [4, 'bordo basso']], box: [8, 4], marks: [[2, 'tocco', true], [7, 'tocco', true], [5, 'tocco'], [9, 'tocco']] },
    see: 'Due o tre tocchi per bordo, candele più corte di prima, tentativi di uscita che rientrano. I bordi sono fasce, non righe: contano chiusure e code.',
    mean: 'Sopra il bordo alto e sotto il bordo basso si accumulano gli stop. Il prezzo prima o poi va a prenderli.',
    wait: 'Che un bordo venga bucato e che le chiusure dicano se la mossa è falsa o vera.',
    stop: 'Oltre l\'estremo della bucatura, con un piccolo margine.', target: 'Poco prima del bordo opposto.',
    out: 'Nel centro: lo stop è largo e l\'obiettivo corto. E se il range è stretto rispetto ai costi.', err: 'Operare il centro per fare numero di trade.' },
  { k: 'sweep', t: 'Sweep con rifiuto', one: 'Mossa falsa: buca il livello, prende gli stop e torna dentro.',
    d: { alt: 'Sweep dei minimi uguali con candela di conferma', k: [[7, 7.2, 5.9, 6.1], [6.1, 6.3, 5, 5.3], [5.3, 6.6, 5.2, 6.4], [6.4, 6.5, 5.2, 5.4], [5.4, 5.6, 5, 5.2], [5.2, 5.6, 3.3, 5.4], [5.4, 6.5, 5.3, 6.3], [6.3, 7.2, 6.1, 7]], lv: [[5, 'minimi ug.']], marks: [[5, 'sweep'], [6, 'conferma', true]], from: 6, lines: { entrata: 6.3, stop: 3, target: 8.4 } },
    see: 'La coda supera il livello, la candela richiude dentro. La candela dopo chiude nella direzione del rientro e non torna sull\'estremo.',
    mean: 'Gli ordini oltre il livello sono stati eseguiti e nessuno ha voluto tenere il prezzo lì.',
    wait: 'La chiusura della candela dopo. La coda è solo un\'ipotesi: il permesso è la conferma.',
    stop: 'Oltre l\'estremo della coda, con un respiro legato alla volatilità.', target: 'La liquidità opposta: massimi o minimi uguali, swing, bordo opposto. Poco prima, non «finché va».',
    out: 'Se la candela dopo è debole o torna verso lo sweep. Se il trend superiore spinge forte contro.', err: 'Entrare sulla candela che fa la coda, o prima: così lo stop da prendere è il tuo.' },
  { k: 'falso', t: 'Falso breakout del range', one: 'Mossa falsa: esce, non convince, rientra entro una o due candele.',
    d: { alt: 'Uscita dal range che rientra', k: [...rng.slice(3, 8), [7.6, 8.9, 7.5, 8.6], [8.6, 8.8, 7, 7.2], [7.2, 7.3, 5.9, 6.1]], lv: [[8, 'bordo alto'], [4, 'bordo basso']], box: [8, 4], marks: [[5, 'esce', true], [7, 'conferma']], from: 7, lines: { stop: 9.2, target: 4.4 } },
    see: 'Una chiusura fuori con corpo piccolo o senza volume particolare, poi il rientro dentro il range e una candela che conferma.',
    mean: 'Chi ha inseguito l\'uscita è rimasto intrappolato. Il range è ancora vivo.',
    wait: 'Il rientro e la candela di conferma. Non si insegue l\'uscita.',
    stop: 'Oltre l\'estremo dell\'uscita.', target: 'Poco prima del bordo opposto del range.',
    out: 'Se esce, rientra a metà ed esce di nuovo: è zona grigia, nessun permesso.', err: 'Aggiungere quantità mentre il prezzo entra ed esce.' },
  { k: 'breakout', t: 'Breakout accettato', one: 'Mossa vera: chiude oltre il livello e la candela dopo resta fuori.',
    d: { alt: 'Breakout con due chiusure fuori', k: [...rng.slice(4, 8), [7.6, 7.9, 6.9, 7.7], [7.7, 9.3, 7.6, 9.1], [9.1, 10.1, 8.8, 9.9]], lv: [[8, 'bordo rotto']], box: [8, 4, 4], marks: [[5, 'chiude fuori', true], [6, 'resta fuori']], from: 6, lines: { stop: 7.4, target: 11.6 } },
    see: 'Una candela chiude bene fuori, quella dopo resta fuori nella stessa direzione. Più livelli vicini rotti insieme valgono di più.',
    mean: 'Il mercato ha accettato prezzi nuovi. Quello che era resistenza può diventare supporto, e viceversa.',
    wait: 'Spesso conviene il retest: se la candela è già lontana dal livello, lo stop sarebbe largo.',
    stop: 'Dall\'altra parte del livello rotto, con un piccolo margine.', target: 'I prossimi massimi o minimi evidenti, poi la struttura a 1 e 4 ore.',
    out: 'Se il prezzo è già scappato o davanti c\'è subito un altro livello.', err: 'Vendere un breakout accettato perché «è salito troppo».' },
  { k: 'retest', t: 'Retest che tiene', one: 'Mossa vera: torna sul livello rotto, lo rispetta e riparte.',
    d: { alt: 'Retest del bordo rotto', k: [[7, 7.9, 6.9, 7.7], [7.7, 9.3, 7.6, 9.1], [9.1, 10, 8.9, 9.7], [9.7, 9.8, 8.8, 8.9], [8.9, 9, 8, 8.3], [8.3, 9.5, 8.2, 9.3], [9.3, 10.4, 9.2, 10.2]], lv: [[8, 'livello rotto']], marks: [[4, 'retest'], [5, 'riparte', true]], from: 5, lines: { entrata: 9.3, stop: 7.5, target: 11.6 } },
    see: 'Dopo il breakout il prezzo si allontana, torna a toccare il livello, non richiude dentro e una candela riparte.',
    mean: 'Il livello ha cambiato ruolo. È l\'entrata più ordinata dopo una rottura vera: stop vicino e invalidazione chiara.',
    wait: 'La candela che riparte. Il primo contatto con il livello non basta.',
    stop: 'Oltre il livello rotto e oltre il minimo (o massimo) del retest.', target: 'Il prossimo livello evidente nella direzione della rottura.',
    out: 'Se una candela richiude dall\'altra parte: la rottura non è stata accettata.', err: 'Entrare appena tocca, senza sapere se tiene.' },
  { k: 'bilaterale', t: 'Sweep bilaterale', one: 'Due cacce, una per lato. La direzione vera arriva per ultima.',
    d: { alt: 'Sweep sotto, sweep sopra, poi discesa accettata', k: [[5, 5.2, 2.9, 4.7], [4.7, 6.4, 4.6, 6.2], [6.2, 7.8, 6.1, 7.4], [7.4, 9.2, 7.3, 7.5], [7.5, 7.6, 5.8, 6], [6, 6.1, 4.3, 4.5], [4.5, 4.6, 3.1, 3.3], [3.3, 3.4, 2, 2.2]], lv: [[8, 'bordo alto'], [4, 'bordo basso']], box: [8, 4, 5], marks: [[0, '1° sweep'], [3, '2° sweep', true], [7, 'accettato']], from: 7, lines: { stop: 4.5 } },
    see: 'Il prezzo buca un lato del range e rientra, buca l\'altro e rientra. Solo dopo una direzione viene accettata in chiusura.',
    mean: 'Sono stati presi gli stop di tutti e due i lati: chi resta spinge dalla parte accettata.',
    wait: 'L\'accettazione. Non si indovina quale lato viene preso per primo.',
    stop: 'Dall\'altra parte del bordo rotto. Se partecipi a uno solo dei due sweep, oltre il suo estremo.', target: 'La liquidità successiva nella direzione accettata.',
    out: 'Finché le chiusure non scelgono.', err: 'Comprare il primo ago e poi mediare sul secondo.' },
  { k: 'fuori', t: 'Quando non c\'è niente', one: 'Centro del range, zona grigia, code isolate: nessun avviso, di proposito.',
    d: { alt: 'Zona grigia: esce, rientra a metà, esce di nuovo', k: [[6, 7.4, 5.9, 7.2], [7.2, 8.6, 7.1, 8.3], [8.3, 8.4, 7.5, 7.9], [7.9, 8.7, 7.7, 8.4], [8.4, 8.5, 7.6, 7.8], [7.8, 8.6, 7.6, 8.1]], lv: [[8, 'bordo']], marks: [[3, '?', true]] },
    see: 'Il prezzo entra ed esce dal bordo senza scegliere, oppure una coda lunga lontano da ogni livello, o un oscillatore «ipervenduto» da solo.',
    mean: 'Non hai un permesso. Anche un order block è solo una zona possibile, non un segnale.',
    wait: 'Una chiusura che scelga, vicino a un livello evidente.', stop: '—', target: '—', out: 'Sempre. Stare fermi due ore è una decisione, zero trade è una giornata valida.', err: 'Convincersi che un livello esiste: se devi convincerti, non esiste.' },
]
const CHECK = [
  ['Qual è il livello, e a che prezzo sta?', 'Un numero, non «la zona».'], ['Lo sweep è già sul grafico?', 'Se non c\'è ancora stato, rischi di essere tu lo stop da prendere.'],
  ['La candela di conferma è chiusa?', 'In formazione non vale.'], ['Entrata, stop e quantità: la perdita sta nel tuo rischio?', 'Prima il rischio, poi la quantità. Mai accorciare lo stop per alzare la quantità.'],
  ['Quanto ho già perso oggi?', 'Se sei al limite del giorno, si chiude.'],
]
const NEVER = ['Aggiungere quantità in perdita.', 'Allontanare o togliere lo stop: si può solo avvicinare.', 'Entrare perché un oscillatore è basso o alto.', 'Operare il centro del range.', 'Rientrare subito dopo due stop di fila: pausa e rilettura del contesto.', 'Alzare il rischio dopo qualche giornata buona.']
const GLOSS = [
  ['Liquidità', 'Ordini in attesa, soprattutto stop, oltre un livello evidente.'], ['Pool', 'Il grappolo di quegli ordini, sopra i massimi uguali o sotto i minimi uguali.'], ['Sweep', 'Il movimento che entra nel pool e fa scattare quegli ordini.'],
  ['Coda', 'La parte della candela oltre il corpo. È un tentativo, non ancora un esito.'], ['Rifiuto', 'Bucatura seguita da chiusure di nuovo dentro il livello.'], ['Accettazione', 'Chiusure che restano oltre il livello. Senza, il breakout non è vero.'],
  ['Range', 'Due bordi rispettati da più tocchi, senza accettazione fuori.'], ['Falso breakout', 'Uscita non accettata, che rientra entro poche candele.'], ['R', 'L\'unità di rischio. Se rischi 8 USDT, +1R vale +8 USDT. Nell\'app 1R comprende già i costi.'],
  ['Order block', 'L\'ultima candela opposta prima di un impulso. Zona possibile, non segnale.'], ['BOS', 'Rottura, in chiusura, dello swing che reggeva la struttura precedente.'], ['R:R netto', 'Guadagno al target diviso perdita allo stop, tolti i costi da tutte e due le parti.'],
]
const ROWS = [['see', 'Come si riconosce'], ['mean', 'Cosa significa'], ['wait', 'Cosa aspettare'], ['stop', 'Stop'], ['target', 'Target'], ['out', 'Quando stare fuori'], ['err', 'Errore tipico']]

const CardBody = ({ c }) => (
  <>
    <p className="body">{c.one}</p>
    <Drawing d={c.d} />
    <dl>{ROWS.filter(([k]) => c[k] !== '—').map(([k, t]) => <div key={k}><dt className={k === 'err' || k === 'out' ? 'down' : ''}>{t}</dt><dd>{c[k]}</dd></div>)}</dl>
  </>
)
// Una scheda sola, dentro il pannello del segnale
export const GuideCard = ({ k }) => { const c = CARDS.find(x => x.k === k); return c ? <div className="liq-guide"><CardBody c={c} /></div> : null }

export default function LiqGuide({ open }) {
  const [ck, setCk] = useState([])
  useEffect(() => { if (open) document.getElementById(`g-${open}`)?.scrollIntoView({ block: 'start' }) }, [open])
  return (
    <div className="liq-guide">
      <nav className="chips" aria-label="Schede della guida">
        {CARDS.map(c => <a key={c.k} href={`#g-${c.k}`} className={`chip ${open === c.k ? 'active' : ''}`}>{c.t}</a>)}
        <a href="#g-live" className="chip">Prezzo</a><a href="#g-titoli" className="chip">Titoli</a><a href="#g-uscita" className="chip">Uscita</a><a href="#g-prova" className="chip">Prova</a><a href="#g-auto" className="chip">Automatico</a><a href="#g-check" className="chip">Checklist</a><a href="#g-gloss" className="chip">Glossario</a>
      </nav>
      <div className="card"><p className="body" style={{ marginTop: 0 }}>La sezione segue i titoli che scegli su Bitunix, sempre a <b>5 minuti</b>, con il contesto a 1 e 4 ore.</p><p className="body" style={{ margin: 0 }}>Gli stop di tutti stanno oltre i livelli evidenti. Prima di prendere una direzione, il prezzo spesso va lì. Il metodo è uno solo: <b>aspetti che la mossa sia fatta, poi leggi la chiusura</b>. Rientra: era falsa. Resta fuori: è vera.</p></div>
      <div className="liq-cards">{CARDS.map(c => <section key={c.k} id={`g-${c.k}`} className="card liq-anchor"><h2>{c.t}</h2><CardBody c={c} /></section>)}</div>
      <section id="g-live" className="card liq-anchor">
        <h2>Prezzo in tempo reale</h2>
        <ul className="list">
          <li><b>Si muove da solo.</b> Linea del prezzo, candela in corso, prezzo in alto e profitto della posizione arrivano in diretta da Bitunix.</li>
          <li><b>m:ss sotto il prezzo.</b> È il tempo alla prossima candela, con l'ora di Bitunix.</li>
          <li><b>I segnali no.</b> Nascono solo da candele chiuse: quello che vedi muoversi non è ancora una conferma.</li>
          <li><b>Se il flusso cade</b> si ricollega da solo e intanto legge il prezzo ogni pochi secondi. Se il prezzo è fermo da troppo, un avviso rosa lo dice: non decidere su quel numero.</li>
        </ul>
      </section>
      <section id="g-titoli" className="card liq-anchor">
        <h2>Titoli e avvisi</h2>
        <ul className="list">
          <li><b>Segui.</b> L'app cerca i segnali solo sui titoli seguiti. Cercane altri con «Cerca titoli», sopra il grafico.</li>
          <li><b>Il puntino</b> accanto al nome dice che c'è un segnale attivo. Long o Short sotto il nome dice che hai una posizione aperta.</li>
          <li><b>Notifiche.</b> Di base solo i voti A e B. Più segnali nello stesso minuto arrivano in una notifica sola. Per scegliere i titoli che ti avvisano tocca «Notifiche», sotto l'elenco dei titoli. Quali segnali avvisano si sceglie in «Notifiche di…», sotto i segnali di ogni titolo: per ogni scelta vedi quanti ne avresti ricevuti negli ultimi 7 giorni. Se un segnale non ha avvisato, accanto c'è scritto perché.</li>
          <li><b>Azioni a borsa USA chiusa.</b> Su Bitunix si scambiano lo stesso, ma poco. I segnali si registrano senza notifica, se non la accendi.</li>
        </ul>
      </section>
      <section id="g-uscita" className="card liq-anchor">
        <h2>Uscita «Pareggio e segui»</h2><p className="body">Vale per long e short, sulle posizioni aperte da quando è accesa.</p>
        <ul className="list">
          <li><b>In attesa.</b> Lo stop resta quello del segnale, oltre il livello.</li>
          <li><b>Pareggio protetto.</b> Il pareggio netto è il prezzo d'entrata più le commissioni vere e lo slittamento medio. Quando il prezzo lo supera dello 0,10%, lo stop va lì.</li>
          <li><b>Sto seguendo.</b> Lo stop segue il prezzo migliore a una distanza dello 0,20%, che puoi cambiare in Regole. Non torna mai indietro. Sotto lo stop leggi a che prezzo comincerà a muoversi.</li>
          <li><b>Il target non chiude.</b> Quando viene raggiunto, lo stop si stringe a 0,15%.</li>
          <li><b>Prendi in mano.</b> L'app smette di spostare lo stop, che resta su Bitunix. Succede da solo, con un avviso, se cambi la posizione direttamente su Bitunix. Se però togli lo stop, l'app lo rimette.</li>
        </ul>
        <p className="note">Il controllo gira ogni secondo, anche ad app chiusa. Se si ferma, protegge l'ultimo stop su Bitunix e ti avviso. In un movimento molto veloce lo stop può essere eseguito un po' oltre il suo prezzo. I valori si cambiano in Regole.</p>
      </section>
      <section id="g-prova" className="card liq-anchor">
        <h2>Prova</h2><p className="body">Un conto finto da 2000 USDT, con i prezzi veri di Bitunix. È azzurra e ha la scritta PROVA sempre in vista. Non invia mai ordini.</p>
        <ul className="list">
          <li><b>Entri quando vuoi.</b> Long o Short, da un'idea tua o da un segnale. Scegli leva e margine; stop, perdita, commissioni e liquidazione sono già calcolati.</li>
          <li><b>Più posizioni insieme,</b> una per titolo, fino al massimo scelto in Regole. Il saldo è comune: il margine usato si toglie da quello libero.</li>
          <li><b>Paghi il prezzo vero.</b> Compri a quanto chiede chi vende e vendi a quanto offre chi compra: un titolo con pochi scambi costa di più, come nella realtà.</li>
          <li><b>Lo stop si muove da solo,</b> senza target. Lo stop va al pareggio, poi segue, anche ad app chiusa.</li>
          <li><b>Grafico e pannello insieme.</b> A pannello aperto il grafico si usa come sempre. Trascina la maniglia per ridurre il pannello, tenerlo a metà o quasi intero. Se una linea esce dalla vista, tocca la sua freccia.</li>
          <li><b>Trascini lo stop.</b> Prendi la sua etichetta sul grafico, guardi quanto perderesti, poi tocchi «Sposta». Da lì è manuale. Puoi anche allontanarlo: resta segnato nello storico.</li>
          <li><b>«Torna automatico»</b> tiene il più favorevole tra il tuo stop e quello calcolato.</li>
          <li><b>«Chiudi ora»</b> chiude al primo tocco. Poi l'app continua a seguire quel trade, per dirti come sarebbe finito con lo stop.</li>
          <li><b>Il cashback è a parte.</b> È il 30% delle commissioni e non entra nel saldo né nel pareggio.</li>
        </ul>
        <p className="note">Se il controllo si interrompe, l'app recupera dalle candele da 1 minuto e nel dubbio conta il caso peggiore. Lo slittamento è stimato: in un movimento violento quello vero può essere più alto.</p>
      </section>
      <section id="g-auto" className="card liq-anchor">
        <h2>Automatico</h2><p className="body">Tre posizioni, spento di base.</p>
        <ul className="list">
          <li><b>Spento.</b> Decidi tu ogni entrata.</li>
          <li><b>Solo registra.</b> Nessun ordine. Segna cosa avrebbe aperto e come sarebbe finita: serve a capire se conviene.</li>
          <li><b>Vero.</b> Apre da solo i segnali che passano le tue Regole, anche ad app chiusa, con lo stop del segnale e l'uscita «Pareggio e segui». Prima di accenderlo vedi capitale, rischio e risultati registrati.</li>
          <li><b>Non entra</b> se il segnale ha più di 2 minuti, è finito, o il prezzo si è allontanato; se c'è già una posizione su quel titolo, anche tua. Il motivo resta nello Storico.</li>
          <li><b>I limiti lo fermano.</b> Perdita del giorno: niente entrate fino a domani. Due perdite di fila oltre 0,25R: pausa. A mano restano avvisi.</li>
        </ul>
        <p className="note">Spegnerlo ferma solo le nuove entrate: le posizioni aperte restano gestite. «Chiudi tutto» le chiude a mercato, solo in questa sezione.</p>
      </section>
      <section id="g-check" className="card liq-anchor">
        <h2>Checklist prima di entrare</h2><p className="body">Se una risposta è «più o meno», non si entra.</p>
        {CHECK.map(([t, n], i) => <label key={t} className="toggle"><span>{t}<div className="note">{n}</div></span><input type="checkbox" checked={ck.includes(i)} onChange={() => setCk(x => (x.includes(i) ? x.filter(y => y !== i) : [...x, i]))} /></label>)}
        <div className={`note ${ck.length === CHECK.length ? 'up' : ''}`}>{ck.length === CHECK.length ? 'Tutte e cinque: il trade rispetta il metodo.' : `${ck.length} su ${CHECK.length}`}</div>
      </section>
      <section className="card"><h2>Mai</h2><ul className="list">{NEVER.map(x => <li key={x}>{x}</li>)}</ul></section>
      <section id="g-gloss" className="card liq-anchor"><h2>Glossario</h2><dl>{GLOSS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></section>
      <p className="note">I disegni sono schemi. Non è consulenza finanziaria: con la leva si può perdere tutto il margine anche seguendo le regole.</p>
    </div>
  )
}
