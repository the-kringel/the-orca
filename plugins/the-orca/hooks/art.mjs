// The cast in pixels: every player is Pixel Clawd, as in the original savvy-progress
// (claude-kit), on its 30×28 grid. The Claude section wears the original costumes, the
// Gemini section the fork's Neon ravers; the orca, Blob Ross and the pirate scout fill the rest.
// Shared by the mod (hooks/register.tsx) and the lineup generator (docs/gen-cast.mjs). Pure.

const CLAY = '#D97757'
const INK = '#1F1E1D'
const AMBER = '#f5a524'

// Tier accents from the original savvy-progress.
const TIER = { light: '#1D9E75', medium: '#378ADD', careful: '#BA7517', heavy: '#D85A30', fable: '#7F77DD' }

const stamp = (f, x, y, rows, map, cls) =>
  rows.forEach((row, dy) => [...row].forEach((ch, dx) => map[ch] && f(x + dx, y + dy, 1, 1, map[ch], cls)))

const crabBody = (f, armFront = 0, armCls) => {
  f(7, 10, 16, 12, CLAY)
  f(3, 14, 4, 4, CLAY)
  f(23, 14 + armFront, 4, 4, CLAY, armCls)
  f(9, 12, 2, 2, INK)
  f(19, 12, 2, 2, INK)
  f(7, 22, 2, 4, CLAY, 'la')
  f(17, 22, 2, 4, CLAY, 'la')
  f(11, 22, 2, 4, CLAY, 'lb')
  f(21, 22, 2, 4, CLAY, 'lb')
}

const LIME = '#B6FF00', CYAN = '#00F0FF', PINK = '#FF2BD6', UV = '#8A2BFF', YELLOW = '#FFF200', ORANGE = '#FF7A00', DARK = '#14141C'
const legWarmers = (f, a, b) => {
  f(7, 24, 2, 2, a, 'la'); f(17, 24, 2, 2, a, 'la'); f(11, 24, 2, 2, b, 'lb'); f(21, 24, 2, 2, b, 'lb')
}

const COSTUMES = {
  // NEW · the conductor: Clawd in an orca hood with a dorsal fin, a red bow tie, the baton raised.
  orca: f => {
    crabBody(f, -4, 'pr')
    stamp(f, 6, 0, [
      '........K',
      '.......KK',
      '.......KKK',
      '....KKKKKKKKKK',
      '..KKKKKKKKKKKKKK',
      '.KKKWWKKKKKKWWKKK',
      '.KKKWWWKKKKWWWKKK',
      'KKKKKKKKKKKKKKKKKK',
      'KKKKKKKKKKKKKKKKKK',
      'KK..............KK',
      'K................K',
      'K................K',
    ], { K: '#2b3a5c', W: '#ffffff' })
    stamp(f, 12, 17, ['RR.RR', 'RRRRR', 'RR.RR'], { R: '#d7263d' })
    stamp(f, 26, 2, ['...w', '..w.', '..w.', '.w..', '.w..', 'w...', 'k...'], { w: '#f5f0e1', k: '#7a4a26' }, 'pr')
  },
  // ORIGINAL light (Opus low) · racer in a helmet; runs at double pace, the checkered flag flutters.
  racer: f => {
    const t = TIER.light
    crabBody(f, -4)
    stamp(f, 6, 5, ['....rrrrrrrrrr....', '..rrrrrrwwrrrrrr..', '.rrrrrrrwwrrrrrrr.', '.rrrrrrrwwrrrrrrr.', '.rrrrrrrwwrrrrrrr.', '.kkkkkkkkkkkkkkkkr'], { r: t, w: '#F8F6F1', k: INK })
    f(25, 1, 1, 9, '#8E929A')
    stamp(f, 26, 1, ['wkwk', 'kwkw', 'wkwk'], { w: '#F8F6F1', k: INK }, 'flag')
  },
  // ORIGINAL medium (Opus medium) · chef in a toque; tosses the omelette.
  chef: f => {
    const t = TIER.medium
    crabBody(f, -4, 'pan')
    stamp(f, 6, 0, ['........lll.......', '.......lllll......', '.wwwwgwwwwwwgwwwww', 'wwwwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwwwww', 'wwwwwgwwwwwggwwwww', '.wwwwgwwwwwggwwwww', '.dddbbbbbbbbbbbbb.', '.dddbbbbbbbbbbbbb.', '.dddbbbbbbbbbbbbb.'], { w: '#F4F3EE', l: '#F7F6F2', g: '#D2D1C8', b: t, d: '#B45F43' })
    f(22, 8, 7, 2, '#4A4A48', 'pan'); f(26, 10, 1, 1, '#4A4A48', 'pan'); f(24, 7, 3, 1, '#F5B731', 'egg')
  },
  // ORIGINAL careful (Opus high) · engineer in a hard hat; the wrench turns a bolt.
  engineer: f => {
    const t = TIER.careful
    crabBody(f)
    stamp(f, 6, 4, ['.....yyyyyyyy.....', '...yyyyyhhyyyyy...', '..yyyyyyhhyyyyyy..', '..yyyyyyhhyyyyyy..', '.yyyyyyyhhyyyyyyy.', 'dddddddddddddddddd'], { y: '#F5C542', h: '#FBE08A', d: '#C99A1E' })
    f(13, 5, 4, 2, t)
    stamp(f, 0, 10, ['.s.s', 'sss.', '.s..', '.s..'], { s: '#8E929A' }, 'it')
  },
  // ORIGINAL heavy (Opus xhigh) · detective in a deerstalker; the magnifier sweeps and glints.
  detective: f => {
    const t = TIER.heavy
    crabBody(f, -4, 'it')
    stamp(f, 6, 3, ['......bbbbbb......', '....bbcbbcbbbb....', '...bbbbbbbbbbbb...', '..bcbbcbbcbbcbbb..', '.bbbbbbbbbbbbbbbb.', 'dddddddddddddddddd'], { b: '#7A4A26', c: '#A0703F', d: '#5A3519' })
    f(6, 9, 18, 1, t)
    stamp(f, 23, 1, ['.kkk.', 'k...k', 'k...k', 'k...k', '.kkk.'], { k: '#3A3A3C' }, 'it')
    f(24, 2, 3, 3, 'rgba(169,214,245,.7)', 'it'); f(25, 6, 1, 4, '#7A4A26', 'it'); f(24, 2, 1, 1, '#fff', 'gl')
  },
  // ORIGINAL fable (Fable high) · astronaut in a glass dome; floats, the antenna and the star blink.
  astronaut: f => {
    const t = TIER.fable
    crabBody(f)
    f(6, 7, 18, 1, '#E6E8EE'); f(5, 8, 1, 14, '#E6E8EE'); f(24, 8, 1, 14, '#E6E8EE'); f(6, 22, 18, 1, '#C9CCD2')
    f(6, 8, 18, 14, 'rgba(169,214,245,.32)'); f(8, 9, 2, 1, '#fff'); f(8, 10, 1, 2, '#fff')
    f(14, 4, 2, 3, '#C9CCD2'); f(14, 2, 2, 2, t, 'ant'); f(13, 18, 4, 2, t)
    f(27, 3, 1, 3, '#F5C542', 'star'); f(26, 4, 3, 1, '#F5C542', 'star')
  },
  // FORK neon-low · the Glowstick Kid.
  'neon-low': f => {
    crabBody(f, -4)
    stamp(f, 6, 3, ['.....LLLLLLL.....', '....LLPLLLPLL....', '...LLLLLLLLLLL...', '...LLPLLLPLLLL...', '...DDDDDDDDDDD...', '.LLLLLLLLLLLLLLL.', 'LLLLLLLLLLLLLLLLL'], { L: LIME, D: '#5F8F00', P: PINK })
    stamp(f, 11, 15, ['P......P', '.P....P.', '..P..P..', '...YY...', '...YYY..'], { P: PINK, Y: YELLOW })
    f(3, 16, 4, 1, CYAN)
    f(25, 1, 2, 10, LIME, 'it'); f(25, 2, 1, 7, '#F4FFD0', 'it')
    legWarmers(f, PINK, LIME)
  },
  // FORK neon-medium · the Acid Raver.
  'neon-medium': f => {
    crabBody(f, -4)
    stamp(f, 7, 4, ['.....CCCCCC.....', '...CCCCCCCCCC...', '..CCCPCCCCPCCC..', '..CCCCCCCCCCCC..', 'PPPPPPPPPPPPPPPP', 'PYPYPYPYPYPYPYPY'], { C: CYAN, P: PINK, Y: YELLOW })
    stamp(f, 12, 15, ['.YYYY.', 'YKYYKY', 'YYYYYY', 'KYYYYK', 'YKKKKY', '.YYYY.'], { Y: YELLOW, K: DARK })
    f(25, 1, 2, 10, CYAN, 'it'); f(25, 2, 1, 7, '#D8FDFF', 'it')
    f(4, 5, 2, 9, PINK, 'i2'); f(4, 6, 1, 6, '#FFD6F6', 'i2')
    legWarmers(f, CYAN, YELLOW)
  },
  // FORK neon-high · the Vinyl DJ.
  'neon-high': f => {
    crabBody(f, -4)
    stamp(f, 5, 4, ['.....MMMMMMMMMM.....', '...MM..........MM...', '..M..............M..', '.M................M.', '.M................M.', '.M................M.', 'MMM..............MMM', 'MCM..............MCM', 'MCM..............MCM', 'MCM..............MCM', 'MMM..............MMM'], { M: PINK, C: CYAN })
    stamp(f, 8, 11, ['YYYYYY..YYYYYY', 'YKYKYYYYYYKYKY', 'YKYKYY..YYKYKY', 'YYYYYY..YYYYYY'], { Y: YELLOW, K: DARK })
    f(7, 19, 16, 1, PINK); f(7, 20, 16, 1, CYAN)
    stamp(f, 23, 3, ['..CCC..', '.CkkkC.', 'CkKPKkC', 'CkPWPkC', 'CkKPKkC', '.CkkkC.', '..CCC..'], { C: CYAN, k: DARK, K: '#3A3A4C', P: PINK, W: '#FFFFFF' }, 'it')
    legWarmers(f, PINK, CYAN)
  },
  // FORK neon-xhigh · the Laser Boss.
  'neon-xhigh': f => {
    crabBody(f, -4)
    for (const [x, top, c] of [[9, 6, PINK], [11, 3, ORANGE], [13, 1, YELLOW], [15, 0, LIME], [17, 2, CYAN], [19, 5, UV]]) f(x, top, 2, 10 - top, c)
    stamp(f, 7, 10, ['GGGGGGGGGGGGGGGG', 'GVVVVGGGGGGVVVVG', 'GVKKVGGGGGGVKKVG', 'GVKKVGGGGGGVKKVG', 'GGGGGGGGGGGGGGGG'], { G: UV, V: CYAN, K: DARK })
    for (const [x, top, c] of [[9, 18, PINK], [11, 16, ORANGE], [13, 19, YELLOW], [15, 16, LIME], [17, 18, CYAN], [19, 17, UV]]) f(x, top, 2, 21 - top, c, 'eq')
    for (const [x, y] of [[27, 9], [27, 8], [28, 7], [28, 6], [29, 5], [29, 4]]) f(x, y, 1, 1, LIME, 'lz')
    for (const [x, y] of [[2, 13], [2, 12], [1, 11], [1, 10], [0, 9], [0, 8]]) f(x, y, 1, 1, PINK, 'lz')
    f(3, 16, 4, 1, LIME); f(23, 12, 4, 1, PINK)
    legWarmers(f, UV, LIME)
  },
  // NEW · Blob Ross: Clawd with the afro and a soft beard, palette low, brush raised.
  painter: f => {
    crabBody(f, -4, 'pr')
    stamp(f, 5, 0, [
      '.....aaaaaaaaaa',
      '...aaaaaaaaaaaaaa',
      '..aaaaAaaaaaaAaaaa',
      '.aaaaaaaaaaaaaaaaaa',
      'aaaAaaaaaAaaaaaaAaaa',
      'aaaaaaaaaaaaaaaaaaaa',
      'aaaaaaAaaaaaaaAaaaaa',
      'aaaaaaaaaaaaaaaaaaaa',
      'aa................aa',
      'aa................aa',
      'a..................a',
    ], { a: '#5b3a24', A: '#7a5236' })
    stamp(f, 9, 15, ['.aa.aaaaaa.aa', 'aaaaaaaaaaaaa', '.aaaaaaaaaaa.', '...aaaaaaa'], { a: '#5b3a24' })
    stamp(f, 0, 18, ['.pppppp', 'pRpYpBp', 'ppGpppp', '.ppppp'], { p: '#d9b27c', R: '#e63946', Y: '#ffd166', B: '#3a86ff', G: '#2d9d5a' })
    stamp(f, 26, 2, ['..cc', '..c.', '.e..', '.e..', 'e...', 'e...', 'e...'], { c: '#3a86ff', e: '#8b5a2b' }, 'pr')
  },
  // ORIGINAL explore · the pirate scout, kept for helpers and anything else (the stagehand seat).
  pirate: f => {
    crabBody(f)
    stamp(f, 5, 3, ['.kk..............kk.', '.kkk....kkkk....kkk.', '..kkkkkkkwwkkkkkkk..', '..kkkkkkkkkkkkkkkk..', '.gggggggggggggggggg.'], { k: '#55514C', w: '#F8F6F1', g: '#F5C542' })
    f(7, 11, 11, 1, INK); f(18, 11, 4, 3, INK)
    f(27, 6, 1, 9, '#C9CCD2', 'it'); f(26, 15, 3, 1, '#7A4A26', 'it')
  },
}

// Collects cells per class (last write wins per cell; a translucent fill lies on top),
// then writes each color as row runs merged down into rectangles.
function draw(id) {
  const solid = new Map()
  const glass = []
  const order = ['bd']
  const f = (x, y, w, h, c, cls = 'bd') => {
    if (!order.includes(cls)) order.push(cls)
    if (c.startsWith('rgba')) return void glass.push({ cls, d: `M${x} ${y}h${w}v${h}h-${w}z`, c })
    if (!solid.has(cls)) solid.set(cls, new Map())
    const cells = solid.get(cls)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cells.set(`${x + i},${y + j}`, c)
  }
  ;(COSTUMES[id] ?? COSTUMES.pirate)(f)
  const groupOf = cls => {
    const byColor = new Map()
    for (const [key, c] of solid.get(cls) ?? []) {
      const [x, y] = key.split(',').map(Number)
      if (!byColor.has(c)) byColor.set(c, new Map())
      const rows = byColor.get(c)
      rows.set(y, [...(rows.get(y) ?? []), x])
    }
    let out = ''
    for (const [c, rows] of byColor) {
      const runs = []
      for (const [y, xs] of [...rows].sort((a, b) => a[0] - b[0])) {
        xs.sort((a, b) => a - b)
        for (let i = 0; i < xs.length; ) {
          let j = i
          while (xs[j + 1] === xs[j] + 1) j++
          const open = runs.find(r => r.x === xs[i] && r.w === j - i + 1 && r.y + r.h === y)
          if (open) open.h++
          else runs.push({ x: xs[i], y, w: j - i + 1, h: 1 })
          i = j + 1
        }
      }
      out += `<path fill="${c}" d="${runs.map(r => `M${r.x} ${r.y}h${r.w}v${r.h}h-${r.w}z`).join('')}"/>`
    }
    for (const g of glass.filter(g => g.cls === cls)) out += `<path fill="${g.c}" d="${g.d}"/>`
    return out
  }
  const props = order.filter(k => !['bd', 'la', 'lb'].includes(k)).map(k => `<g class="${k}">${groupOf(k)}</g>`).join('')
  return `<g class="bd">${groupOf('bd')}${props}</g><g class="la">${groupOf('la')}</g><g class="lb">${groupOf('lb')}</g>`
}

const HAND = ['.a.a.a', '.a.a.a', '.aaaaa', 'aaaaaa', '.aaaa', '..aa']
const hand = () => `<g data-hand="" class="hd"><path fill="${AMBER}" d="${HAND.flatMap((row, y) => [...row].map((ch, x) => (ch === 'a' ? `M${x} ${y}h1v1h-1z` : ''))).join('')}"/></g>`
const BROKEN = '<path data-broken="" fill="none" stroke="#e5484d" stroke-width="1" d="M4 8l3 3-3 3 3 3-3 3 3 3"/>'

export function creature(id, state) {
  const body = draw(id)
  const run = state === 'playing' ? ' run' : ''
  const look = state === 'planned' ? ' opacity=".4"' : state === 'failed' ? ' opacity=".7"' : ''
  const inner = state === 'done' ? `<g data-bow="" transform="rotate(-10 15 26)">${body}</g>` : body
  return `<g class="c-${id}${run}"${look} shape-rendering="crispEdges">${inner}${state === 'waiting' ? hand() : ''}${state === 'failed' ? BROKEN : ''}</g>`
}

// The original CRAB_CSS and the fork's NEON_CSS, scoped to the new seat names.
export const ART_CSS = `<style>
g{transform-box:fill-box}
.run .la{animation:st .5s steps(1) infinite}.run .lb{animation:st .5s steps(1) infinite -.25s}
.run .bd{animation:bob .5s steps(1) infinite -.125s}
@keyframes st{50%{transform:translateY(-1px)}}@keyframes bob{50%{transform:translateY(1px)}}@keyframes blink{50%{opacity:.15}}
.c-astronaut.run{animation:float 1s ease-in-out infinite}
.c-astronaut.run .la,.c-astronaut.run .lb,.c-astronaut.run .bd{animation:none}
.c-astronaut.run .ant{animation:blink 1s steps(1) infinite}.c-astronaut.run .star{animation:blink .5s steps(1) infinite -.25s}
@keyframes float{50%{transform:translateY(-2px)}}
.c-detective.run .it{animation:scan 1s steps(1) infinite}.c-detective.run .gl{animation:blink 1s steps(1) infinite -.5s}
@keyframes scan{25%{transform:translate(-1px,1px)}50%{transform:translate(-2px,2px)}75%{transform:translate(-1px,1px)}}
.c-engineer.run .it{transform-origin:100% 100%;animation:twist .5s ease-in-out infinite}
@keyframes twist{50%{transform:rotate(-35deg)}}
.c-chef.run .pan{transform-origin:0 50%;animation:tilt 1s ease-in-out infinite}
.c-chef.run .egg{animation:flip 1s ease-in-out infinite}
@keyframes tilt{20%,40%{transform:rotate(-12deg)}}@keyframes flip{30%{transform:translateY(-5px) scaleY(-1)}60%{transform:translateY(0)}}
.c-racer.run .la{animation-duration:.25s}.c-racer.run .lb{animation-duration:.25s;animation-delay:-.125s}
.c-racer.run .flag{transform-origin:0 50%;animation:wave .25s steps(1) infinite}
@keyframes wave{50%{transform:skewY(-12deg) scaleX(.85)}}
.c-pirate.run .it{transform-origin:50% 100%;animation:fence .5s ease-in-out infinite}
@keyframes fence{50%{transform:rotate(25deg)}}
.c-orca.run .pr{transform-origin:0 100%;animation:baton .5s ease-in-out infinite}
.c-painter.run .pr{transform-origin:0 100%;animation:baton 1s ease-in-out infinite}
@keyframes baton{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(14deg)}}
.c-neon-low .it{filter:drop-shadow(0 0 1px #B6FF00)}.c-neon-medium .it{filter:drop-shadow(0 0 1px #00F0FF)}.c-neon-medium .i2{filter:drop-shadow(0 0 1px #FF2BD6)}.c-neon-high .it{filter:drop-shadow(0 0 1px #00F0FF)}.c-neon-xhigh .lz{filter:drop-shadow(0 0 1px #fff)}
.c-neon-low.run .it,.c-neon-medium.run .it{transform-origin:50% 100%;animation:nwave .5s ease-in-out infinite}
.c-neon-medium.run .i2{transform-origin:50% 100%;animation:nwave .5s ease-in-out infinite -.25s}
.c-neon-high.run .it{transform-origin:50% 50%;animation:nspin 1s linear infinite}
.c-neon-xhigh.run .lz{animation:blink .5s steps(1) infinite}
.c-neon-xhigh.run .eq{transform-origin:50% 100%;animation:neq .5s steps(1) infinite}
@keyframes nwave{0%,100%{transform:rotate(-16deg)}50%{transform:rotate(16deg)}}
@keyframes nspin{to{transform:rotate(360deg)}}@keyframes neq{50%{transform:scaleY(.55)}}
.hd{transform-origin:50% 100%;animation:hwave .5s ease-in-out infinite}
@keyframes hwave{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(12deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`

export function creatureSvg(id, state, size = 48) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -1 30 30" width="${size}" height="${size}">${ART_CSS}${creature(id, state)}</svg>`
}
