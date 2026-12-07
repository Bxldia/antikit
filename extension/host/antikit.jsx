// ANTIKIT – Host (ExtendScript) für das CEP-Panel
// Das Panel ruft antikit.call("name", "<json>") auf und bekommt immer JSON { ok, msg, ... } zurück.
// Nur ES3 (kein JSON, kein Array.indexOf/forEach). Keine \u-Escapes im Quelltext: Sonderzeichen über String.fromCharCode. Keine verketteten ?: (a ? x : b ? y : z) – ExtendScript wertet sie falsch aus.
// Notizen: [[Projekt-Setup]] · [[Easy Layers]] · [[Ausrichten]] · [[Labels]] · [[Text teilen und zusammenfügen]] · [[ANTIKIT Panel (CEP)]]

var antikit = (typeof antikit !== "undefined" && antikit) ? antikit : {};

(function (A) {
    var DOT = " " + String.fromCharCode(183) + " ", ARROW = " " + String.fromCharCode(8594) + " ";
    var API = {};

    // ---------- JSON ----------
    function q(s) {
        s = String(s); var o = '"', i, c, h;
        for (i = 0; i < s.length; i++) {
            c = s.charCodeAt(i);
            if (c === 34 || c === 92) o += "\\" + s.charAt(i);
            else if (c < 32 || c > 126) { h = c.toString(16); while (h.length < 4) h = "0" + h; o += "\\" + "u" + h; }
            else o += s.charAt(i);
        }
        return o + '"';
    }
    function J(v) {
        var t = typeof v, i, a, k;
        if (v === null || t === "undefined") return "null";
        if (t === "number") return isFinite(v) ? String(v) : "null";
        if (t === "boolean") return v ? "true" : "false";
        if (t === "string") return q(v);
        if (v instanceof Array) { a = []; for (i = 0; i < v.length; i++) a.push(J(v[i])); return "[" + a.join(",") + "]"; }
        a = []; for (k in v) if (v.hasOwnProperty(k) && typeof v[k] !== "function") a.push(q(k) + ":" + J(v[k]));
        return "{" + a.join(",") + "}";
    }
    function parse(s) { return s ? eval("(" + s + ")") : {}; }

    A.call = function (name, argsJson) {
        var args = {}, r;
        try { args = parse(argsJson) || {}; } catch (e) { args = {}; }
        if (!API.hasOwnProperty(name)) return J({ ok: false, msg: "Unknown command: " + name });
        try { r = API[name](args); }
        catch (e) { r = { ok: false, msg: "Error: " + (e && e.message ? e.message : e) + (e && e.line ? " (line " + e.line + ")" : "") }; }
        return J(r);
    };

    // ---------- Helfer ----------
    function ok(msg, extra) { var r = { ok: true, msg: msg }, k; if (extra) for (k in extra) if (extra.hasOwnProperty(k)) r[k] = extra[k]; return r; }
    function err(msg) { return { ok: false, msg: msg }; }
    function comp() { var c = app.project ? app.project.activeItem : null; return (c && c instanceof CompItem) ? c : null; }
    var NOCOMP = "Open a composition first";
    function undo(name, fn) {
        return function (a) {
            app.beginUndoGroup("Antikit: " + name);
            try { return fn(a); } finally { app.endUndoGroup(); }
        };
    }
    function byIndex(a, b) { return a.index - b.index; }
    function sel(c) { var s = c.selectedLayers, r = [], i; for (i = 0; i < s.length; i++) r.push(s[i]); return r; }
    function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
    function inP(l) { return Math.min(l.inPoint, l.outPoint); }
    function outP(l) { return Math.max(l.inPoint, l.outPoint); }
    function root() { return app.project.rootFolder; }
    function isRoot(f) { return f && f.id === root().id; }
    function childFolder(parent, name) {
        for (var i = 1; i <= parent.numItems; i++) { var it = parent.item(i); if (it instanceof FolderItem && it.name === name) return it; }
        return null;
    }
    function inside(it, folder) { var p = it.parentFolder; while (p && !isRoot(p)) { if (p.id === folder.id) return true; p = p.parentFolder; } return false; }
    function hex(rgb) { var s = "#", i, v; for (i = 0; i < 3; i++) { v = Math.round(rgb[i] * 255).toString(16).toUpperCase(); s += v.length < 2 ? "0" + v : v; } return s; }
    function rgb(h) { h = String(h || "#FFFFFF").replace("#", ""); return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255]; }
    function secs(t) { return (Math.round(t * 10) / 10) + " s"; }

    function itemType(it) {
        if (it instanceof FolderItem) return "dir";
        if (it instanceof CompItem) return "comp";
        if (it instanceof FootageItem) {
            var ms = it.mainSource;
            if (ms instanceof SolidSource) return "sol";
            if (ms instanceof PlaceholderSource) return "vid";
            if (it.hasVideo) return ms.isStill ? "img" : "vid";
            if (it.hasAudio) return "aud";
            return "img";
        }
        return "img";
    }

    // Alles, was eine Komp benutzt (auch tief in Precomps); expr = auch comp("…")/footage("…") aus Expressions
    function usedMap(c, expr) {
        var used = {}, todo = [c], byName = null;
        used[c.id] = true;
        function nameIndex() {
            if (byName) return byName; byName = {};
            for (var i = 1; i <= app.project.numItems; i++) { var it = app.project.item(i); if (!(it instanceof FolderItem)) { if (!byName[it.name]) byName[it.name] = []; byName[it.name].push(it); } }
            return byName;
        }
        function mark(it) { if (!used[it.id]) { used[it.id] = true; if (it instanceof CompItem) todo.push(it); } }
        function scan(group) {
            for (var i = 1; i <= group.numProperties; i++) {
                var p = group.property(i);
                if (!p) continue;
                if (p.propertyType === PropertyType.PROPERTY) {
                    if (p.canSetExpression && p.expression) {
                        var re = /(comp|footage)\(\s*["']([^"']+)["']\s*\)/g, m, list, k;
                        while ((m = re.exec(p.expression)) !== null) { list = nameIndex()[m[2]]; if (list) for (k = 0; k < list.length; k++) mark(list[k]); }
                    }
                } else scan(p);
            }
        }
        while (todo.length) {
            var cc = todo.pop();
            for (var i = 1; i <= cc.numLayers; i++) {
                var l = cc.layer(i);
                if (l.source) mark(l.source);
                if (expr) scan(l);
            }
        }
        return used;
    }

    var KEEP = { "Scenes": 1, "Audio": 1, "Compositions": 1 }, KEEPSUB = { "Visuals": "Scenes", "Sound Design": "Audio" };
    function isSetupFolder(f) {
        if (!(f instanceof FolderItem)) return false;
        if (isRoot(f.parentFolder) && KEEP[f.name]) return true;
        return !!(KEEPSUB[f.name] && f.parentFolder && isRoot(f.parentFolder.parentFolder) && f.parentFolder.name === KEEPSUB[f.name]);
    }

    // ---------- Zustand fürs Panel (wird regelmäßig abgefragt) ----------
    // Auto-Sortieren nimmt nur Komps, die das Panel noch nie gesehen hat (neu angelegt/importiert):
    // eine Komp, die man selbst zurück in den Stammordner zieht, bleibt dort; beim Öffnen eines Projekts wird nichts verschoben
    A._lastN = -1; A._seen = null; A._proj = null;
    function projKey() { return app.project.file ? app.project.file.fsName : "untitled"; }
    function remember() {
        var s = {}, i, it;
        for (i = 1; i <= app.project.numItems; i++) { it = app.project.item(i); if (it instanceof CompItem) s[it.id] = 1; }
        A._seen = s; A._lastN = app.project.numItems; A._proj = projKey();
    }
    API.state = function (a) {
        if (!app.project) return { ok: true, none: true };
        var p = app.project, c = comp(), moved = 0, i;
        if (A._proj !== projKey()) remember();
        else if (p.numItems !== A._lastN) { if (a.auto && A._seen) moved = sortComps(); remember(); }
        var s = c ? sel(c) : [], r = { ok: true, moved: moved, comp: c ? c.name : null, fps: c ? 1 / c.frameDuration : 30 };
        // Auswahl: für den Create-Hinweis
        var layers = [], tin = Infinity, tout = -Infinity, top = null;
        s.sort(byIndex);
        for (i = 0; i < s.length; i++) {
            tin = Math.min(tin, inP(s[i])); tout = Math.max(tout, outP(s[i]));
            if (!top) top = s[i];
            if (layers.length < 12) layers.push({ n: s[i].name, i: s[i].index, a: inP(s[i]), b: outP(s[i]), l: s[i].label, k: s[i].locked });
        }
        r.sel = { n: s.length, layers: layers, clip: top ? { name: top.name, len: secs(tout - tin) } : null, dur: c ? c.duration : 0 };
        // Projektbaum nur, wenn sich etwas geändert hat
        var sig = p.numItems + "|" + (c ? c.id + ":" + c.numLayers : "-");
        for (i = 1; i <= Math.min(p.numItems, 400); i++) sig += "," + p.item(i).id + ":" + (isRoot(p.item(i).parentFolder) ? 0 : p.item(i).parentFolder.id);
        r.sig = sig;
        if (a.sig !== sig) r.tree = tree(c);
        if (A._done) { r.done = A._done; A._done = null; }   // Ergebnis von Kamera/Licht (Dialog)
        return r;
    };
    function tree(c) {
        var p = app.project, used = c ? usedMap(c, false) : {}, out = [], i, it;
        for (i = 1; i <= p.numItems && out.length < 300; i++) {
            it = p.item(i);
            out.push({ id: it.id, n: it.name, t: itemType(it), p: isRoot(it.parentFolder) ? 0 : it.parentFolder.id, use: !!used[it.id], live: !!(c && it.id === c.id) });
        }
        return out;
    }

    // ---------- Setup ----------
    function sortComps() {
        var co = childFolder(root(), "Compositions"), n = 0, i, it, list = [];
        if (!co) return 0;
        for (i = 1; i <= app.project.numItems; i++) { it = app.project.item(i); if (it instanceof CompItem && isRoot(it.parentFolder) && !A._seen[it.id]) list.push(it); }
        if (!list.length) return 0;
        app.beginUndoGroup("Antikit: Auto-sort comps");
        try { for (i = 0; i < list.length; i++) { list[i].parentFolder = co; n++; } } finally { app.endUndoGroup(); }
        return n;
    }

    API.folders = undo("Folders", function () {
        var made = 0, moved = 0, i, it, list = [];
        function dir(name, parent) {
            var f = childFolder(parent || root(), name);
            if (!f) { f = app.project.items.addFolder(name); if (parent) f.parentFolder = parent; made++; }
            return f;
        }
        var sc = dir("Scenes"); dir("Visuals", sc);
        var au = dir("Audio"); dir("Sound Design", au);
        var co = dir("Compositions");
        for (i = 1; i <= app.project.numItems; i++) { it = app.project.item(i); if (it instanceof CompItem && it.parentFolder.id !== co.id && !inside(it, co)) list.push(it); }
        for (i = 0; i < list.length; i++) { list[i].parentFolder = co; moved++; }
        remember();
        if (!made && !moved) return ok("Folders already set up", { same: true });
        return ok((made ? plural(made, "folder", "folders") + " created" : "Folders already there") + (moved ? DOT + plural(moved, "comp", "comps") + ARROW + "Compositions" : ""));
    });

    // Clean up: alles, was die aktive Komp (auch über Precomps und Expressions) nicht benutzt; Setup-Ordner bleiben
    var WHAT = { comp: ["comp", "comps"], vid: ["video", "videos"], img: ["image", "images"], aud: ["audio file", "audio files"], sol: ["solid", "solids"], dir: ["empty folder", "empty folders"] };
    function cleanPlan(c) {
        var used = usedMap(c, true), p = app.project, del = {}, list = [], i, it, again = true;
        for (i = 1; i <= p.numItems; i++) { it = p.item(i); if (!(it instanceof FolderItem) && !used[it.id]) { del[it.id] = true; list.push(it); } }
        // Ordner, die danach leer sind (außer Setup-Ordnern), auch löschen
        while (again) {
            again = false;
            for (i = 1; i <= p.numItems; i++) {
                it = p.item(i);
                if (!(it instanceof FolderItem) || del[it.id] || isSetupFolder(it)) continue;
                var empty = true;
                for (var k = 1; k <= it.numItems; k++) if (!del[it.item(k).id]) { empty = false; break; }
                if (empty) { del[it.id] = true; list.push(it); again = true; }
            }
        }
        return { del: del, list: list };
    }
    API.cleanCount = function () {
        var c = comp(); if (!c) return err("Open the comp you want to keep in the timeline");
        var plan = cleanPlan(c), cnt = {}, i, t, parts = [], order = ["comp", "vid", "img", "aud", "sol", "dir"];
        for (i = 0; i < plan.list.length; i++) { t = itemType(plan.list[i]); cnt[t] = (cnt[t] || 0) + 1; }
        for (i = 0; i < order.length; i++) if (cnt[order[i]]) parts.push(cnt[order[i]] + " " + WHAT[order[i]][cnt[order[i]] === 1 ? 0 : 1]);
        return ok(parts.join(", "), { n: plan.list.length, comp: c.name });
    };
    API.clean = undo("Clean up", function () {
        var c = comp(); if (!c) return err("Open the comp you want to keep in the timeline");
        var plan = cleanPlan(c), n = 0, i, it, items = [], dirs = [];
        if (!plan.list.length) return ok("Nothing unused " + String.fromCharCode(8211) + " project is clean", { same: true });
        // Vorher merken, was was ist: gelöschte Objekte sind danach „invalid“ und dürfen nicht mehr angefasst werden
        for (i = 0; i < plan.list.length; i++) {
            it = plan.list[i];
            if (it instanceof FolderItem) dirs.push({ it: it, top: !plan.del[it.parentFolder.id] }); else items.push(it);
        }
        // erst Elemente, dann nur die obersten zu löschenden Ordner (ein Ordner nimmt seine Unterordner mit)
        for (i = 0; i < items.length; i++) { items[i].remove(); n++; }
        for (i = 0; i < dirs.length; i++) { if (dirs[i].top) dirs[i].it.remove(); n++; }
        remember();
        return ok(plural(n, "unused item", "unused items") + " deleted");
    });

    function nextName(base) {
        var max = 0, i, m, re = new RegExp("^" + base + "(\\d+)$");
        for (i = 1; i <= app.project.numItems; i++) { m = re.exec(app.project.item(i).name); if (m) max = Math.max(max, +m[1]); }
        return base + (max + 1);
    }

    API.precomp = undo("Precomp", function (a) {
        var c = comp(); if (!c) return err(NOCOMP);
        var s = sel(c), idx = [], i;
        if (!s.length) return err("Select layers to precompose");
        for (i = 0; i < s.length; i++) idx.push(s[i].index);
        idx.sort(function (x, y) { return x - y; });
        var name = nextName("Precomp "), nc = c.layers.precompose(idx, name, true);
        var co = a.auto ? childFolder(root(), "Compositions") : null;
        if (co) nc.parentFolder = co;
        remember();
        return ok(plural(s.length, "layer", "layers") + ARROW + name + (co ? DOT + "sorted into Compositions" : ""));
    });

    // Alle Expressions einer Ebene merken und leeren (Pfad = Indizes von der Ebene aus); putExpr setzt sie wieder
    function takeExpr(layer) {
        var out = [];
        function walk(g, path) {
            for (var i = 1; i <= g.numProperties; i++) {
                var p = g.property(i), pa; if (!p) continue;
                pa = path.concat([i]);
                if (p.propertyType === PropertyType.PROPERTY) {
                    if (p.canSetExpression && p.expression) { out.push({ path: pa, e: p.expression, on: p.expressionEnabled }); p.expression = ""; }
                } else walk(p, pa);
            }
        }
        walk(layer, []);
        return out.length ? out : null;
    }
    function putExpr(layer, list) {
        for (var i = 0; i < list.length; i++) {
            var p = layer, k;
            for (k = 0; k < list[i].path.length && p; k++) p = p.property(list[i].path[k]);
            if (p) { p.expression = list[i].e; p.expressionEnabled = list[i].on; }
        }
    }

    API.decomp = undo("Decomp", function () {
        var c = comp(); if (!c) return err(NOCOMP);
        var s = sel(c), pl = null, i;
        for (i = 0; i < s.length; i++) if (s[i].source instanceof CompItem) { pl = s[i]; break; }
        if (!pl) return err("Select a precomp layer first");
        if (pl.locked) return err("Unlock the precomp layer first");
        if (pl.timeRemapEnabled || pl.stretch !== 100) return err("Precomp layer is stretched or time-remapped " + String.fromCharCode(8211) + " Decomp would change the timing");
        var src = pl.source, map = {}, made = [], lost = [], L, sl, nin, nout, pp;
        // Nur Ebenen, die im Zeitbereich der Precomp-Ebene sichtbar sind (Quellzeit = Komp-Zeit − startTime); deren Eltern immer mit
        var pin = pl.inPoint - pl.startTime, pout = pl.outPoint - pl.startTime, use = {}, need = {}, any = false, outside = 0;
        for (i = 1; i <= src.numLayers; i++) { sl = src.layer(i); if (outP(sl) > pin + 1e-6 && inP(sl) < pout - 1e-6) { use[i] = true; any = true; } }
        if (!any) return err("Nothing inside " + src.name + " is visible in the precomp layer's time " + String.fromCharCode(8211) + " nothing changed");
        for (i = 1; i <= src.numLayers; i++) if (use[i]) { pp = src.layer(i).parent; while (pp) { if (!use[pp.index]) need[pp.index] = true; pp = pp.parent; } }
        if (pl.property("ADBE Effect Parade").numProperties) lost.push("effects");
        if (pl.property("ADBE Mask Parade").numProperties) lost.push("masks");
        if (pl.blendingMode !== BlendingMode.NORMAL) lost.push("blend mode");
        // AE kopiert in einer offenen Undo-Gruppe keine Ebenen mit Eltern oder verknüpften Expressions:
        // beides in der Precomp kurz lösen (Werte bleiben gleich), kopieren, danach auf beiden Seiten zurücksetzen
        var parents = {}, ex = {}, fail = null, k;
        for (i = 1; i <= src.numLayers; i++) { sl = src.layer(i); parents[i] = sl.parent ? sl.parent.index : 0; }
        try {
            for (i = 1; i <= src.numLayers; i++) {
                if (!use[i] && !need[i]) { outside++; continue; }
                sl = src.layer(i);
                ex[i] = takeExpr(sl);
                if (parents[i]) sl.setParentWithJump(null);
                var before = {}; for (k = 1; k <= c.numLayers; k++) before[c.layer(k).id] = 1;
                sl.copyToComp(c);
                L = null; for (k = 1; k <= c.numLayers; k++) if (!before[c.layer(k).id]) { L = c.layer(k); break; }
                if (!L) continue;
                L.startTime += pl.startTime;
                L.moveBefore(pl);
                map[i] = L; made.push({ L: L, i: i, helper: !use[i] });
            }
        } catch (e) { fail = e; }
        // Precomp wieder herstellen: Eltern ohne Sprung, Expressions
        for (i = 1; i <= src.numLayers; i++) {
            sl = src.layer(i);
            if (parents[i] && !sl.parent) sl.setParentWithJump(src.layer(parents[i]));
            if (ex[i]) putExpr(sl, ex[i]);
        }
        if (fail) { for (i = 0; i < made.length; i++) made[i].L.remove(); return err("Decomp failed: " + (fail.message || fail) + DOT + "nothing changed"); }
        // Kopien: Expressions zurück, Eltern-Verknüpfungen innerhalb der Precomp (ohne Sprung: Werte sind schon relativ)
        for (i = 0; i < made.length; i++) {
            L = made[i].L;
            if (ex[made[i].i]) putExpr(L, ex[made[i].i]);
            if (parents[made[i].i] && map[parents[made[i].i]]) L.setParentWithJump(map[parents[made[i].i]]);
        }
        // Transform der Precomp-Ebene: nicht neutral → Null mit derselben Transform, oberste Ebenen hängen daran
        var tr = pl.transform, w = src.width, h = src.height, nul = null;
        var ap = tr.anchorPoint.value, po = tr.position.value, sc = tr.scale.value;
        var animated = tr.anchorPoint.numKeys || tr.position.numKeys || tr.scale.numKeys || tr.rotation.numKeys;
        var neutral = !animated && !pl.threeDLayer && w === c.width && h === c.height && Math.abs(ap[0] - w / 2) < 0.01 && Math.abs(ap[1] - h / 2) < 0.01 &&
            Math.abs(po[0] - c.width / 2) < 0.01 && Math.abs(po[1] - c.height / 2) < 0.01 && sc[0] === 100 && sc[1] === 100 && tr.rotation.value === 0 && !pl.parent;
        if (!neutral) {
            nul = c.layers.addNull(); nul.name = src.name + " Transform"; nul.moveBefore(made.length ? made[0].L : pl);
            nul.transform.anchorPoint.setValue(ap); nul.transform.position.setValue(po); nul.transform.scale.setValue(sc); nul.transform.rotation.setValue(tr.rotation.value);
            if (pl.parent) nul.setParentWithJump(pl.parent);
            for (i = 0; i < made.length; i++) if (!made[i].L.parent) made[i].L.setParentWithJump(nul);
            if (animated) lost.push("transform animation (kept at current time)");
        }
        if (tr.opacity.value !== 100 || tr.opacity.numKeys) lost.push("opacity");
        // auf In/Out der Precomp-Ebene kürzen (erst In, dann Out – In setzen verschiebt sonst den Out-Punkt mit)
        var kept = 0;
        for (i = 0; i < made.length; i++) {
            L = made[i].L; nin = Math.max(inP(L), pl.inPoint); nout = Math.min(outP(L), pl.outPoint);
            if (nout <= nin + 1e-6) { if (made[i].helper) kept++; else L.remove(); continue; }   // Eltern außerhalb der Zeit bleiben, sonst springen die Kinder
            L.inPoint = nin; L.outPoint = nout; kept++;
        }
        var name = src.name;
        pl.remove();
        remember();
        return ok(name + " unpacked" + DOT + plural(kept, "layer", "layers") + (outside ? DOT + outside + " outside its time left out" : "") + (nul ? DOT + "transform on a null" : "") + (lost.length ? DOT + "lost: " + lost.join(", ") : ""));
    });

    function typeName(l) {
        if (l instanceof TextLayer) {
            var t = String(l.property("ADBE Text Properties").property("ADBE Text Document").value.text).replace(/[\r\n\u0003]+/g, " ");
            t = t.replace(/^\s+|\s+$/g, ""); return t.length > 30 ? t.substr(0, 30) : (t || "Text");
        }
        if (l instanceof ShapeLayer) return "Shape";
        if (l instanceof CameraLayer) return "Camera";
        if (l instanceof LightLayer) return "Light";
        if (l.nullLayer) return "Null";
        if (l.adjustmentLayer) return "Adjustment";
        var s = l.source;
        if (s instanceof CompItem) return s.name;
        if (s instanceof FootageItem) {
            if (s.mainSource instanceof SolidSource) return "Solid " + hex(s.mainSource.color);
            return String(s.name).replace(/\.[^.]+$/, "");
        }
        return l.name;
    }
    API.rename = undo("Rename", function (a) {
        var c = comp(); if (!c) return err(NOCOMP);
        var s = sel(c), name = String(a.name || "").replace(/^\s+|\s+$/g, ""), i, n = 0, fail = 0, dg = s.length > 99 ? 3 : 2;
        if (!s.length) return err("Select layers to rename");
        s.sort(byIndex);
        for (i = 0; i < s.length; i++) {
            var num = String(i + 1); while (num.length < dg) num = "0" + num;
            try { s[i].name = name ? name + " " + num : typeName(s[i]); n++; } catch (e) { fail++; }
        }
        if (name) return ok(plural(n, "layer", "layers") + ' renamed' + ARROW + '"' + name + " " + (dg === 3 ? "001" : "01") + '"' + (n > 1 ? " " + String.fromCharCode(8230) : "") + (fail ? DOT + fail + " failed" : ""));
        return ok(plural(n, "layer", "layers") + " renamed by type" + (fail ? DOT + fail + " failed" : ""));
    });

    // ---------- Create ----------
    function findSolid(color, w, h, pa, adj) {
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof FootageItem && it.mainSource instanceof SolidSource && it.width === w && it.height === h && Math.abs(it.pixelAspect - pa) < 1e-6 &&
                hex(it.mainSource.color) === hex(color) && (adj ? /^Adjustment Layer/.test(it.name) : /^Solid #/.test(it.name))) return it;
        }
        return null;
    }
    // Läuft über app.scheduleTask (siehe create): Dialog öffnen, neue Ebene suchen, an die Auswahl anpassen
    A._pend = null; A._done = null;
    A._dialog = function () {
        var P = A._pend, c, L = null, top = null, i, undos = 1;
        A._pend = null; if (!P) return;
        try {
            app.executeCommand(P.kind === "Camera" ? 2564 : 2563);   // Ebene › Neu › Kamera… / Licht…
            c = comp();
            if (c && c.id === P.cid) for (i = 1; i <= c.numLayers; i++) { if (!P.ids[c.layer(i).id] && !L) L = c.layer(i); if (c.layer(i).id === P.top) top = c.layer(i); }
            if (!L) { A._done = { ok: false, cancel: true, msg: "Cancelled " + String.fromCharCode(8211) + " nothing created" }; return; }
            if (top) {
                app.beginUndoGroup("Antikit: Fit " + P.kind);
                try { L.inPoint = P.tin; L.outPoint = P.tout; if (L.index > top.index || L.index < top.index - 1) L.moveBefore(top); } finally { app.endUndoGroup(); }
                undos = 2;
            }
            A._done = ok(P.kind + " created" + (top ? DOT + secs(P.tout - P.tin) + " like " + top.name : ""), { undos: undos });
        } catch (e) { A._done = err("Error: " + (e && e.message ? e.message : e)); }
    };
    function nextLayerName(c, base) {
        var max = 0, i, m, n;
        for (i = 1; i <= c.numLayers; i++) { n = c.layer(i).name; m = /(\d+)$/.exec(n); if (m && n.substr(0, base.length) === base) max = Math.max(max, +m[1]); }
        return base + (max + 1);
    }
    API.create = function (a) {
        var kind = String(a.kind || ""), c = comp();
        if (!c) return err(NOCOMP);
        var s = sel(c), top = null, tin = Infinity, tout = -Infinity, i, L = null, extra = "";
        s.sort(byIndex);
        for (i = 0; i < s.length; i++) { if (!top) top = s[i]; tin = Math.min(tin, inP(s[i])); tout = Math.max(tout, outP(s[i])); }

        // Kamera/Licht: AEs eigener Dialog (Typ, Voreinstellung). Direkt aus evalScript aufgerufen blockiert er das Panel, und Esc
        // bricht das Skript mit Fehlermeldung ab (F-008). Darum per scheduleTask nach dieser Antwort öffnen; das Ergebnis
        // holt das Panel mit dem nächsten state() ab. Alt+Klick = ohne Dialog mit AE-Standardwerten.
        if ((kind === "Camera" || kind === "Light") && !a.alt) {
            var ids = {}; for (i = 1; i <= c.numLayers; i++) ids[c.layer(i).id] = 1;
            A._pend = { kind: kind, cid: c.id, ids: ids, tin: tin, tout: tout, top: top ? top.id : 0 };
            A._done = null;
            app.scheduleTask("antikit._dialog()", 30, false);
            return ok(kind + " Settings open in After Effects", { pending: true });
        }
        app.beginUndoGroup("Antikit: " + kind);
        try {
            if (kind === "Camera") {
                L = c.layers.addCamera(nextLayerName(c, "Camera "), [c.width / 2, c.height / 2]);
            } else if (kind === "Light") {
                L = c.layers.addLight(nextLayerName(c, "Light "), [c.width / 2, c.height / 2]);
            } else if (kind === "Text") {
                L = c.layers.addText("Text");
                var r = L.sourceRectAtTime(c.time, false);
                L.transform.anchorPoint.setValue([r.left + r.width / 2, r.top + r.height / 2]);
                L.transform.position.setValue([c.width / 2, c.height / 2]);
                extra = ' "Text"';
            } else if (kind === "Solid" || kind === "Adjust") {
                var adj = kind === "Adjust", col = adj ? [1, 1, 1] : rgb(a.color), it = findSolid(col, c.width, c.height, c.pixelAspect, adj);
                if (it) L = c.layers.add(it, c.duration);
                else L = c.layers.addSolid(col, adj ? "Adjustment Layer" : "Solid " + hex(col), c.width, c.height, c.pixelAspect, c.duration);
                if (adj) L.adjustmentLayer = true;
                if (!adj) extra = " " + hex(col);
            } else if (kind === "Null") {
                L = c.layers.addNull(c.duration);
            } else if (kind === "Shape") {
                L = c.layers.addShape();
            } else if (!L) return err("Unknown layer type");

            // so lang wie die Auswahl und direkt darüber
            if (top) {
                L.inPoint = tin; L.outPoint = tout;   // erst In, dann Out
                if (L.index > top.index || L.index < top.index - 1) L.moveBefore(top);
            }
            var parented = 0, skipped = 0;
            if (kind === "Null" && !a.alt) {
                for (i = 0; i < s.length; i++) {
                    var inSel = false, k;
                    for (k = 0; k < s.length; k++) if (s[i].parent && s[i].parent.index === s[k].index) inSel = true;
                    if (inSel) continue;
                    if (s[i].locked) { skipped++; continue; }
                    s[i].parent = L; parented++;
                }
            }
            // Keine verketteten ?: – ExtendScript wertet a ? x : b ? y : z falsch aus (als (a ? x : b) ? y : z, getestet 2026-12-06)
            var label = kind + " layer";
            if (kind === "Adjust") label = "Adjustment layer"; else if (kind === "Null" || kind === "Camera" || kind === "Light") label = kind; else if (kind === "Text") label = "Text layer";
            var msg = label + extra + " created" + (top ? DOT + secs(tout - tin) + " like " + top.name : "");
            if (parented) msg = "Null created" + DOT + plural(parented, "layer", "layers") + " parented";
            if (skipped) msg += DOT + skipped + " locked skipped";
            return ok(msg);
        } finally { app.endUndoGroup(); }
    };

    // ---------- Align / Anchor ----------
    // Wert einer Expression an der aktuellen Zeit lesen (über einen kurzlebigen 3D-Punkt-Effekt)
    function evalOn(l, t, exprs) {
        var fx = l.property("ADBE Effect Parade").addProperty("ADBE Point3D Control"), p = fx.property(1), out = [], i, v;
        try {
            for (i = 0; i < exprs.length; i++) {
                p.expression = exprs[i];
                v = p.valueAtTime(t, false);
                if (p.expressionError) throw new Error("Expression: " + p.expressionError);
                out.push([v[0], v[1], v[2]]);
            }
        } finally { fx.remove(); }
        return out;
    }
    var PAD = "var v = X; [v[0], v[1], v.length > 2 ? v[2] : 0]";
    function toLocal(dx, dy) { return "var d = [" + dx + "," + dy + ",0]; hasParent ? sub(parent.fromComp(d), parent.fromComp([0,0,0])) : d"; }
    function shift(prop, d) {
        function add(v) { if (typeof v === "number") return v + d[0]; var r = [], i; for (i = 0; i < v.length; i++) r.push(v[i] + (d[i] || 0)); return r; }
        if (prop.numKeys) { for (var k = 1; k <= prop.numKeys; k++) prop.setValueAtKey(k, add(prop.keyValue(k))); }
        else prop.setValue(add(prop.value));
    }
    function movePos(l, d) {
        var pos = l.transform.position;
        if (pos.dimensionsSeparated) { shift(l.transform.property("ADBE Position_0"), [d[0]]); shift(l.transform.property("ADBE Position_1"), [d[1]]); }
        else shift(pos, d);
    }
    var POS = ["top left", "top", "top right", "left", "center", "right", "bottom left", "bottom", "bottom right"];
    API.align = undo("Align", function (a) {
        var c = comp(); if (!c) return err(NOCOMP);
        var p = Math.max(0, Math.min(8, Math.round(+a.p || 0))), fx = (p % 3) / 2, fy = Math.floor(p / 3) / 2, anchor = a.mode === "anchor";
        var s = sel(c), n = 0, skipped = 0, locked = 0, i, t = c.time;
        if (!s.length) return err("Select layers first");
        for (i = 0; i < s.length; i++) {
            var l = s[i];
            if (l instanceof CameraLayer || l instanceof LightLayer || (l instanceof AVLayer && !(l instanceof TextLayer) && !(l instanceof ShapeLayer) && l.source && !l.hasVideo)) { skipped++; continue; }
            if (l.locked) { locked++; continue; }
            var r = l.sourceRectAtTime(t, false);
            if (!anchor) {
                // Ecken der Ebene in Komp-Koordinaten → Box → deren Mitte auf den Zielpunkt der Komp
                // (Mitte statt Kante: auch bildfüllende Ebenen bewegen sich – Nutzer, 2026-12-06)
                var ex = [], cx, cy, k;
                for (k = 0; k < 4; k++) {
                    cx = r.left + r.width * (k % 2); cy = r.top + r.height * Math.floor(k / 2);
                    ex.push(PAD.replace("X", "toComp([" + cx + "," + cy + ",0])"));
                }
                var cs = evalOn(l, t, ex), x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
                for (k = 0; k < 4; k++) { x0 = Math.min(x0, cs[k][0]); x1 = Math.max(x1, cs[k][0]); y0 = Math.min(y0, cs[k][1]); y1 = Math.max(y1, cs[k][1]); }
                var dx = c.width * fx - (x0 + x1) / 2, dy = c.height * fy - (y0 + y1) / 2;
                if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) { n++; continue; }
                var ld = evalOn(l, t, [PAD.replace("X", "(function(){" + toLocal(dx, dy).replace("hasParent ?", "return hasParent ?") + "})()")])[0];
                movePos(l, ld);
            } else {
                // Ankerpunkt auf den Punkt der Ebene setzen; Position so ausgleichen, dass nichts springt
                var ap = l.transform.anchorPoint, old = ap.valueAtTime(t, false), nx = r.left + r.width * fx, ny = r.top + r.height * fy;
                var dA = [nx - old[0], ny - old[1], 0];
                if (Math.abs(dA[0]) < 1e-4 && Math.abs(dA[1]) < 1e-4) { n++; continue; }
                var e = "var d = sub(toComp([" + nx + "," + ny + ",0]), toComp([" + old[0] + "," + old[1] + ",0])); " +
                    "var l = hasParent ? sub(parent.fromComp(d), parent.fromComp([0,0,0])) : d; [l[0], l[1], l.length > 2 ? l[2] : 0]";
                var dp = evalOn(l, t, [e])[0];
                shift(ap, dA);
                movePos(l, dp);
            }
            n++;
        }
        var msg = (anchor ? "Anchor moved" : "Aligned to comp") + DOT + POS[p] + DOT + plural(n, "layer", "layers");
        if (locked) msg += DOT + locked + " locked skipped";
        if (skipped) msg += DOT + skipped + " skipped (camera, light, audio)";
        return n ? ok(msg) : err(locked ? "Selected layers are locked" : "Nothing to align " + String.fromCharCode(8211) + " select visible layers");
    });

    // ---------- Labels ----------
    API.label = undo("Label", function (a) {
        var n = Math.max(0, Math.min(16, Math.round(+a.n || 0))), c = comp(), i, k = 0, name = String(a.name || "label " + n);
        var s = c ? c.selectedLayers : [];
        if (s.length) { for (i = 0; i < s.length; i++) { s[i].label = n; k++; } }
        else {
            var ps = app.project.selection;
            if (!ps.length) return err(c ? "Select a layer first" : NOCOMP);
            for (i = 0; i < ps.length; i++) { ps[i].label = n; k++; }
            return ok(n ? plural(k, "item", "items") + ARROW + name : "Label removed" + DOT + plural(k, "item", "items"));
        }
        var what = k === 1 ? s[0].name : plural(k, "layer", "layers");
        return ok(n ? what + ARROW + name : "Label removed" + DOT + what);
    });

    // ---------- Eigene Labelfarben in AE (Bearbeiten › Voreinstellungen › Beschriftung) ----------
    // Farbe = 4 Bytes FF R G B, geschrieben per savePrefAsString mit $.appEncoding = "CP1252" (ohne CP1252 landen
    // UTF-8-Bytes in den Prefs – getestet 2026-12-06). Lesen geht nur über die Prefs-Datei: getPrefAsString liefert "".
    // Datei-Format: Bytes als Hex, druckbare Zeichen in Anführungszeichen, z. B. FFB5"88" = #B53838.
    var LCOL = "Label Preference Color Section 5", LTXT = "Label Preference Text Section 5";
    function prefsFile() {
        var m = /^(\d+)\.(\d+)/.exec(app.version), base = Folder.userData.fsName + "/Adobe/After Effects/", v, f;
        if (!m) return null;
        v = m[1] + "." + m[2]; f = new File(base + v + "/Adobe After Effects " + v + " Prefs-indep-general.txt");
        if (f.exists) return f;
        v = m[1] + ".0"; f = new File(base + v + "/Adobe After Effects " + v + " Prefs-indep-general.txt");
        return f.exists ? f : null;
    }
    function prefBytes(s) {   // FFB5"88" → [255, 181, 56, 56]
        var out = [], i = 0, j;
        while (i < s.length) {
            if (s.charAt(i) === '"') { j = s.indexOf('"', i + 1); if (j < 0) break; for (var k = i + 1; k < j; k++) out.push(s.charCodeAt(k) & 255); i = j + 1; }
            else if (/[0-9A-Fa-f]{2}/.test(s.substr(i, 2))) { out.push(parseInt(s.substr(i, 2), 16)); i += 2; }
            else i++;
        }
        return out;
    }
    API.labelsRead = function () {
        var f = prefsFile(), txt, lines, i, m, sec = "", cols = {}, names = {}, list = [], n, b;
        if (!f) return err("Label colors of After Effects not found");
        f.encoding = "BINARY"; if (!f.open("r")) return err("Could not read the After Effects preferences");
        try { txt = f.read(); } finally { f.close(); }
        lines = txt.split(/\r?\n/);
        for (i = 0; i < lines.length; i++) {
            m = /^\["(.*)"\]/.exec(lines[i]); if (m) { sec = m[1]; continue; }
            if (sec === LCOL && (m = /"Label Color ID 2 # (\d+)" = (.*)$/.exec(lines[i]))) { b = prefBytes(m[2]); if (b.length === 4) cols[+m[1]] = hex([b[1] / 255, b[2] / 255, b[3] / 255]); }
            if (sec === LTXT && (m = /"Label Text ID 2 # (\d+)" = (.*)$/.exec(lines[i]))) { b = prefBytes(m[2]); names[+m[1]] = String.fromCharCode.apply(null, b); }   // Namen: CP1252-Bytes, Umlaute stehen als Hex
        }
        for (n = 1; n <= 16; n++) if (cols[n]) list.push({ n: n, color: cols[n], name: names[n] || "" });
        return list.length ? ok("Label colors read", { list: list }) : err("No label colors found in the After Effects preferences");
    };
    // 0x00 und 0x22 (") schneiden den Wert in AE ab (getestet 2026-12-06) – um 1 verschieben, sieht man nicht
    function safeByte(v) { var b = Math.round(v * 255); if (b === 0) return 1; if (b === 34) return 35; return b; }
    API.labelsWrite = function (a) {
        var list = a.list || [], T = PREFType.PREF_Type_MACHINE_INDEPENDENT, old = $.appEncoding, i, n, c, k = 0;
        try {
            $.appEncoding = "CP1252";
            for (i = 0; i < list.length; i++) {
                n = Math.round(+list[i].n); c = rgb(list[i].color);
                if (!(n >= 1 && n <= 16)) continue;
                app.preferences.savePrefAsString(LCOL, "Label Color ID 2 # " + n, String.fromCharCode(255, safeByte(c[0]), safeByte(c[1]), safeByte(c[2])), T);
                if (list[i].name) app.preferences.savePrefAsString(LTXT, "Label Text ID 2 # " + n, String(list[i].name).substr(0, 31), T);
                k++;
            }
            app.preferences.saveToDisk();
        } finally { $.appEncoding = old; }
        return ok(plural(k, "label color", "label colors") + " saved in After Effects");
    };

    // ---------- Text: Split & Merge ----------
    // Plan und Regeln: [[Text teilen und zusammenfügen]]. Braucht die Zeichen-API (AE 24.3+), Merge pasteFrom (AE 25.1+).
    var BREAKS = new RegExp("[\r\n\t" + String.fromCharCode(3) + "]+", "g"), TXP = "ADBE Text Properties", LEFT = ParagraphJustification.LEFT_JUSTIFY, ELL = String.fromCharCode(8230);
    function hasCharApi() { var v = parseFloat(app.version); return v >= 24.3; }
    function isWs(c) { return c === 32 || c === 9 || c === 13 || c === 10 || c === 3 || c === 160 || c === 5760 || (c >= 8192 && c <= 8203) || c === 8232 || c === 8233 || c === 8239 || c === 8287 || c === 12288 || c === 65279; }
    // gehört das Zeichen bei i noch zum Graphem davor? (Emoji-Folgen, Hautfarben, Kombinationszeichen)
    function joins(s, i) {
        var c = s.charCodeAt(i), p = s.charCodeAt(i - 1);
        if (c >= 0xDC00 && c <= 0xDFFF) return true;                                    // zweite Hälfte eines Surrogatpaars
        if ((c >= 0x300 && c <= 0x36F) || (c >= 0x1AB0 && c <= 0x1AFF) || (c >= 0x20D0 && c <= 0x20FF) || (c >= 0xFE20 && c <= 0xFE2F)) return true;
        if ((c >= 0xFE00 && c <= 0xFE0F) || c === 0x200D || p === 0x200D) return true;  // Variantenwähler, ZWJ-Folgen
        if (c === 0xD83C && i + 1 < s.length) { var n = s.charCodeAt(i + 1); if (n >= 0xDFFB && n <= 0xDFFF) return true; }   // Hautfarbe
        if (c === 0xDB40) return true;                                                  // Tag-Zeichen (Flaggen)
        return false;
    }
    function isRI(s, i) { return s.charCodeAt(i) === 0xD83C && s.charCodeAt(i + 1) >= 0xDDE6 && s.charCodeAt(i + 1) <= 0xDDFF; }
    function cleanName(s) {
        s = String(s).replace(BREAKS, " ").replace(/^\s+|\s+$/g, "").replace(/\s{2,}/g, " ");
        return s.length > 30 ? s.substr(0, 29) + ELL : (s || "Text");
    }
    function textDoc(l, t) { return l.property(TXP).property("ADBE Text Document").valueAtTime(t, false); }
    function setDoc(l, d) {
        var p = l.property(TXP).property("ADBE Text Document");
        if (p.expression) p.expression = "";
        while (p.numKeys) p.removeKey(1);
        p.setValue(d);
        return p.value;
    }
    // Dokument auf [a, b) kürzen; Stil der übrigen Zeichen bleibt
    function cut(d, a, b) {
        var n = d.text.length;
        if (b < n) d.characterRange(b, n).text = "";
        if (a > 0) d.characterRange(0, a).text = "";
        return d;
    }

    // Teile als Zeichenbereiche [a, b) mit ihrer gesetzten Zeile
    function splitPlan(d, by) {
        var s = d.text, n = d.composedLineCount, lines = [], out = [], i, k, a, r;
        for (i = 0; i < n; i++) { r = d.composedLineRange(i, i + 1); lines.push([r.characterStart, r.characterEnd]); }
        // by 1 = Wörter, 2 = Buchstaben (Lines/Paragraphs hat der Nutzer gestrichen, 2026-12-06)
        for (i = 0; i < lines.length; i++) {
            var L0 = lines[i][0], L1 = Math.min(lines[i][1], s.length);
            k = L0;
            while (k < L1) {
                if (isWs(s.charCodeAt(k))) { k++; continue; }
                a = k; k++;
                if (by === 1) { while (k < L1 && !isWs(s.charCodeAt(k))) k++; }
                else {                                       // Buchstaben: ganze Grapheme
                    if (isRI(s, a) && isRI(s, a + 2)) k = a + 2;
                    while (k < L1 && joins(s, k)) k++;
                }
                out.push({ a: a, b: k, li: i });
            }
        }
        // Zeichen hinter der letzten gesetzten Zeile (übergelaufener Absatztext) fallen weg; zählen, damit der Toast es sagt
        var over = 0;
        for (k = lines.length ? lines[lines.length - 1][1] : 0; k < s.length; k++) if (!isWs(s.charCodeAt(k)) && s.charCodeAt(k) !== 13) over++;
        return { pieces: out, over: over, lines: lines };
    }

    // Einheiten für Text-Animatoren: wie zählt AE "Based On"?
    function unitsBefore(s, x, lines, based) {
        var i, n = 0, inW = false;
        if (based === 1) { for (i = 0; i < x; i++) if (s.charCodeAt(i) !== 13) n++; return n; }   // Absatzumbrüche zählen nicht mit (in AE gemessen)
        if (based === 4) { for (i = 0; i < lines.length; i++) if (x >= lines[i][0] && x < lines[i][1]) return i; return lines.length; }
        for (i = 0; i < x; i++) {
            var w = isWs(s.charCodeAt(i));
            if (based === 2) { if (!w) n++; }
            else { if (!w && !inW) n++; inW = !w; }
        }
        return n;
    }

    // Eigenschaften kopieren (Keys mit Interpolation, Ease, Raum-Tangenten, Expression); f rechnet Werte um, sp skaliert die Geschwindigkeit
    function easeK(list, sp) { var r = [], i; for (i = 0; i < list.length; i++) r.push(new KeyframeEase(list[i].speed * sp, list[i].influence)); return r; }
    function snap(s) {
        var r = { value: s.value, keys: [], expr: s.expression, exprOn: s.expressionEnabled }, k;
        for (k = 1; k <= s.numKeys; k++) {
            var o = { t: s.keyTime(k), v: s.keyValue(k), ie: s.keyInTemporalEase(k), oe: s.keyOutTemporalEase(k), it: s.keyInInterpolationType(k), ot: s.keyOutInterpolationType(k), tc: s.keyTemporalContinuous(k), tab: s.keyTemporalAutoBezier(k) };
            if (s.isSpatial) { o.si = s.keyInSpatialTangent(k); o.so = s.keyOutSpatialTangent(k); o.sc = s.keySpatialContinuous(k); o.sab = s.keySpatialAutoBezier(k); o.rv = s.keyRoving(k); }
            r.keys.push(o);
        }
        return r;
    }
    function putSnap(r, d, f, sp) {
        var n = r.keys.length, k, o;
        while (d.numKeys) d.removeKey(1);
        if (!n) d.setValue(f ? f(r.value) : r.value);
        for (k = 0; k < n; k++) d.setValueAtTime(r.keys[k].t, f ? f(r.keys[k].v) : r.keys[k].v);
        for (k = 1; k <= n; k++) {
            o = r.keys[k - 1];
            try { d.setTemporalEaseAtKey(k, sp ? easeK(o.ie, sp) : o.ie, sp ? easeK(o.oe, sp) : o.oe); } catch (e1) {}
            try { d.setInterpolationTypeAtKey(k, o.it, o.ot); } catch (e2) {}
            try { d.setTemporalContinuousAtKey(k, o.tc); d.setTemporalAutoBezierAtKey(k, o.tab); } catch (e3) {}
            if (o.si) try { d.setSpatialTangentsAtKey(k, o.si, o.so); d.setSpatialContinuousAtKey(k, o.sc); d.setSpatialAutoBezierAtKey(k, o.sab); d.setRovingAtKey(k, o.rv); } catch (e4) {}
        }
        if (r.expr) { d.expression = r.expr; d.expressionEnabled = r.exprOn; }
    }
    function copyProp(s, d, f, sp) { putSnap(snap(s), d, f, sp); }
    function clearProp(p, v) { if (p.expression) p.expression = ""; while (p.numKeys) p.removeKey(1); p.setValue(v); }
    function trList(l) {
        var tr = l.transform, r = ["ADBE Anchor Point", "ADBE Scale"], i;
        if (tr.position.dimensionsSeparated) r.push("ADBE Position_0", "ADBE Position_1", "ADBE Position_2"); else r.push("ADBE Position");
        if (l.threeDLayer) r.push("ADBE Orientation", "ADBE Rotate X", "ADBE Rotate Y");
        r.push("ADBE Rotate Z");
        var out = [];
        for (i = 0; i < r.length; i++) { var p = tr.property(r[i]); if (p) out.push(p); }
        return out;
    }
    function moving(p) { return p.numKeys > 0 || (p.expression !== "" && p.expressionEnabled); }
    function trMoving(l) { var ps = trList(l), i; for (i = 0; i < ps.length; i++) if (moving(ps[i])) return true; return false; }
    function setPos(l, v) {
        var tr = l.transform;
        if (tr.position.dimensionsSeparated) { tr.property("ADBE Position_0").setValue(v[0]); tr.property("ADBE Position_1").setValue(v[1]); if (l.threeDLayer) tr.property("ADBE Position_2").setValue(v[2] || 0); }
        else tr.position.setValue([v[0], v[1], v[2] || 0]);
    }
    function uniqueName(c, base, self) {
        var used = {}, i, n = 2;
        for (i = 1; i <= c.numLayers; i++) if (!self || c.layer(i).index !== self.index) used[c.layer(i).name] = true;
        if (!used[base]) return base;
        while (used[base + " " + n]) n++;
        return base + " " + n;
    }

    // Range Selector der Teile umrechnen: Welle läuft über alle Teile wie vorher (immer in Index-Einheiten, die sind nicht auf 0–100 begrenzt)
    function convertAnimators(piece, s, lines, a, totals) {
        var ans = piece.property(TXP).property("ADBE Text Animators"), skipped = 0, i, j;
        if (!ans) return 0;
        for (i = 1; i <= ans.numProperties; i++) {
            var sels = ans.property(i).property("ADBE Text Selectors");
            for (j = 1; j <= sels.numProperties; j++) {
                var sl = sels.property(j);
                if (sl.matchName !== "ADBE Text Selector") { skipped++; continue; }
                var adv = sl.property("ADBE Text Range Advanced"), units = adv.property("ADBE Text Range Units"), based = adv.property("ADBE Text Range Type2").value;
                var N = totals[based], off = unitsBefore(s, a, lines, based), pct = units.value === 1;
                var names = [["Start", true], ["End", true], ["Offset", false]], m;
                var snaps = [];
                for (m = 0; m < names.length; m++) snaps.push(snap(sl.property((pct ? "ADBE Text Percent " : "ADBE Text Index ") + names[m][0])));
                if (pct) units.setValue(2);   // AE setzt dabei die Prozentwerte zurück, daher vorher sichern
                for (m = 0; m < names.length; m++) {
                    var src = snaps[m], dst = sl.property("ADBE Text Index " + names[m][0]);
                    var sub = names[m][1] ? off : 0, mul = pct ? N / 100 : 1;
                    if (src.expr) { skipped++; continue; }
                    var fn = (function (mul, sub) { return function (v) { return v * mul - sub; }; })(mul, sub);
                    putSnap(src, dst, fn, mul);
                }
            }
        }
        return skipped;
    }
    function animTotals(s, lines) { return { 1: unitsBefore(s, s.length, lines, 1), 2: unitsBefore(s, s.length, lines, 2), 3: unitsBefore(s, s.length, lines, 3), 4: lines.length }; }

    function textProblem(l) {
        try { var pth = l.property(TXP).property("ADBE Text Path Options").property("ADBE Text Path"); if (pth && pth.value) return "text on a path"; } catch (e) {}
        if (l.threeDPerChar) return "per-character 3D";
        try { var d = l.sourceText.value; if (d.lineOrientation !== undefined && d.lineOrientation !== LineOrientation.HORIZONTAL) return "vertical text"; } catch (e2) {}
        return null;
    }

    // baselineLocs enthält die Verschiebung der Text-Animatoren zur aktuellen Zeit: zum Messen ausschalten, danach wieder an
    function animOff(l) { var ans = l.property(TXP).property("ADBE Text Animators"), on = [], i; for (i = 1; i <= ans.numProperties; i++) if (ans.property(i).enabled) { on.push(i); ans.property(i).enabled = false; } return on; }
    function animOn(l, on) { var ans = l.property(TXP).property("ADBE Text Animators"), i; for (i = 0; i < on.length; i++) ans.property(on[i]).enabled = true; }

    function splitOne(c, L, by, keepOld, t) {
        var anims = animOff(L);
        var D = textDoc(L, t), s = D.text, plan = splitPlan(D, by), P = plan.pieces, bl = D.baselineLocs, notes = [];
        if (!P.length) { animOn(L, anims); return { n: 0 }; }
        var keyed = trMoving(L), st = L.property(TXP).property("ADBE Text Document");
        if (st.numKeys || (st.expression && st.expressionEnabled)) notes.push("text animation dropped");
        var M = null, wCache = {}, i, k;
        function W(a, b) {   // Vorschub von [a, b) in einer Zeile, links ausgerichtet gemessen
            var key = a + ":" + b; if (wCache[key] !== undefined) return wCache[key];
            if (!M) { M = L.duplicate(); M.enabled = false; }
            var d = cut(textDoc(L, t), a, b); d.justification = LEFT;
            var v = setDoc(M, d).baselineLocs;
            return (wCache[key] = v[2] - v[0]);
        }
        // Blocksatz: Zeile breiter als ihr natürlicher Text → der Zuschlag liegt in den Wortabständen (baselineLocs zählt Leerzeichen am Zeilenende nicht mit)
        var jCache = {};
        function lineJust(li) {
            if (jCache[li]) return jCache[li];
            var L0 = plan.lines[li][0], e = Math.min(plan.lines[li][1], s.length), sp = 0, j;
            while (e > L0 && isWs(s.charCodeAt(e - 1))) e--;
            for (j = L0; j < e; j++) if (isWs(s.charCodeAt(j))) sp++;
            var extra = e > L0 ? (bl[li * 4 + 2] - bl[li * 4]) - W(L0, e) : 0;
            return (jCache[li] = { per: extra > 0.5 && sp ? extra / sp : 0 });
        }
        function spaces(a, b) { var n = 0, j; for (j = a; j < b; j++) if (isWs(s.charCodeAt(j))) n++; return n; }
        var made = [], tgt = [], own = [], totals = animTotals(s, plan.lines), skippedSel = 0;
        var ctrl = null;
        try {   // bei einem Fehler alles Erzeugte wieder entfernen, damit nichts halb Zerlegtes bleibt
        try {
            for (i = 0; i < P.length; i++) {
                var p = P[i], li = p.li, x = bl[li * 4], y = bl[li * 4 + 1];
                var L0 = plan.lines[li][0];
                if (p.a > L0) x += W(L0, p.b) - W(p.a, p.b) + lineJust(li).per * spaces(L0, p.a);
                var Q = L.duplicate(); made.push(Q);
                var d = cut(textDoc(L, t), p.a, p.b);
                d.justification = LEFT;
                var qb = setDoc(Q, d).baselineLocs;
                Q.enabled = true;
                skippedSel += convertAnimators(Q, s, plan.lines, p.a, totals);
                tgt.push([x, y]); own.push([qb[0], qb[1]]);
            }
        } finally { if (M) { M.remove(); M = null; } }
        if (keyed) {
            // Transform-Keys auf einen Controller-Null: sein Ebenenraum = der des Originals, die Teile sitzen darin fest
            ctrl = c.layers.addNull(); ctrl.name = uniqueName(c, "Controller");
            ctrl.threeDLayer = L.threeDLayer;
            if (L.parent) ctrl.setParentWithJump(L.parent);
            ctrl.startTime = L.startTime; ctrl.inPoint = inP(L); ctrl.outPoint = outP(L);
            if (L.transform.position.dimensionsSeparated) ctrl.transform.position.dimensionsSeparated = true;
            var sp = trList(L), dp = trList(ctrl);
            for (k = 0; k < sp.length; k++) copyProp(sp[k], dp[k]);
            ctrl.moveBefore(made[0]);
            for (i = 0; i < made.length; i++) {
                var Q2 = made[i], tr = Q2.transform;
                Q2.setParentWithJump(ctrl);
                if (tr.position.dimensionsSeparated) { var ax; for (ax = 0; ax < 3; ax++) { var pp = tr.property("ADBE Position_" + ax); if (pp) clearProp(pp, 0); } tr.position.dimensionsSeparated = false; }
                clearProp(tr.anchorPoint, [own[i][0], own[i][1], 0]);
                clearProp(tr.position, [tgt[i][0], tgt[i][1], 0]);
                clearProp(tr.scale, [100, 100, 100]);
                clearProp(tr.property("ADBE Rotate Z"), 0);
                if (Q2.threeDLayer) { clearProp(tr.property("ADBE Orientation"), [0, 0, 0]); clearProp(tr.property("ADBE Rotate X"), 0); clearProp(tr.property("ADBE Rotate Y"), 0); }
            }
        } else {
            // Ankerpunkt auf die eigene Grundlinie; Position = gleicher Punkt im Raum des Originals (Parent, Drehung, Skalierung, 3D eingerechnet)
            var ex = [];
            for (i = 0; i < made.length; i++) ex.push(PAD.replace("X", "(function(){ var w = toWorld([" + tgt[i][0] + "," + tgt[i][1] + ",0]); return hasParent ? parent.fromWorld(w) : w; })()"));
            var pos = evalOn(L, t, ex);
            for (i = 0; i < made.length; i++) { made[i].transform.anchorPoint.setValue([own[i][0], own[i][1], 0]); setPos(made[i], pos[i]); }
        }
        } catch (ex) {
            for (i = 0; i < made.length; i++) try { made[i].remove(); } catch (e1) {}
            if (ctrl) try { ctrl.remove(); } catch (e2) {}
            animOn(L, anims);
            throw ex;
        }
        for (i = 0; i < made.length; i++) animOn(made[i], anims);
        animOn(L, anims);
        if (keepOld) { L.enabled = false; L.selected = false; } else L.remove();
        for (i = 0; i < made.length; i++) made[i].name = uniqueName(c, cleanName(s.substring(P[i].a, P[i].b)), made[i]);
        if (skippedSel) notes.push(plural(skippedSel, "selector", "selectors") + " left as is");
        if (plan.over) notes.push("overflow text left out");
        return { n: made.length, layers: made, ctrl: ctrl, notes: notes };
    }

    var UNITS = [null, ["word", "words"], ["letter", "letters"]];   // Index = by (1 Wörter, 2 Buchstaben)
    API.textSplit = function (a) {
        var c = comp(); if (!c) return err(NOCOMP);
        if (!hasCharApi()) return err("Split needs After Effects 24.3 or newer");
        var by = Math.round(+a.by) === 2 ? 2 : 1, s = sel(c), T = [], bad = [], i, t = c.time;
        for (i = 0; i < s.length; i++) if (s[i] instanceof TextLayer) T.push(s[i]);
        if (!T.length) return err("Select a text layer");
        for (i = 0; i < T.length; i++) { var pr = textProblem(T[i]); if (pr) bad.push(pr); }
        if (bad.length) return err("Can" + String.fromCharCode(8217) + "t split " + bad[0]);
        // Ebenen, die nur 1 Teil ergäben (z. B. einzeiliger Text bei Lines/Paragraphs), bleiben unangetastet
        var total = 0, one = 0, U = [], np;
        for (i = 0; i < T.length; i++) { np = splitPlan(textDoc(T[i], t), by).pieces.length; if (np > 1) { U.push(T[i]); total += np; } else if (np === 1) one++; }
        if (!U.length) {
            if (!one) return err("Nothing to split " + String.fromCharCode(8211) + " the text is empty");
            var how = by === 1 ? "Use Letters" : "";
            return err((T.length > 1 ? "Each layer has only 1 " : "Only 1 ") + UNITS[by][0] + " " + String.fromCharCode(8211) + " nothing to split" + (how ? ". " + how : ""));
        }
        T = U;
        if (total > 150 && !a.force) return ok("", { confirm: total, unit: UNITS[by][1] });
        app.beginUndoGroup("Antikit: Split");
        var n = 0, ctrls = 0, notes = [], all = [];
        try {
            for (i = 0; i < T.length; i++) {
                var r = splitOne(c, T[i], by, !!a.keep, t);
                n += r.n; if (r.ctrl) { ctrls++; all.push(r.ctrl); }
                if (r.layers) all = all.concat(r.layers);
                if (r.notes) for (var k = 0; k < r.notes.length; k++) if (("|" + notes.join("|") + "|").indexOf("|" + r.notes[k] + "|") < 0) notes.push(r.notes[k]);
            }
            for (i = 1; i <= c.numLayers; i++) c.layer(i).selected = false;
            for (i = 0; i < all.length; i++) all[i].selected = true;
        } finally { app.endUndoGroup(); }
        var msg = "Split into " + plural(n, UNITS[by][0], UNITS[by][1]);
        if (ctrls) msg += DOT + (ctrls > 1 ? ctrls + " controller nulls" : "Controller null");
        if (a.keep) msg += DOT + "original hidden";
        if (one) msg += DOT + plural(one, "layer", "layers") + " skipped (only 1 " + UNITS[by][0] + ")";
        if (notes.length) msg += DOT + notes.join(DOT);
        return ok(msg, { pieces: n, controller: ctrls > 0 });
    };

    // Drehung als Text zum Vergleichen (2D: Z; 3D: auch X, Y und Ausrichtung)
    function turn(l, t) {
        var tr = l.transform, r = [Math.round(tr.property("ADBE Rotate Z").valueAtTime(t, false) * 100)];
        if (l.threeDLayer) r.push(Math.round(tr.property("ADBE Rotate X").valueAtTime(t, false) * 100), Math.round(tr.property("ADBE Rotate Y").valueAtTime(t, false) * 100), tr.property("ADBE Orientation").valueAtTime(t, false).join(","));
        return r.join("|");
    }
    API.textMerge = undo("Merge", function (a) {
        var c = comp(); if (!c) return err(NOCOMP);
        var s = sel(c), T = [], i, j, t = c.time;
        for (i = 0; i < s.length; i++) if (s[i] instanceof TextLayer) T.push(s[i]);
        if (T.length < 2) return err("Select 2 or more text layers to merge");
        if (parseFloat(app.version) < 25.1) return err("Merge needs After Effects 25.1 or newer");
        for (i = 0; i < T.length; i++) { var pr = textProblem(T[i]); if (pr) return err("Can" + String.fromCharCode(8217) + "t merge " + pr); }
        // Lage jeder Ebene im Raum der obersten Ebene (so stimmen Zeilen auch bei gedrehtem Text): Grundlinie der ersten Zeile und Schrifthöhe
        T.sort(byIndex);
        var info = [], offs = [], wq = [], k;
        for (i = 0; i < T.length; i++) offs.push(animOff(T[i]));
        try {   // bei einem Fehler: neue Ebene weg, Animatoren wieder an
        for (i = 0; i < T.length; i++) {
            var d = textDoc(T[i], t), b = d.baselineLocs;
            var v = evalOn(T[i], t, [PAD.replace("X", "toWorld([" + b[0] + "," + b[1] + ",0])"), PAD.replace("X", "toWorld([" + b[2] + "," + b[3] + ",0])"),
                PAD.replace("X", "toWorld([0," + (-d.fontSize) + ",0])"), PAD.replace("X", "toWorld([0,0,0])")]);
            for (k = 0; k < 4; k++) wq.push(PAD.replace("X", "fromWorld([" + v[k].join(",") + "])"));
            info.push({ l: T[i], on: offs[i], w0: v[0], w1: v[1], text: d.text });
        }
        var rv = evalOn(T[0], t, wq);
        for (i = 0; i < info.length; i++) {
            var q0 = rv[i * 4], q1 = rv[i * 4 + 1], q2 = rv[i * 4 + 2], q3 = rv[i * 4 + 3];
            info[i].x0 = q0[0]; info[i].x1 = q1[0]; info[i].y = q0[1]; info[i].h = Math.sqrt(Math.pow(q2[0] - q3[0], 2) + Math.pow(q2[1] - q3[1], 2));
        }
        // Lesereihenfolge: Zeilen nach y (Toleranz halbe Schriftgröße), darin nach x
        info.sort(function (p, q) { return p.y - q.y; });
        var rows = [], row = null;
        for (i = 0; i < info.length; i++) {
            if (!row || info[i].y - row.y > Math.min(row.h, info[i].h) * 0.5) { row = { y: info[i].y, h: info[i].h, items: [] }; rows.push(row); }
            row.items.push(info[i]);
        }
        var order = [], left = [], right = [], mid = [];
        for (i = 0; i < rows.length; i++) {
            rows[i].items.sort(function (p, q) { return p.x0 - q.x0; });
            var it = rows[i].items, lo = it[0], hi = it[it.length - 1];
            left.push(lo.x0); right.push(hi.x1); mid.push((lo.x0 + hi.x1) / 2);
            for (j = 0; j < it.length; j++) { it[j].row = i; order.push(it[j]); }
        }
        function same(arr) { for (var m = 1; m < arr.length; m++) if (Math.abs(arr[m] - arr[0]) > Math.max(2, rows[0].h * 0.15)) return false; return arr.length > 1; }
        var just = 0;                                         // 0 links, 1 Mitte, 2 rechts: wie die Zeilen zueinander stehen
        if (!same(left) && same(mid)) just = 1; else if (!same(left) && same(right)) just = 2;
        // Neue Ebene = Kopie der ersten; Texte der anderen mit Stil anhängen
        var first = order[0].l, B = first.duplicate(), D = textDoc(first, t), dropped = 0;
        var rowAt = [0];   // Zeichenindex, an dem jede Zeile beginnt
        var bs = first.transform.scale.valueAtTime(t, false)[0];
        for (i = 1; i < order.length; i++) {
            var src = textDoc(order[i].l, t), n0 = D.text.length;
            var sepr = "\r";   // nächste Zeile = Absatz; in derselben Zeile: Lücke = Leerzeichen, Buchstaben direkt dran
            if (order[i].row === order[i - 1].row) sepr = order[i].x0 - order[i - 1].x1 > Math.min(order[i].h, order[i - 1].h) * 0.12 ? " " : "";
            if (sepr) D.characterRange(n0, n0).text = sepr;
            if (sepr.length && sepr.charCodeAt(0) === 13) rowAt.push(D.text.length);
            var n1 = D.text.length;
            D.characterRange(n1, n1).pasteFrom(src.characterRange(0, src.text.length));
            var os = order[i].l.transform.scale.valueAtTime(t, false)[0], ratio = bs ? os / bs : 1;
            if (Math.abs(ratio - 1) > 1e-3) { var n2 = D.text.length; for (j = n1; j < n2; j++) { var cr = D.characterRange(j, j + 1); cr.fontSize = cr.fontSize * ratio; } }
            if (trMoving(order[i].l) || turn(order[i].l, t) !== turn(first, t)) dropped++;
        }
        D.justification = [LEFT, ParagraphJustification.CENTER_JUSTIFY, ParagraphJustification.RIGHT_JUSTIFY][just];
        // Zeilenabstand aus dem Abstand der Grundlinien (im Raum der neuen Ebene)
        if (rows.length > 1) {
            var ys = [];
            for (i = 0; i < rows.length; i++) ys.push(PAD.replace("X", "fromWorld([" + rows[i].items[0].w0.join(",") + "])"));
            var yv = evalOn(B, t, ys);
            // jede Zeile bekommt ihren eigenen Abstand zur Zeile davor, so bleiben alle Grundlinien, wo sie waren
            D.autoLeading = false; D.leading = Math.abs(yv[1][1] - yv[0][1]);
            for (i = 1; i < rows.length; i++) { var re = i + 1 < rowAt.length ? rowAt[i + 1] : D.text.length, lr = D.characterRange(rowAt[i], re); lr.autoLeading = false; lr.leading = Math.abs(yv[i][1] - yv[i - 1][1]); }
        }
        var nb = setDoc(B, D).baselineLocs;
        // Anker auf den Punkt der ersten Zeile (links / Mitte / rechts), Position so, dass dieser Punkt bleibt, wo er war
        var r0 = rows[0].items, wl = r0[0].w0, wr = r0[r0.length - 1].w1, own, goal;
        if (just === 1) { own = [(nb[0] + nb[2]) / 2, nb[1]]; goal = [(wl[0] + wr[0]) / 2, (wl[1] + wr[1]) / 2, (wl[2] + wr[2]) / 2]; }
        else if (just === 2) { own = [nb[2], nb[3]]; goal = wr; }
        else { own = [nb[0], nb[1]]; goal = wl; }
        var ap = B.transform.anchorPoint, oldA = ap.valueAtTime(t, false);
        shift(ap, [own[0] - oldA[0], own[1] - oldA[1], 0]);
        var want = evalOn(B, t, [PAD.replace("X", "(function(){ var w = [" + goal.join(",") + "]; return hasParent ? parent.fromWorld(w) : w; })()")])[0];
        var cur = B.transform.position.valueAtTime(t, false);
        movePos(B, [want[0] - cur[0], want[1] - cur[1], (want[2] || 0) - (cur[2] || 0)]);
        B.enabled = true;
        animOn(B, order[0].on);
        } catch (ex) {
            if (B) try { B.remove(); } catch (e1) {}
            for (i = 0; i < T.length; i++) try { animOn(T[i], offs[i]); } catch (e2) {}
            throw ex;
        }
        for (i = 0; i < order.length; i++) { var o = order[i].l; if (a.keep) { animOn(o, order[i].on); o.enabled = false; o.selected = false; } else o.remove(); }
        B.name = uniqueName(c, cleanName(B.sourceText.value.text), B);   // erst jetzt, damit der Name nicht mit den Quellen kollidiert (D gehört zur gelöschten ersten Ebene)
        for (i = 1; i <= c.numLayers; i++) c.layer(i).selected = false;
        B.selected = true;
        var msg = plural(order.length, "layer", "layers") + " merged into one text layer";
        if (dropped) msg += DOT + "animation or rotation of " + plural(dropped, "layer", "layers") + " dropped";
        if (a.keep) msg += DOT + "originals hidden";
        return ok(msg);
    });

    // ---------- Rückgängig (Toast) ----------
    API.undo = function (a) { var n = Math.max(1, Math.min(5, +(a && a.n) || 1)); while (n--) app.executeCommand(16); if (app.project) remember(); return ok("Undone"); };
    API.ping = function () { return ok("pong", { version: app.version }); };
})(antikit);
