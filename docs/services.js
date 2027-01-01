// Données de l'appli : sur l'appareil, avec échange direct téléphone-PC par le Wi-Fi si on le demande.
window.services = (() => {
  const N = window.Natif, PC = !N && location.port === "47811", CLE = "ma-cave-appli", WEB = !N && !PC;
  let S = { docs: {}, att: {}, seq: 0, epo: "", lien: null }, avis = () => {}, vue = () => {}, occupe = false, encore = false, attente = {}, num = 0;
  let pret = false; // rien n'est écrit tant que les données n'ont pas été lues sans erreur
  const garder = () => { if (!pret) return false; const s = JSON.stringify(S); if (N) return N.ecrire(s); ecrireWeb(s); return true; };
  // iPhone : base de données du téléphone (IndexedDB), avec une copie de la veille
  const base = (mode, f) => new Promise((ok, no) => { const o = indexedDB.open(CLE, 1); o.onupgradeneeded = () => o.result.createObjectStore("c"); o.onerror = () => no(o.error); o.onsuccess = () => { const b = o.result, t = b.transaction("c", mode); let v; const q = f(t.objectStore("c")); if (q) q.onsuccess = () => { v = q.result; }; t.oncomplete = () => { b.close(); ok(v); }; t.onabort = t.onerror = () => { b.close(); no(t.error); }; }; });
  let aEcrire = null, file = null;
  const ecrireWeb = s => { aEcrire = s; file ??= (async () => { let essais = 0; while (aEcrire !== null) { const x = aEcrire; aEcrire = null; try { await base("readwrite", c => { c.put(x, "cave"); const j = new Date().toISOString().slice(0, 10), g = c.get("jour"); g.onsuccess = () => { if (g.result !== j) { c.put(x, "veille"); c.put(j, "jour"); } }; }); essais = 0; } catch { aEcrire ??= x; if (++essais > 4) { avis(false, ""); break; } await new Promise(z => setTimeout(z, 300 * essais)); } } file = null; })(); };
  const relie = () => PC || !!S.lien;
  async function envoyer(o) {
    if (PC) { const r = await fetch("/maj", { method: "POST", headers: { "x-cave": "1" }, body: JSON.stringify(o) }); if (!r.ok) throw 0; return r.json(); }
    return new Promise((ok, no) => { const id = ++num, t = setTimeout(() => { delete attente[id]; no(0); }, 15000); attente[id] = x => { clearTimeout(t); delete attente[id]; x ? ok(x) : no(0); }; N.echanger(id, S.lien.adresse, S.lien.code, JSON.stringify(o)); });
  }
  async function echange(remplace) {
    if (!relie()) return; if (occupe) { encore = true; return; } occupe = true;
    try { do { encore = false; const a = { ...S.att }, r = await envoyer({ maj: a, seq: S.seq, epo: S.epo, remplace: !!remplace }); remplace = false;
      // Programme reparti de zéro alors que la fenêtre a encore les vins : elle les lui rend
      if (PC && r.tout && S.epo && S.epo !== r.epo && Object.keys(r.docs || {}).every(k => k in a) && Object.keys(S.docs).length > Object.keys(r.docs || {}).length) { S.att = { ...S.docs, ...S.att }; S.seq = r.seq; S.epo = r.epo; garder(); encore = true; continue; }
      for (const k in a) if (JSON.stringify(S.att[k]) === JSON.stringify(a[k])) delete S.att[k];
      if (r.tout) S.docs = Object.fromEntries(Object.entries(S.att).filter(x => x[1] !== null));
      let change = r.tout; for (const [k, d] of Object.entries(r.docs || {})) { if (k in S.att) continue; if (JSON.stringify(S.docs[k] ?? null) === JSON.stringify(d)) continue; change = true; d === null ? delete S.docs[k] : S.docs[k] = d; }
      const bouge = S.seq !== r.seq || S.epo !== r.epo; S.seq = r.seq; S.epo = r.epo; if (bouge || Object.keys(a).length) garder(); if (change) { vue(S.docs); window.filet?.(); } } while (encore);
      avis(true, S.lien ? "Reliée à l’ordinateur" : ""); return true;
    } catch { avis(true, PC ? "Enregistrée dans cette fenêtre. Relance Ma-cave.exe quand tu peux." : S.lien ? "Ordinateur introuvable, tout est gardé ici" : ""); return false; } finally { occupe = false; }
  }
  function changer(id, d) { if (d === null) delete S.docs[id]; else S.docs[id] = d; if (relie()) S.att[id] = d; if (PC) garder(); else avis(garder(), S.lien ? "Reliée à l’ordinateur" : ""); clearTimeout(changer.t); changer.t = setTimeout(echange, 60); window.filet?.(); }
  return {
    PC, tel: !!N, web: WEB, fini: () => file, relie: () => !!S.lien,
    async ouvrir(a, v) { avis = a; vue = v;
      if (PC) { let s; try { s = await base("readonly", c => c.get("cave")); } catch {} if (s) try { S = { ...S, ...JSON.parse(s), lien: null }; } catch {} pret = true; if (!await echange() && !s) { pret = false; throw 0; } navigator.serviceWorker?.register("/pc-sw.js").catch(() => {}); addEventListener("pagehide", () => navigator.sendBeacon("/fin")); }
      else { const s = N ? N.lire() : await base("readonly", c => c.get("cave")); if (s) S = { ...S, ...JSON.parse(s) }; }
      pret = true;
      setInterval(() => echange(), PC ? 2500 : 4000); document.addEventListener("visibilitychange", () => document.hidden || echange()); setTimeout(echange, 300); return S.docs; },
    set: changer, delete: id => changer(id, null),
    reponse(id, t) { attente[id]?.(t ? JSON.parse(t) : null); },
    reponse64(id, b) { attente[id]?.(b ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0)))) : null); },
    async telephone(on) { const r = await fetch("/telephone", { method: "POST", headers: { "x-cave": "1" }, body: JSON.stringify({ on }) }); if (!r.ok) throw 0; return r.json(); },
    async relier(adresse, code, garderTel) { const avant = JSON.stringify(S); S.lien = { adresse, code }; S.seq = 0; S.epo = ""; S.att = garderTel ? { ...S.docs } : {}; if (await echange(garderTel)) { garder(); return true; } S = JSON.parse(avant); return false; },
    delier() { S.lien = null; S.att = {}; S.seq = 0; S.epo = ""; garder(); avis(true, ""); },
    async fichier(nom, texte) { if (N) { N.enregistrer(nom, texte); return; } if (WEB && navigator.share && navigator.maxTouchPoints > 0 && /iPhone|iPad|Android|Macintosh/.test(navigator.userAgent)) { const f = new File([texte], nom, { type: nom.endsWith(".json") ? "application/json" : "text/plain" }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === "AbortError") return false; } } } const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texte], { type: "application/json" })); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true; },
    filet(texte) { N?.filet?.(texte); }, filetQuand: () => N?.filetQuand?.() ?? "",
    imprimer() { N ? N.imprimer() : setTimeout(() => print(), 50); },
    lien(u) { N ? N.ouvrir(u) : window.open(u, "_blank", "noopener"); },
    async copier(t) { if (N) { N.copier(t); return; } await navigator.clipboard.writeText(t); },
  };
})();
// Lecture d'étiquette sur l'appareil (PaddleOCR), dans un fil séparé pour garder l'appli fluide
window.lecteur = (() => {
  let w, n = 0; const f = {};
  const lance = () => { if (w) return; w = new Worker("ocr/lecteur.js", { type: "module" }); w.onmessage = e => { const x = f[e.data.id]; delete f[e.data.id]; e.data.erreur ? x?.[1](new Error(e.data.erreur)) : x?.[0](e.data); }; w.onerror = e => { w = null; for (const k in f) { f[k][1](new Error(e.message || "lecteur")); delete f[k]; } }; };
  return async (blob, stop) => { lance(); const t = await new Promise((ok, no) => { const id = ++n; f[id] = [ok, no]; stop.addEventListener("abort", () => no({ code: "cancelled" })); w.postMessage({ id, blob }); }); return { ...window.VINS.lire(t.texte), texte: t.texte, boites: t.boites || [], l: t.l, h: t.h }; };
})();
