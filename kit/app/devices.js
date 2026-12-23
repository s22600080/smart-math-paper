// 자료가 들어오는 길 세 가지: 블루투스, USB, 연습용 가상 종이. 모두 onSample(표본), onState(상태)로 알린다.
(function (root) {
'use strict';
const SERVICE = '5a3d0001-7c1e-4b6f-9a52-6d617468706c', SAMPLE = '5a3d0002-7c1e-4b6f-9a52-6d617468706c', PING = '5a3d0003-7c1e-4b6f-9a52-6d617468706c';
const wait = ms => new Promise(r => setTimeout(r, ms));

/* 번호를 보내고, 그 번호가 되돌아올 때까지의 시간을 잰다 */
class Pinger {
  constructor(send, onRtt) { this.send = send; this.onRtt = onRtt; this.id = 0; this.at = 0; }
  start() { this.stop(); this.timer = setInterval(() => { this.id = this.id % 65535 + 1; this.at = performance.now(); Promise.resolve(this.send(this.id)).catch(() => { this.at = 0; }); }, 1000); }
  seen(echo) { if (this.at && echo === this.id) { this.onRtt(performance.now() - this.at); this.at = 0; } }
  stop() { clearInterval(this.timer); this.at = 0; }
}

class BlePaper {
  constructor(on) { this.on = on; this.kind = 'ble'; }
  static get ok() { return !!navigator.bluetooth; }
  async open() {
    this.device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
    this.name = this.device.name || 'SmartPaper';
    this.device.addEventListener('gattserverdisconnected', () => this.lost());
    this.ping = new Pinger(id => this.pingChar.writeValueWithoutResponse(new Uint8Array([id & 255, id >> 8])), this.on.rtt);
    await this.link();
  }
  async link() {
    const server = await this.device.gatt.connect(), service = await server.getPrimaryService(SERVICE);
    const c = await service.getCharacteristic(SAMPLE);
    this.pingChar = await service.getCharacteristic(PING);
    c.oncharacteristicvaluechanged = e => { const s = root.Paper.parsePacket(e.target.value); if (s) { this.ping.seen(s.echo); this.on.sample(s); } };
    await c.startNotifications();
    this.ping.start(); this.on.state('on');
  }
  async lost() {
    this.ping.stop();
    if (this.closed || this.retrying) return;
    this.retrying = true; this.on.state('retry');
    for (let i = 0; i < 8 && !this.closed; i++) {
      await wait(Math.min(5000, 500 * 2 ** i));
      if (this.closed) break;
      try { await this.link(); this.retrying = false; return; } catch { /* 다음 차례에 다시 */ }
    }
    this.retrying = false; if (!this.closed) { this.closed = true; this.on.state('off'); }
  }
  close() { this.closed = true; this.ping?.stop(); try { this.device?.gatt.disconnect(); } catch { /* 이미 끊김 */ } this.on.state('off'); }
}

class UsbPaper {
  constructor(on) { this.on = on; this.kind = 'usb'; }
  static get ok() { return !!navigator.serial; }
  async open() {
    this.port = await navigator.serial.requestPort();
    await this.port.open({ baudRate: 115200 });
    this.name = 'USB'; this.enc = new TextEncoder();
    this.ping = new Pinger(async id => { const w = this.port.writable.getWriter(); try { await w.write(this.enc.encode(`P${id}\n`)); } finally { w.releaseLock(); } }, this.on.rtt);
    this.ping.start(); this.on.state('on'); this.loop();
  }
  async loop() {
    const dec = new TextDecoder(); let buf = '';
    try {
      while (this.port.readable && !this.closed) {
        this.reader = this.port.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await this.reader.read(); if (done) break;
            buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop().slice(-200);
            for (const l of lines) { const s = root.Paper.parseLine(l); if (s) { this.ping.seen(s.echo); this.on.sample(s); } }
          }
        } finally { this.reader.releaseLock(); }
      }
    } catch { /* 선이 빠짐 */ }
    this.ping.stop(); try { await this.port.close(); } catch { /* 이미 닫힘 */ }
    this.on.state('off');
  }
  close() { this.closed = true; this.ping?.stop(); this.reader?.cancel().catch(() => {}); }
}

class PracticePaper {
  constructor(on) { this.on = on; this.kind = 'sim'; this.name = '연습용 가상 종이'; this.sim = new root.Paper.SimPaper(); this.seq = 0; }
  async open() { this.timer = setInterval(() => this.tick(), 20); this.on.state('on'); }
  tick() { this.on.sample({ faults: 0, seq: this.seq = (this.seq + 1) & 65535, ms: Math.round(performance.now()), mv: this.sim.read(), echo: 0 }); }
  bend(k) { this.sim.kappa = k; }
  /* 3초 동안 잰 것과 같은 평균을 바로 만든다 */
  quick(k) { this.sim.kappa = k; this.sim.reseat(); const a = Array.from({ length: 150 }, () => this.sim.read()); return [0, 1, 2].map(i => root.Paper.mean(a.map(x => x[i]))); }
  close() { clearInterval(this.timer); this.on.state('off'); }
}
root.Devices = { BlePaper, UsbPaper, PracticePaper };
})(globalThis);
