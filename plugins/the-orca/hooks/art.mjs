// The orchestra in pixels: one 24×24 sprite per cast member, drawn as one path per color.
// Shared by the mod (hooks/register.tsx) and the lineup generator (docs/gen-cast.mjs). Pure.
//
// A sprite is rows of characters; each character maps to [color, class?]. Pixels with a
// class form their own group, which ART_CSS animates while the creature plays.

const K = '#1f1e1d'
const W = '#ffffff'
const AMBER = '#f5a524'

// Each sprite: grid rows (24 wide), palette, and the creature's accent for its notes.
const SPRITES = {
  orca: {
    pal: { K: ['#34466e'], w: [W], k: [K], r: ['#d7263d'], F: ['#34466e', 'pr'], B: ['#f5f0e1', 'pr'] },
    rows: [
      '', '........KK', '.......KKK', '......KKKKK', '.....KKKKKKK', '....KKKwwKKKK', '....KKwwkKKKKK',
      '....KKKKKKKKKK.......BB', '....KKKKKKKKKK......BB', '....KKKrrrKKKK.....BB', '....KKKKrKKKKK....BB',
      '...KKKwwwwwKKKK.FFB', '..KKKKwwwwwKKKKFF', '.KKK.KwwwwwwKK', '.KK..KwwwwwwKK', '.....KwwwwwwKK',
      '.....KKwwwwwKK', '.....KKwwwwKKK', '......KKKKKKK', '.....KKK...KKK', '....KKK.....KKK',
    ],
  },
  krill: {
    pal: { p: ['#f08a7e'], P: ['#c4574b'], k: [K], t: ['#aab3bf'], S: ['#6b7480', 'pr'], y: ['#ffe066', 'sp'] },
    rows: [
      '', '', '.....................y', '...k..........k.....y.y', '....k........k.......y', '.....k......k', '......kpppppk',
      '.....ppppppppp', '....ppkpppppppp......t', '....pppppppppppp....t.t', '.....PpPpPpPpppp...t...t',
      '......ppppppppppS..t...t', '.......PpPpPpPp.S.ttttttt', '........pppppp', '.........ppppp',
      '.........p.p.pp', '........p.p.p..pp', '...............ppp', '................pp',
    ],
  },
  seal: {
    pal: { g: ['#8a9bb0'], l: ['#d3dbe5'], k: [K], n: ['#2b2b2b'], b: ['#a0522d'], s: ['#efe6cc'], o: ['#d9c08a', 'pr'] },
    rows: [
      '', '', '.......gggg', '......gggggg', '.....ggkggkgg', '.....gggnngggg', '.....ggggggggg',
      '......gggggggg.....b', '......gllllgggg....b', '.....gglllllggg...bbb', '....ggglllllgggg..bsb',
      '...gggglllllggg..bbsbb', '...gg.glllllgg..bbbsbbb', '......glllllgg.obbbsbbb', '......gllllggg..obsbb',
      '.....ggllllgggg.bbosbbb', '....gggggggggggbbbbsobbb', '...gggg....gggg.bbbsbbo', '..ggg........gg..bbbbb',
    ],
  },
  seahorse: {
    pal: { y: ['#f2b84b'], Y: ['#b9822a'], k: [K], h: ['#8b5a2b'], s: ['#fff3c4', 'pr'] },
    rows: [
      '', '.......yyy', '......yyyyy', '......ykyyyyyy', '......yyyyy.yyy', '.......yyyy',
      '.......yYyy.....hhh', '......yyYyy....h..hh', '......yyyYyy..h.s.s.h', '.....yyyYyyy.h.s.s.s.h',
      '.....yyyyYyyyhs.s.s.sh', '.....yyyYyyy.hs.s.s.sh', '......yyyYyy.hs.s.s.sh', '......yyyYy..hs.s.s.sh',
      '.......yyyy..hhhhhhhhh', '........yyy', '.........yy', '..........y', '.........yy', '........yy', '.........y',
    ],
  },
  walrus: {
    pal: { b: ['#a0785a'], B: ['#6e4f38'], k: [K], w: [W], m: ['#eadcc6'], r: ['#7a3b1a'], R: ['#a5532a'], s: ['#efe6cc'], o: ['#d9c08a', 'pr'] },
    rows: [
      '', '..................r', '..................r', '..................r', '....bbbbbb........rs', '...bbbbbbbbb......rs',
      '..bbkbbbbkbbb.....rs', '..bbbbbbbbbbb.....rs', '..bbmmmmmmbbb....rrsr', '..bbbmwmwmbbb...rRRsRr',
      '...bbbw.w.bbbb.rRRRsRRr', '...bbbw.w.bbbbo.RRRsRRr', '..bbbbbbbbbbbbbo.RRsRRr', '.bbbbbbbbbbbbbb.oRRsRr',
      '.bbbbbbbbbbbbbb.rRoRRRr', '.bbbbbbbbbbbbbbrRRRoRRRr', '.bBbbbbbbbbbBbbrRRRsoRRr', '..bbbbbbbbbbbb.rRRRsRoRr',
      '...bbbb..bbbb...rrrsrrr', '...................r',
    ],
  },
  narwhal: {
    pal: { n: ['#9fc4e8'], N: ['#5f87b0'], k: [K], w: ['#eaf3fb'], T: ['#f3ead2', 'pr'], v: ['#b5651d'], V: ['#7a3f10'] },
    rows: [
      '', '......................T', '.....................T', '....................T', '...................T',
      '..................T', '.................T..vv', '................T.vVVv', '...............T.vVVVv',
      '.......nnnnnnnT...vVv', '.....nnnnnnnnnn..vVVv', '....nnkNnnnnnnnn.vVVVVv', '...nnnnnnnNnnnnnnvVVVv',
      '...nnnwwwnnnnNnnn.vVVv', '..nnnwwwwwwnnnnnn..vv', '.nnn.wwwwwwwnnnn', 'nnn...wwwwwnnnn', 'nn.....nnnnnn', '.........nn',
    ],
  },
  'neon-low': {
    pal: { J: ['#7cf7d4'], j: ['#d8fff4'], k: [K], m: ['#5b6270'], a: ['#c9ced6'], z: ['#7cf7d4', 'pr'] },
    rows: [
      '', '', '........JJJJJJ', '......JJJJJJJJJJ', '.....JJjJJJJJJjJJ', '....JJJJkJJJJkJJJJ......a',
      '....JJJJJJJJJJJJJJ......a', '....JjJjJjJjJjJjJJ...z..a', '.....J.J.J.J.J.J.J..z.z.a', '.....J.J.J.J.J.J.JJ....za',
      '......J.J..J..J.J.......a', '.....J..J..J..J..J......a', '......J..J..J.J..J.....ma', '.......................mmm',
      '....................mmmmmm', '....................mJJmmm', '....................mmmmmm', '.....................m..m',
    ],
  },
  'neon-medium': {
    pal: { J: ['#5ce1ff'], j: ['#e0f9ff'], k: [K], w: ['#f4f6f8'], d: ['#2a3140'], L: ['#5ce1ff', 'pr'] },
    rows: [
      '', '', '........JJJJJJ', '......JJJJJJJJJJ', '.....JJjJJJJJJjJJ', '....JJJJkJJJJkJJJJ', '....JJJJJJJJJJJJJJ',
      '....JjJjJjJjJjJjJJ', '.....J.J.J.J.J.J.J', '.....J.J.J.J.J.J.J', '......J.J..J..J.J', '.....J..J..J..J..J',
      '..dddddddddddddddddddd', '..dwdwLwdwdwLwdwdwLwdd', '..dwdwLwdwdwLwdwdwLwdd', '..dwwwwwwwwwwwwwwwwwwd',
      '..dddddddddddddddddddd', '...d..................d',
    ],
  },
  'neon-high': {
    pal: { S: ['#ff5cf0'], s: ['#ffd1fb'], k: [K], d: ['#2a3140'], L: ['#ff5cf0', 'pr'], g: ['#c9ced6'] },
    rows: [
      '', '..........SS', '.........SSSS', '........SSSSSS', '.......SSSSSSSS', '.......SsSSSSsS', '.......SSSSSSSS',
      '.......SSkSSkSS', '.......SSSSSSSS', '........SSSSSS.........g', '.......S.S.S.S.S......dg',
      '......S..S.S.S..S...ddd', '.....S...S.S.S...SdddLd', '.........S.S.S..dddLdd', '........S..S..SdLddd',
      '...........S..dddd', '............dddd', '...........ddd', '..........dd',
    ],
  },
  'neon-xhigh': {
    pal: { f: ['#3e5070'], F: ['#6a80a6'], k: ['#ffffff'], L: ['#b6ff3c'], l: ['#b6ff3c', 'pr'], r: ['#ff3c7a', 'pr'] },
    rows: [
      '', '...............l', '..............l.........', '......L......l', '.....LLL....l', '......L....l', '......f...l',
      '.......f.l', '......ffff', '....ffffffff.......', '...fffFFffffff....', '..fffkkfFfffffff.f', '..fffkkfFffffffffff',
      '..ffffffFffffffff.f', '...fffffFffffff', '....fffffffff', '.......ffff', '...r', '..r', '.r',
    ],
  },
  painter: {
    pal: { a: ['#4a2c1a'], o: ['#c77dff'], k: [K], w: [W], c: ['#efe6cc'], b: ['#8ecae6'], g: ['#2d9d5a'], t: ['#7a4a1e'], G: ['#7cc36a'], e: ['#8b5a2b'], p: ['#d9b27c'], R: ['#e63946'], Y: ['#ffd166'], B: ['#3a86ff', 'pr'], h: ['#8b5a2b', 'pr'] },
    rows: [
      '...aaaaaa', '..aaaaaaaa', '.aaaaaaaaaa', '.aaaaaaaaaa.....cccccccc', '.aaoooooooa.....cbbbbbbc',
      '..oooooooooo....cbbgbbbc', '..ookooookoo....cbgggbbc', '..oooooooooo....cggggg.c', '..ooowwwwooo....cbbtbbbc',
      '...oooooooo.....cGGGGGGc', '...oooooooo.....cccccccc', '..o.o.o.o.o.o.....e..e', '.o..o.o..o..oh...e....e',
      'pp..o..o...o..hB.', 'ppR...o....o...', 'pYpp...o...o', '.pp.....o...o',
    ],
  },
  crab: {
    pal: { r: ['#e4572e'], k: [K], F: ['#3a3f47'], y: ['#ffe066', 'pr'] },
    rows: [
      '', '', '', '', '', '', '', '', '....rr..........rr', '...rrrr........rrrr', '....rr..........rr',
      '.....r..kk..kk..r', '......rrrrrrrrrr', '.....rrrrrrrrrrrr', '....rrrrrrrrrrrrrr', '....rrrrrrrrrrrrrr.F',
      '.....rrrrrrrrrrrr.FFyyyy', '....r.r.r....r.r.r', '...r.r.r......r.r.r',
    ],
  },
}

const HAND = ['.a.a.a', '.a.a.a', '.aaaaa', 'aaaaaa', '.aaaa', '..aa']
const NOTE = ['..nn', '..n.n', '..n', '.nn', 'nnn', '.n']

// Merge each row's runs of one character into `M x y h w v1 h -w z` subpaths, one path per color and class.
function paths(rows, pal, ox = 0, oy = 0) {
  const groups = new Map()
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ch = row[x]
      let end = x + 1
      while (row[end] === ch) end++
      const p = pal[ch]
      if (p) {
        const key = `${p[1] ?? ''}|${p[0]}`
        groups.set(key, (groups.get(key) ?? '') + `M${x + ox} ${y + oy}h${end - x}v1h-${end - x}z`)
      }
      x = end
    }
  })
  const byClass = new Map()
  for (const [key, d] of groups) {
    const [cls, color] = key.split('|')
    byClass.set(cls, (byClass.get(cls) ?? '') + `<path fill="${color}" d="${d}"/>`)
  }
  return [...byClass].map(([cls, p]) => (cls ? `<g class="${cls}">${p}</g>` : p)).join('')
}

// A broken string: a red zigzag across the instrument side.
const BROKEN = '<path data-broken fill="none" stroke="#e5484d" stroke-width="1" d="M14 9l2 2-2 2 2 2-2 2 2 2"/>'

export function creature(id, state) {
  const s = SPRITES[id] ?? SPRITES.crab
  const body = paths(s.rows, s.pal)
  const note = `<g class="nt">${paths(NOTE, { n: [CAST_NOTE[id] ?? K] }, 0, 0)}</g>`
  const run = state === 'playing' ? ' run' : ''
  const parts = [
    state === 'done' ? `<g data-bow transform="rotate(-12 12 22)">${body}</g>` : body,
    state === 'playing' ? note : '',
    state === 'waiting' ? `<g data-hand class="hd">${paths(HAND, { a: [AMBER] }, 18, 0)}</g>` : '',
    state === 'failed' ? BROKEN : '',
  ]
  const look = state === 'planned' ? ' opacity=".4"' : state === 'failed' ? ' opacity=".7"' : ''
  return `<g class="c-${id}${run}"${look} shape-rendering="crispEdges">${parts.join('')}</g>`
}

// Notes take each creature's accent so a playing section reads as one color.
const CAST_NOTE = {
  orca: '#34466e', krill: '#c4574b', seal: '#5f7086', seahorse: '#b9822a', walrus: '#7a3b1a', narwhal: '#5f87b0',
  'neon-low': '#2fbf9c', 'neon-medium': '#1fa8cc', 'neon-high': '#d62fc6', 'neon-xhigh': '#6fae00', painter: '#9b4fd6', crab: '#b53e1d',
}

// Periods divide one second so a once-a-second redraw keeps them in phase.
export const ART_CSS = `<style>
g{transform-box:fill-box}
.run>path,.run>g:not(.nt){animation:o-bob 1s steps(2) infinite}
.run .pr{animation:o-tap .5s steps(2) infinite}
.c-orca.run .pr{transform-origin:0 100%;animation:o-wave .5s ease-in-out infinite}
.c-seal.run .pr,.c-walrus.run .pr{animation:o-saw .5s ease-in-out infinite}
.c-narwhal.run .pr{animation:o-saw .5s ease-in-out infinite}
.c-seahorse.run .pr,.c-neon-medium.run .pr,.c-neon-xhigh.run .pr{animation:o-blink .5s steps(1) infinite}
.c-neon-low.run .pr{animation:o-blink .25s steps(1) infinite}
.run .sp{animation:o-blink .5s steps(1) infinite}
.run .nt{animation:o-rise 1s linear infinite}
.hd{transform-origin:50% 100%;animation:o-wave .5s ease-in-out infinite}
@keyframes o-bob{50%{transform:translateY(1px)}}
@keyframes o-tap{50%{transform:translateY(1px)}}
@keyframes o-saw{0%,100%{transform:translateX(-1px)}50%{transform:translateX(1px)}}
@keyframes o-wave{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(12deg)}}
@keyframes o-blink{50%{opacity:.2}}
@keyframes o-rise{0%{transform:translateY(4px);opacity:0}30%{opacity:1}100%{transform:translateY(-2px);opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`

export function creatureSvg(id, state, size = 48) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}">${ART_CSS}${creature(id, state)}</svg>`
}
