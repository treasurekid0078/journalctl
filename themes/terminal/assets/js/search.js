(function () {
  var form = document.querySelector('.search');
  if (!form) return;
  var input = form.querySelector('input'), out = document.getElementById('out');
  var status = document.querySelector('.status'), first = out.innerHTML, loading, timer, last = 0;
  var norm = function (s) { return String(s || '').normalize('NFC').toLowerCase(); };

  function load() {
    return loading || (loading = fetch(form.dataset.index).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (list) {
      list.forEach(function (p) {
        p.nt = norm(p.t); p.nm = norm([p.d, p.s, p.g.join(' ')].join(' ')); p.nb = norm(p.b);
      });
      return list;
    }).catch(function (e) { loading = null; throw e; }));
  }

  // "journalctl -u cobbles -g 메일", "--grep=메일", "메일" 을 모두 받는다
  function parse(text) {
    var words = norm(text).trim().split(/\s+/).filter(Boolean), q = { unit: '', words: [] };
    if (words[0] === 'journalctl') words.shift();
    for (var i = 0; i < words.length; i++) {
      var w = words[i], m = w.match(/^(--unit|--grep)=(.*)$/);
      if (m) { if (m[1] === '--unit') q.unit = m[2]; else if (m[2]) q.words.push(m[2]); }
      else if (w === '-u' || w === '--unit') q.unit = words[++i] || '';
      else if (w === '-g' || w === '--grep' || w === '-r' || w === '--reverse') continue;
      else q.words.push(w);
    }
    q.words = q.words.map(function (w) { return w.replace(/^["']+|["']+$/g, ''); }).filter(Boolean);
    return q;
  }

  function find(list, q) {
    return list.map(function (p) {
      if (q.unit && p.s.indexOf(q.unit) !== 0) return null;
      var score = 0;
      for (var i = 0; i < q.words.length; i++) {
        var w = q.words[i];
        if (p.nt.indexOf(w) >= 0) score += 9;
        else if (p.nm.indexOf(w) >= 0) score += 3;
        else if (p.nb.indexOf(w) >= 0) score += 1;
        else return null;
      }
      return { p: p, score: score };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
  }

  // 찾은 글자를 표시한다. 글 내용은 항상 텍스트로만 넣는다
  function marked(el, text, words) {
    text = String(text).normalize('NFC');
    var low = text.toLowerCase(), at = 0;
    if (low.length !== text.length) { el.append(text); return el; }
    while (at < text.length) {
      var hit = -1, len = 0;
      words.forEach(function (w) {
        var i = low.indexOf(w, at);
        if (i >= 0 && (hit < 0 || i < hit || (i === hit && w.length > len))) { hit = i; len = w.length; }
      });
      if (hit < 0) break;
      el.append(text.slice(at, hit), make('mark', '', text.slice(hit, hit + len)));
      at = hit + len;
    }
    el.append(text.slice(at));
    return el;
  }
  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function excerpt(p, words) {
    var inBody = words.filter(function (w) { return p.nt.indexOf(w) < 0 && norm(p.d).indexOf(w) < 0 && p.nb.indexOf(w) >= 0; });
    if (!inBody.length) return p.d;
    var from = Math.max(0, p.nb.indexOf(inBody[0]) - 30);
    return (from ? '…' : '') + p.b.normalize('NFC').slice(from, from + 100) + '…';
  }

  function show(hits, words) {
    if (!hits.length) { out.replaceChildren(make('p', 'none', '-- No entries --')); return; }
    var ol = make('ol', 'log');
    hits.forEach(function (h) {
      var p = h.p, li = make('li'), box = make('div'), a = make('a'), time = make('time', '', p.a), note = excerpt(p, words);
      time.dateTime = p.a; a.href = p.u;
      box.append(marked(a, p.t, words));
      if (note) box.append(marked(make('p'), note, words));
      li.append(time, make('span', 'unit ' + p.s, p.s.replace(/s$/, '')), box);
      ol.append(li);
    });
    out.replaceChildren(ol);
  }

  function run(composing) {
    var text = input.value.trim(), id = ++last, url = new URL(location.href);
    if (text === 'clear') { input.value = text = ''; }
    if (text && text !== input.defaultValue.trim()) url.searchParams.set('q', text); else url.searchParams.delete('q');
    history.replaceState(null, '', url);
    if (text === 'help') {
      out.replaceChildren(make('p', 'none', '키워드: 제목, 태그, 본문에서 찾기'), make('p', 'none', '-u cobbles 키워드: 종류를 골라 찾기'), make('p', 'none', 'clear: 처음 목록으로'));
      status.textContent = ''; return;
    }
    var q = parse(text);
    if (!q.words.length && !q.unit) { out.innerHTML = first; status.textContent = ''; return; }
    load().then(function (list) {
      if (id !== last) return;
      var words = q.words, hits = find(list, q);
      // 한글을 조합하는 중이면 덜 끝난 마지막 글자를 빼고 한 번 더 찾는다
      if (!hits.length && composing && words.length) {
        words = words.slice(); var w = words.pop().slice(0, -1); if (w) words.push(w);
        if (words.length) hits = find(list, { unit: q.unit, words: words });
      }
      show(hits, words);
      status.textContent = hits.length ? '글 ' + hits.length + '개' : '';
    }).catch(function () {
      if (id === last) status.textContent = '검색 목록을 불러오지 못했습니다. 잠시 뒤 다시 입력해 주세요.';
    });
  }

  input.addEventListener('focus', function () { load().catch(function () {}); });
  input.addEventListener('input', function (e) {
    clearTimeout(timer); timer = setTimeout(run, 120, e.isComposing);
  });
  input.addEventListener('compositionend', function () { clearTimeout(timer); timer = setTimeout(run, 60); });
  form.addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(timer); run(); if (matchMedia('(pointer: coarse)').matches) input.blur(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      e.preventDefault(); input.focus(); input.setSelectionRange(input.value.length, input.value.length);
    }
  });
  var q = new URLSearchParams(location.search).get('q');
  if (q) { input.value = q; run(); }
})();
