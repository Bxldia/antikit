/*
 * ANTIKIT bridge: der einzige Weg vom Panel zu After Effects.
 * In AE (CEP) über window.__adobe_cep__.evalScript; im normalen Browser gibt es kein AE:
 * dann antwortet call() mit { ok: false, demo: true }.
 */
(function (root) {
  "use strict";
  var cep = root.__adobe_cep__;
  var isCEP = !!(cep && cep.evalScript);
  var LS = new RegExp("[" + String.fromCharCode(0x2028, 0x2029) + "]", "g");   // Zeilentrenner, siehe call()

  // antikit.call("name", {...}) im Host aufrufen; Antwort ist immer ein Objekt { ok, msg, ... }
  function call(name, args) {
    return new Promise(function (resolve) {
      if (!isCEP) { resolve({ ok: false, demo: true, msg: "Not inside After Effects" }); return; }
      // U+2028/U+2029 lässt JSON.stringify roh stehen; ExtendScript (ES3) liest sie als Zeilenumbruch
      // → „Unable to execute script at line 2. Syntax error“ (F-019). Darum doppelt escapen (zwei String-Ebenen).
      var script = ("antikit.call(" + JSON.stringify(String(name)) + "," + JSON.stringify(JSON.stringify(args || {})) + ")")
        .replace(LS, function (c) { return "\\\\u" + c.charCodeAt(0).toString(16); });
      cep.evalScript(script, function (res) {
        var out;
        try { out = JSON.parse(res); } catch (e) { out = { ok: false, msg: res === "EvalScript error." ? "After Effects is busy – try again" : String(res) }; }
        resolve(out);
      });
    });
  }

  // Tastenkürzel, die AE sonst selbst nimmt, solange das Panel den Fokus hat: Strg+K, Strg+1, Strg+2
  function registerKeys() {
    if (!isCEP || !cep.registerKeyEventsInterest) return;
    var mac = /Mac/i.test(root.navigator.platform || "");
    var keys = mac
      ? [40, 18, 19].map(function (k) { return { keyCode: k, metaKey: true }; })
      : [75, 49, 50].map(function (k) { return { keyCode: k, ctrlKey: true }; });
    try { cep.registerKeyEventsInterest(JSON.stringify(keys)); } catch (e) { /* ältere CEP */ }
  }

  root.AE = { isCEP: isCEP, call: call, registerKeys: registerKeys };
})(this);
