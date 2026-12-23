/* Startet den Spielcode in einer abgetrennten Umgebung ohne Browser, Netz und Dateien. */
import vm from "node:vm";
import { randomFillSync } from "node:crypto";
export function loadGame(html, rules) {
  const m = html.match(/<script>([\s\S]*)<\/script>/);
  if (!m) throw new Error("Spielcode nicht gefunden");
  /* Platzhalter für alles, was sonst der Browser liefert */
  const stub = new Proxy(function () {}, {
    get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === "then" ? undefined : stub,
    set: () => true, apply: () => stub, construct: () => stub, has: () => true
  });
  const buf = new Uint32Array(1024); let at = buf.length;
  const box = {
    __SRV: 1, document: stub, navigator: stub, localStorage: stub, matchMedia: () => stub, ResizeObserver: stub, IntersectionObserver: stub, AudioContext: stub,
    innerWidth: 1366, innerHeight: 760, devicePixelRatio: 1, addEventListener() {}, requestAnimationFrame() {}, setInterval() {}, clearTimeout() {}, clearInterval() {},
    setTimeout: f => { f(); return 0; }, performance: { now: () => Date.now() }, console: { log() {}, warn() {}, error() {} }, TextEncoder, TextDecoder, btoa, atob, structuredClone,
    /* echter Zufall: Zuchtergebnisse lassen sich nicht vorausberechnen */
    __rnd: () => { if (at >= buf.length - 1) { randomFillSync(buf); at = 0; } return (buf[at++] * 2097152 + (buf[at++] >>> 11)) / 9007199254740992; }
  };
  const ctx = vm.createContext(box, { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext("Math.random=__rnd;", ctx);
  new vm.Script(m[1] + "\n" + rules, { filename: "spiel.js" }).runInContext(ctx);
  return ctx.__game;
}
