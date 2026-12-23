// Unión entre el móvil y el ordenador: el ordenador enseña un QR, el móvil graba y las fotos pasan solas al ordenador, que hace el cálculo.
// Las fotos van directas de un dispositivo a otro, cifradas (WebRTC). El servicio público de PeerJS solo los presenta: ve un código al azar
// y las direcciones de red, nunca las imágenes. No se usa ningún servidor intermedio (TURN), así que conviene que estén en la misma wifi.
const vendor = new URL('../../vendor/peerjs/peerjs.min.js', import.meta.url).href;
const espera = ms => new Promise(r => setTimeout(r, ms));
const alAzar = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
let libreria = null;
const carga = () => libreria ||= new Promise((ok, ko) => { const s = document.createElement('script'); s.src = vendor; s.onload = () => ok(window.peerjs.Peer); s.onerror = () => { libreria = null; s.remove(); ko(new Error('red')); }; document.head.append(s); });
async function abre(id) {
  const Peer = await carga(), op = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) Object.assign(op, { host: 'localhost', port: 9000, path: '/', secure: false }); // pruebas
  return id ? new Peer(id, op) : new Peer(op);
}

// ---------- Ordenador ----------
// Los mensajes llegan numerados: si se corta y el móvil vuelve a conectar, los repetidos se descartan.
export async function ordenador({ onEstado, onFoto, onVacia, onFin }) {
  const id = 'espai-' + alAzar(16); let parado = false, movil = null, con = null, sig = 0, cola = Promise.resolve();
  const peer = await abre(id);
  await new Promise((ok, ko) => { peer.once('open', ok); peer.once('error', ko); setTimeout(() => ko(new Error('red')), 15000); }).catch(e => { peer.destroy(); throw e; });
  peer.on('error', e => console.warn(e)); peer.on('disconnected', () => { if (!parado) setTimeout(() => { if (!parado && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500); });
  peer.on('connection', c => c.on('open', () => {
    const quien = c.metadata?.quien; if (movil && quien !== movil) { c.send({ t: 'ocupado' }); setTimeout(() => c.close(), 500); return; } // solo vale el primer móvil
    movil = quien; if (con && con !== c) con.close(); con = c; onEstado('conectado'); c.send({ t: 'hola', sig });
    c.on('data', m => { cola = cola.then(() => recibe(m)).catch(e => console.warn(e)); });
    c.on('close', () => { if (con === c) { con = null; if (!parado) onEstado('cortado'); } });
  }));
  async function recibe(m) {
    if (parado || m.n !== sig) return; sig++;
    if (m.t === 'foto') {
      const b = await createImageBitmap(new Blob([m.jpg], { type: 'image/jpeg' })), img = document.createElement('canvas'); img.width = b.width; img.height = b.height; img.getContext('2d').drawImage(b, 0, 0); b.close();
      onFoto({ img, R: Array.isArray(m.R) && m.R.length === 9 ? m.R.map(Number) : null });
    } else if (m.t === 'vacia') onVacia(); else if (m.t === 'fin') onFin();
    con?.send({ t: 'ok', n: m.n });
  }
  return { id, parar() { parado = true; peer.destroy(); } };
}

// ---------- Móvil ----------
export async function movil(id, { onEstado, onProgreso }) {
  const quien = alAzar(8), salida = []; let parado = false, con = null, n = 0, peer = null, cola = Promise.resolve(), intentos = 0, alguna = false;
  const manda = m => { try { if (con?.open) con.send(m); } catch (e) { console.warn(e); } };
  const mete = m => { m.n = n++; salida.push(m); manda(m); onProgreso?.(n - salida.length, n); };
  async function conecta() {
    while (!parado) {
      try {
        if (!peer || peer.destroyed) { peer = await abre(); await new Promise((ok, ko) => { peer.once('open', ok); peer.once('error', ko); setTimeout(() => ko(new Error('red')), 12000); }); peer.on('error', e => console.warn(e)); }
        const c = peer.connect(id, { reliable: true, metadata: { quien } });
        await new Promise((ok, ko) => {
          const t = setTimeout(() => ko(new Error('tiempo')), 12000), no = e => { clearTimeout(t); ko(e || new Error('cerrado')); };
          peer.once('error', no); c.once('close', no); c.on('data', m => {
            if (m.t === 'ocupado') { parado = true; onEstado('ocupado'); no(); }
            if (m.t === 'hola') { clearTimeout(t); peer.off('error', no); con = c; intentos = 0; alguna = true; while (salida.length && salida[0].n < m.sig) salida.shift(); salida.forEach(manda); onProgreso?.(n - salida.length, n); onEstado('conectado'); ok(); }
            if (m.t === 'ok') { while (salida.length && salida[0].n <= m.n) salida.shift(); onProgreso?.(n - salida.length, n); }
          });
        });
        await new Promise(r => { c.once('close', r); c.once('error', r); c.peerConnection?.addEventListener('connectionstatechange', () => { if (/failed|closed/.test(c.peerConnection.connectionState)) r(); }); });
        con = null; try { c.close(); } catch { } if (!parado) onEstado('cortado');
      } catch (e) { con = null; peer?.destroy(); peer = null; if (parado) return; if (++intentos >= (alguna ? 5 : 2)) { onEstado('fallo'); return; } }
      await espera(1000);
    }
  }
  conecta();
  return {
    foto(f) { cola = cola.then(async () => { const b = await new Promise(r => f.img.toBlob(r, 'image/jpeg', 0.92)); if (!parado) mete({ t: 'foto', jpg: await b.arrayBuffer(), R: f.R ? [...f.R] : null }); }); },
    vacia() { cola = cola.then(() => mete({ t: 'vacia' })); }, fin() { return cola = cola.then(() => mete({ t: 'fin' })); },
    reintenta() { intentos = 0; parado = false; conecta(); }, parar() { parado = true; peer?.destroy(); }
  };
}
