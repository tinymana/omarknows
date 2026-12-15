// Lists every fixed line Omar can say, in the order worth recording: node tools/lines.mjs
globalThis.window = {}; await import('../show/course.js'); await import('../show/omar.js')
const C = window.COURSE, O = window.OMAR, t = (l) => l.slice(l.indexOf('|') + 1), out = new Set()
const day = (d) => { d.lines.forEach((l) => out.add(t(l))); out.add(d.hw) }
day(C.days[0]); [O.intro, ...O.cut, ...O.back, ...O.hw, ...O.next, ...O.thinking, ...O.off].forEach((l) => out.add(t(l)))
O.mailbag.forEach((m) => out.add(t(m[1]))); C.days.slice(1).forEach(day); O.kb.forEach((k) => out.add(t(k[1])))
O.capitals.split(',').forEach((c) => out.add(c.split(':')[1] + '. Next.'))
console.log(JSON.stringify([...out]))
