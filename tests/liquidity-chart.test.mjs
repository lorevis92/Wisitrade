// Grafico e pannello di Liquidità: linee con nome e prezzo, etichette mai sovrapposte, altezze del pannello. Solo funzioni pure.
//   node tests/liquidity-chart.test.mjs
import assert from 'node:assert/strict'
const { lineTags, layoutTags, priceBlock, roomFor, TAG_H } = await import('../src/lib/tags.js'), { stops, settle, CHART_MIN } = await import('../src/lib/split.js'), { bePrice } = await import('../shared/liquidity.js')
let n = 0
const test = (name, fn) => { try { fn(); n++; console.log('OK     ', name) } catch (e) { console.log('ERRORE ', name, e.message); process.exitCode = 1 } }
const names = l => l.map(t => t.name).join(), sig = { side: 1, entry: 100, stop: 98, targets: [{ p: 106 }] }, pos = { side: 1, entry: 100, stop: 98, be: 100.13, rise: 100.23, liq: 60, target: 106, ref: true }

test('segnale: entrata, stop, pareggio e target', () => { const l = lineTags({ sig, px: 100 }); assert.equal(names(l), 'Stop,Entrata,Target,Pareggio'); assert.equal(l[3].price, bePrice(1, 100)) })
test('ordine: entrata, stop, pareggio; liquidazione solo se vicina; target solo se chiude davvero', () => {
  const o = { entry: 100, stop: 98, be: 100.1, liq: 60 }
  assert.equal(names(lineTags({ order: o, sig, px: 100 })), 'Stop,Entrata,Pareggio'); assert.equal(names(lineTags({ order: { ...o, liq: 95 }, px: 100 })), 'Stop,Entrata,Pareggio,Liquidazione'); assert.equal(names(lineTags({ order: { ...o, target: 104 }, px: 100 })), 'Stop,Entrata,Pareggio,Target')
})
test('posizione: prezzo da cui lo stop sale; target tratteggiato con «riferimento» solo da un segnale', () => {
  const l = lineTags({ pos, px: 100 }); assert.equal(names(l), 'Stop,Entrata,Pareggio,Stop sale,Target riferimento'); assert.ok(l.at(-1).dash)
  assert.equal(names(lineTags({ pos: { ...pos, target: null, side: -1 }, px: 100 })), 'Stop,Entrata,Pareggio,Stop scende'); assert.equal(names(lineTags({ pos: { ...pos, rise: null, ref: false }, px: 100 })), 'Stop,Entrata,Pareggio,Target')
})
test('segnale davanti a una posizione: il suo stop resta, ed è ancora trascinabile', () => { const l = lineTags({ sig, pos, px: 100, drag: true }); assert.equal(names(l), 'Tuo stop,Stop segnale,Entrata,Target,Pareggio'); assert.ok(l[0].drag && !l[1].drag); assert.equal(new Set(l.map(t => t.id)).size, l.length) })
test('niente aperto: nessuna linea; prezzi mancanti saltati', () => { assert.deepEqual(lineTags({}), []); assert.equal(names(lineTags({ draft: { top: 5 } })), 'Bordo alto') })
test('sei etichette nel grafico più basso, con il prezzo ovunque (anche fuori vista): quelle che restano non si toccano', () => {
  for (let H = 90; H < 420; H += 11) for (let ny = -30; ny < H + 30; ny += 5) for (const sp of [0, 1, 6, 40, 300]) {
    const b = priceBlock(ny, H), room = Math.max(1, roomFor(b, H)), l = Object.values(layoutTags([0, 1, 2, 3, 4, 5].slice(0, room).map(i => ({ id: i, y: ny + (i - 2.5) * sp })), b, H)).sort((x, z) => x.y - z.y)
    l.forEach((x, i) => { assert.ok(x.y >= TAG_H / 2 - 1e-6 && x.y <= H - TAG_H / 2 + 1e-6, `fuori ${H} ${ny} ${sp}`); if (i) assert.ok(x.y - l[i - 1].y >= TAG_H - 1e-6, `sovrapposte ${H} ${ny} ${sp}`); assert.ok(x.y + TAG_H / 2 <= Math.max(0, b.top) + 1e-6 || x.y - TAG_H / 2 >= Math.min(H, b.bottom) - 1e-6, `copre il prezzo ${H} ${ny} ${sp}`) })
  }
})
test('pannello: tre altezze in ordine, al grafico resta sempre spazio', () => { for (const H of [560, 640, 740, 915]) { const s = stops(H, 56, 150); assert.ok(s.min < s.mid && s.mid < s.max); assert.ok(H - 56 - s.max >= CHART_MIN) } const k = stops(400, 56, 150); assert.ok(k.min <= k.mid && k.mid <= k.max) })
test('pannello: dove si ferma il dito; in basso si chiude', () => {
  const s = stops(740, 56, 136)
  assert.equal(settle(s.max - 20, 0, s), 'max'); assert.equal(settle(s.mid + 30, 0, s), 'mid'); assert.equal(settle(s.min + 30, 0, s), 'min'); assert.equal(settle(s.mid + 40, -1, s), 'max'); assert.equal(settle(s.mid - 20, 1, s), 'min')
  assert.equal(settle(40, 0, s), 'close'); assert.equal(settle(s.min - 10, 0.9, s), 'close'); assert.equal(settle(s.min - 10, 0, s), 'min')
})
console.log(`${n} prove superate`)
