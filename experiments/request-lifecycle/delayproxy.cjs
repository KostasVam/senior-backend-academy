// TCP proxy that delays every chunk by DELAY ms in each direction (one-way delay; RTT = 2*DELAY for data).
// The kernel completes the TCP handshake with the proxy at once, so the TCP SYN/SYN-ACK round trip is NOT delayed here.
// Windows timers tick at ~15.6 ms, so the last part of each delay is a short busy wait.
// usage: node delayproxy.cjs <listenPort> <targetPort> <delayMs>
const net = require('net')
const [lp, tp, d] = process.argv.slice(2).map(Number)
const now = () => Number(process.hrtime.bigint()) / 1e6
const later = (due, fn) => {
  const coarse = due - now() - 17
  const fin = () => { while (now() < due); fn() }
  if (coarse > 0) setTimeout(fin, coarse)
  else fin()
}
const pipe = (from, to) => {
  from.on('data', (b) => later(now() + d, () => to.write(b)))
  from.on('end', () => later(now() + d, () => to.end()))
  from.on('error', () => to.destroy()); to.on('error', () => from.destroy())
}
net.createServer((c) => { c.setNoDelay(true); const s = net.connect(tp, '127.0.0.1'); s.setNoDelay(true); pipe(c, s); pipe(s, c) }).listen(lp, '127.0.0.1')
