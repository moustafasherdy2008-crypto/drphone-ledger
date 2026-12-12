(function () {
  'use strict';

  var KEY = 'drphone_ledger_v1';
  var jobs = load();
  var editingId = null;
  var undoState = null;
  var toastTimer = null;

  /* ---------- helpers ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (j) {
        return j && typeof j.title === 'string' && typeof j.price === 'number';
      }).map(function (j) {
        return {
          id: j.id || uid(),
          title: j.title,
          cost: Number(j.cost) || 0,
          price: Number(j.price) || 0,
          date: j.date || todayISO(),
          created: Number(j.created) || Date.now()
        };
      });
    } catch (e) { return []; }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(jobs)); }
    catch (e) { toast('مش قادر أحفظ على الجهاز', null); }
  }

  function uid() {
    return 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  var nf = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 2 });
  function fmt(n) {
    if (!isFinite(n)) n = 0;
    return nf.format(Math.round(n * 100) / 100);
  }
  function money(n) { return fmt(n) + ' ج.م.'; }

  var AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

  function parseNum(str) {
    if (!str) return 0;
    var s = String(str).replace(/[٠-٩۰-۹]/g, function (d) { return AR_DIGITS[d]; });
    s = s.replace(/[^\d.\-]/g, '');
    var v = parseFloat(s);
    return isFinite(v) ? v : 0;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function isoToDate(iso) {
    var p = String(iso).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  // Egyptian week starts Saturday
  function startOfWeek(d) {
    var s = startOfDay(d);
    var dow = s.getDay(); // 0 Sun .. 6 Sat
    var back = (dow + 1) % 7;
    return addDays(s, -back);
  }
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }

  function profitOf(j) { return (Number(j.price) || 0) - (Number(j.cost) || 0); }
  function jobDate(j) { return isoToDate(j.date); }

  function normAr(s) {
    return String(s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[٠-٩]/g, function (d) { return AR_DIGITS[d]; })
      .toLowerCase()
      .trim();
  }

  function dayLabel(iso) {
    var d = isoToDate(iso);
    var t = startOfDay(new Date());
    var diff = Math.round((t - startOfDay(d)) / 86400000);
    var df = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
    var full = df.format(d);
    if (diff === 0) return 'النهاردة · ' + full;
    if (diff === 1) return 'امبارح · ' + full;
    return full;
  }

  /* ---------- dom ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var fTitle = $('fTitle'), fCost = $('fCost'), fPrice = $('fPrice'), fDate = $('fDate');
  var liveProfit = $('liveProfit'), profitBand = $('profitBand'), saveBtn = $('saveBtn');
  var eTitle = $('eTitle'), eCost = $('eCost'), ePrice = $('ePrice'), eDate = $('eDate');
  var eProfit = $('eProfit'), eProfitBand = $('eProfitBand');
  var sheetWrap = $('sheetWrap'), toastEl = $('toast'), toastText = $('toastText'), undoBtn = $('undoBtn');

  /* ---------- live profit ---------- */
  function liveUpdate() {
    var p = parseNum(fPrice.value) - parseNum(fCost.value);
    liveProfit.textContent = fmt(p);
    profitBand.classList.toggle('neg', p < 0);
    var hasTitle = fTitle.value.trim().length > 0;
    var hasPrice = fPrice.value.trim().length > 0;
    saveBtn.disabled = !(hasTitle && hasPrice);
  }
  function editLiveUpdate() {
    var p = parseNum(ePrice.value) - parseNum(eCost.value);
    eProfit.textContent = fmt(p);
    eProfitBand.classList.toggle('neg', p < 0);
  }

  [fTitle, fCost, fPrice].forEach(function (el) {
    el.addEventListener('input', liveUpdate);
  });
  fPrice.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addJob(); }
  });
  fCost.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); fPrice.focus(); }
  });
  fTitle.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); fCost.focus(); }
  });
  [eCost, ePrice].forEach(function (el) { el.addEventListener('input', editLiveUpdate); });

  /* ---------- add ---------- */
  function addJob() {
    var title = fTitle.value.trim();
    if (!title) { fTitle.focus(); toast('اكتب اسم الجهاز أو الشغل', null); return; }
    if (!fPrice.value.trim()) { fPrice.focus(); toast('اكتب السعر للعميل', null); return; }
    var job = {
      id: uid(),
      title: title,
      cost: parseNum(fCost.value),
      price: parseNum(fPrice.value),
      date: fDate.value || todayISO(),
      created: Date.now()
    };
    jobs.push(job);
    save();
    fTitle.value = ''; fCost.value = ''; fPrice.value = '';
    liveUpdate();
    render();
    fTitle.focus();
    toast('اتحفظت ✓ ' + job.title + ' · مكسب ' + money(profitOf(job)), null);
  }
  saveBtn.addEventListener('click', addJob);

  /* ---------- render ---------- */
  function render() {
    var now = new Date();
    var tISO = todayISO();
    var wStart = startOfWeek(now), mStart = startOfMonth(now);
    var todayP = 0, weekP = 0, monthP = 0;

    jobs.forEach(function (j) {
      var p = profitOf(j);
      var d = jobDate(j);
      if (j.date === tISO) todayP += p;
      if (d >= wStart) weekP += p;
      if (d >= mStart) monthP += p;
    });

    $('todayMini').textContent = fmt(todayP);
    $('statToday').textContent = fmt(todayP);
    $('statWeek').textContent = fmt(weekP);
    $('statMonth').textContent = fmt(monthP);
    $('statCount').textContent = fmt(jobs.length);
    $('statToday').classList.toggle('neg', todayP < 0);
    $('statWeek').classList.toggle('neg', weekP < 0);
    $('statMonth').classList.toggle('neg', monthP < 0);

    renderChart(now, tISO);
    renderList();
  }

  function renderChart(now, tISO) {
    var chart = $('chart');
    var days = [];
    var total = 0, best = null;
    for (var i = 13; i >= 0; i--) {
      var d = addDays(startOfDay(now), -i);
      var iso = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      var p = 0;
      jobs.forEach(function (j) { if (j.date === iso) p += profitOf(j); });
      days.push({ iso: iso, d: d, p: p, today: iso === tISO });
      total += p;
      if (best === null || p > best.p) best = { p: p, d: d };
    }
    var max = 1;
    days.forEach(function (x) { if (Math.abs(x.p) > max) max = Math.abs(x.p); });

    chart.innerHTML = '';
    days.forEach(function (x, idx) {
      var col = document.createElement('div');
      col.className = 'col' + (x.p === 0 ? ' zero' : '') + (x.p < 0 ? ' neg' : '') + (x.today ? ' today' : '');
      var bar = document.createElement('div');
      bar.className = 'bar ' + (x.p < 0 ? 'negbar' : 'pos');
      var h = x.p === 0 ? 2 : Math.max(3, Math.round(Math.abs(x.p) / max * (x.p < 0 ? 14 : 66)));
      bar.style.height = h + 'px';
      col.appendChild(bar);
      if (x.today || idx % 4 === 1) {
        var lab = document.createElement('span');
        lab.className = 'd';
        lab.textContent = x.today ? 'اليوم' : fmt(x.d.getDate());
        col.appendChild(lab);
      }
      col.title = fmt(x.d.getDate()) + '/' + fmt(x.d.getMonth() + 1) + ' — ' + money(x.p);
      chart.appendChild(col);
    });
    $('chartTotal').textContent = fmt(total) + ' ج.م.';
    $('chartHint').textContent = (best && best.p > 0) ? 'أعلى يوم ' + money(best.p) : 'مفيش مكسب لسه';
  }

  function renderList() {
    var q = normAr($('search').value || '');
    var list = $('jobList');
    var shown = jobs.filter(function (j) {
      if (!q) return true;
      return normAr(j.title).indexOf(q) !== -1;
    });
    $('listCount').textContent = shown.length ? fmt(shown.length) + ' شغلانة' : '';

    // group by date, newest first
    var groups = {};
    shown.forEach(function (j) {
      (groups[j.date] = groups[j.date] || []).push(j);
    });
    var dates = Object.keys(groups).sort(function (a, b) { return a < b ? 1 : -1; });

    list.innerHTML = '';
    dates.forEach(function (date) {
      var items = groups[date].sort(function (a, b) { return b.created - a.created; });
      var dayTotal = items.reduce(function (s, j) { return s + profitOf(j); }, 0);

      var g = document.createElement('div');
      g.className = 'dayGroup';
      var head = document.createElement('div');
      head.className = 'dayHead';
      var dn = document.createElement('span');
      dn.className = 'dayName';
      dn.textContent = dayLabel(date);
      var dt = document.createElement('span');
      dt.className = 'dayTotal' + (dayTotal < 0 ? ' neg' : '');
      dt.textContent = money(dayTotal);
      head.appendChild(dn); head.appendChild(dt);
      g.appendChild(head);

      var card = document.createElement('div');
      card.className = 'dayCard';
      items.forEach(function (j) {
        var row = document.createElement('button');
        row.className = 'job';
        row.type = 'button';
        row.setAttribute('data-id', j.id);

        var main = document.createElement('span');
        main.className = 'jMain';
        var t = document.createElement('span');
        t.className = 'jTitle';
        t.textContent = j.title;
        var meta = document.createElement('span');
        meta.className = 'jMeta';
        meta.textContent = 'قطعة ' + fmt(j.cost) + ' · سعر ' + fmt(j.price);
        main.appendChild(t); main.appendChild(meta);

        var p = document.createElement('span');
        p.className = 'jProfit' + (profitOf(j) < 0 ? ' neg' : '');
        p.textContent = fmt(profitOf(j));
        var cur = document.createElement('small');
        cur.textContent = 'ج.م.';
        p.appendChild(cur);

        row.appendChild(main); row.appendChild(p);
        row.addEventListener('click', function () { openSheet(j.id); });
        card.appendChild(row);
      });
      g.appendChild(card);
      list.appendChild(g);
    });

    var empty = $('emptyState');
    if (shown.length === 0) {
      empty.hidden = false;
      empty.querySelector('p').textContent = q ? 'مفيش نتايج للبحث ده' : 'لسه مفيش شغلانات مسجّلة';
      empty.querySelector('span').textContent = q ? 'جرّب كلمة تانية' : 'أول شغلانة تكتبها فوق وتضغط حفظ';
    } else {
      empty.hidden = true;
    }
  }

  $('search').addEventListener('input', renderList);

  /* ---------- edit sheet ---------- */
  function openSheet(id) {
    var j = jobs.filter(function (x) { return x.id === id; })[0];
    if (!j) return;
    editingId = id;
    eTitle.value = j.title;
    eCost.value = String(j.cost || '');
    ePrice.value = String(j.price || '');
    eDate.value = j.date;
    editLiveUpdate();
    sheetWrap.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    sheetWrap.hidden = true;
    editingId = null;
    document.body.style.overflow = '';
  }
  sheetWrap.addEventListener('click', function (e) {
    if (e.target.getAttribute('data-close')) closeSheet();
  });

  $('eSave').addEventListener('click', function () {
    var j = jobs.filter(function (x) { return x.id === editingId; })[0];
    if (!j) { closeSheet(); return; }
    var title = eTitle.value.trim();
    if (!title) { eTitle.focus(); return; }
    j.title = title;
    j.cost = parseNum(eCost.value);
    j.price = parseNum(ePrice.value);
    j.date = eDate.value || j.date;
    save();
    closeSheet();
    render();
    toast('اتعدلت ✓', null);
  });

  $('eDelete').addEventListener('click', function () {
    var idx = -1;
    for (var i = 0; i < jobs.length; i++) if (jobs[i].id === editingId) { idx = i; break; }
    if (idx < 0) { closeSheet(); return; }
    var removed = jobs[idx];
    jobs.splice(idx, 1);
    save();
    closeSheet();
    render();
    undoState = { job: removed, index: idx };
    toast('اتحذفت: ' + removed.title, function () {
      jobs.splice(Math.min(undoState.index, jobs.length), 0, undoState.job);
      save();
      render();
      toast('رجعت تاني ✓', null);
    });
  });

  /* ---------- toast ---------- */
  function toast(msg, undoFn) {
    clearTimeout(toastTimer);
    toastText.textContent = msg;
    undoState = undoFn ? undoState : null;
    if (undoFn) {
      undoBtn.hidden = false;
      undoBtn.onclick = function () { undoFn(); };
    } else {
      undoBtn.hidden = true;
      undoBtn.onclick = null;
    }
    toastEl.hidden = false;
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, undoFn ? 6000 : 2400);
  }

  /* ---------- boot ---------- */
  fDate.value = todayISO();
  liveUpdate();
  render();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
