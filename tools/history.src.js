// 「抓歷史戰績」書籤原始碼。在 AOV 排行榜的歷史戰績結果頁執行，把新場次併入 matches.json。
// 隊友與對手只留英雄、數據和裝備，不存名稱、UID；也不存信譽與等級。
(async () => {
  const ME = '有錢有閒.';
  document.getElementById('aov-grab')?.remove();
  const box = document.createElement('div');
  box.id = 'aov-grab';
  box.style.cssText = 'position:fixed;top:20px;right:20px;z-index:99999;max-width:340px;background:rgb(17,26,46);color:white;padding:14px 18px;border:1px solid rgb(234,179,8);border-radius:10px;font:14px/1.6 sans-serif;white-space:pre-line';
  const msg = document.createElement('div');
  const btns = document.createElement('div');
  box.append(msg, btns);
  document.body.append(box);
  const say = s => { msg.textContent = s; };
  const button = (label, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'margin:10px 8px 0 0;padding:8px 14px;border:0;border-radius:8px;background:rgb(234,179,8);color:black;font-weight:700;cursor:pointer';
    b.onclick = fn;
    btns.append(b);
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (ok, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (ok()) return true; await sleep(40); } return ok(); };
  const tidy = s => (s || '').replace(/\s+/g, ' ').trim();
  const download = (name, text, type) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
  };

  // 英雄：優先用頭像網址裡的編號，名稱當備用
  const hero = el => {
    const imgs = [...el.querySelectorAll('img')];
    const im = imgs.find(i => /HeroHeadPath\/\d+/.test(i.src)) || imgs[0];
    const hid = im && (im.src.match(/HeroHeadPath\/(\d+)/) || [])[1];
    const label = [im?.alt, im?.title, el.textContent].map(tidy).find(s => s && s.length < 12 && /[\u4e00-\u9fff]/.test(s));
    const out = {};
    if (hid) out.hid = hid;
    if (label) out.name = label;
    return out;
  };
  // 陣容的英雄頭像放在「玩家名稱」那一格，所以只讀頭像，絕不讀格子裡的文字，以免存到別人的名字
  const heroPic = td => {
    const im = [...td.querySelectorAll('img')].find(i => /HeroHeadPath\/\d+/.test(i.src));
    if (!im) return null;
    const out = { hid: im.src.match(/HeroHeadPath\/(\d+)/)[1] };
    if (/^[\u4e00-\u9fff·．]{1,8}$/.test(tidy(im.alt))) out.name = tidy(im.alt);
    return out;
  };
  const items = td => [...td.querySelectorAll('img')].map(i => tidy(i.title || i.alt) || (i.src.match(/([^/]+)\.\w+(?:\?|$)/) || [])[1] || '').filter(Boolean);
  const headOf = t => [...(t.rows[0]?.cells || [])].map(c => tidy(c.textContent));
  const nameCell = h => h.findIndex(x => /玩家|名稱|暱稱/.test(x));
  const heroCell = h => h.findIndex(x => x.includes('英雄'));
  // 名稱格可能還接著 UID、等級，所以只比對開頭
  const isMe = td => { const s = tidy(td.textContent); return s === ME || (s.startsWith(ME) && /^\s*(UID|Lv|\(|（|$)/i.test(s.slice(ME.length))); };
  const SKIP = /玩家|名稱|暱稱|英雄|信譽|等級|UID/;

  // 一格裡放了好幾個數字（標題像「輸出 | 承傷 | 經濟」）時逐一拆開。
  // 先照換行拆，不行再照文字節點拆；數量對不上就回傳 null，不猜。
  const BLOCK = /^(DIV|P|LI|UL|OL|SECTION|TABLE|TR|TD|H\d)$/;
  const linesOf = td => {
    const out = [''];
    const go = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) out[out.length - 1] += c.data;
        else if (c.nodeType === 1) {
          const cut = c.tagName === 'BR' || BLOCK.test(c.tagName);
          if (cut) out.push('');
          go(c);
          if (cut) out.push('');
        }
      }
    };
    go(td);
    return out.map(tidy).filter(Boolean);
  };
  const textNodes = el => {
    const out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  };
  // 「(22.5%)」和「秒」是前一個數字的一部分；單獨的「|」只是分隔
  const glue = list => list.reduce((out, s) => {
    if (/^[|｜\/]$/.test(s)) return out;
    if (out.length && /^([(（]|秒|%)/.test(s)) out[out.length - 1] += ' ' + s;
    else out.push(s);
    return out;
  }, []);
  const splitCell = (text, td, n) => {
    const tries = [text.split(/[|｜]/).map(tidy).filter(Boolean)];
    if (td) tries.push(glue(linesOf(td)), glue(textNodes(td).map(t => tidy(t.data)).filter(Boolean)));
    tries.push(text.match(/\d[\d,.]*\s*[(（][\d.]+%[)）]/g) || []);
    return tries.find(a => a.length === n && a.every(x => /^-?\d/.test(x))) || null;
  };
  const RANK = /(排位分(?:\s*[(（]額外[)）])?|分路\s*[(（]系統判定[)）]|信譽分)\s*[:：]\s*/;
  // 一格 → 要存的欄位。td 是 null 代表整理舊紀錄，只有文字可用
  const fields = (label, text, td) => {
    const names = label.split(/\s*[|｜]\s*/).filter(Boolean);
    if (names.length > 1) {
      const v = splitCell(text, td, names.length);
      if (v) return Object.fromEntries(names.map((n, i) => [n, v[i]]));
    }
    const p = text.split(RANK);
    if (p.length > 1) {
      const out = {};
      for (let i = 1; i < p.length; i += 2) if (!p[i].includes('信譽') && tidy(p[i + 1])) out[p[i].replace(/\s/g, '')] = tidy(p[i + 1]);
      return out;
    }
    return { [label]: text };
  };
  // 信譽一律不存，不管出現在欄位名稱或內容裡。舊紀錄併入時也會經過這裡
  const clean = m => {
    const me = {};
    for (const [k, v] of Object.entries(m.me || {})) {
      if (k.includes('信譽')) continue;
      if (typeof v !== 'string') { me[k] = v; continue; }
      for (const [a, b] of Object.entries(fields(k, v, null))) {
        const t = tidy(b.replace(/信譽分?\s*[:：]?\s*\d*/g, ''));
        if (t) me[a] = t;
      }
    }
    return { ...m, me };
  };
  // 其他玩家的數據：只挑認得的欄位，而且只存數字，所以不會存到名字
  const stats = (r, h) => {
    const out = {};
    h.forEach((label, i) => {
      const td = r.cells[i];
      if (!td) return;
      const text = tidy(td.textContent);
      if (/^K\s*\/\s*D\s*\/\s*A$/.test(label)) {
        const k = text.match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/);
        if (k) out.kda = [+k[1], +k[2], +k[3]];
      } else if (/^評分/.test(label)) {
        const v = parseFloat(text);
        if (v >= 0) out.score = v;
      } else if (/裝/.test(label)) {
        out.items = items(td).map(x => (x.match(/(\d+)$/) || [])[1]).filter(Boolean);
      } else if (/輸出|承傷|經濟/.test(label)) {
        const f = fields(label, text, td);
        for (const [k, name] of [['dmg', '輸出'], ['taken', '承傷'], ['gold', '經濟']]) {
          const v = parseInt(String(f[name] ?? '').replace(/,/g, ''), 10);
          if (v >= 0) out[k] = v;
        }
      }
    });
    return out;
  };
  const glued = m => Object.keys(m.me).some(k => /[|｜]/.test(k));

  const parse = item => {
    const text = tidy(item.textContent);
    const grab = re => (text.match(re) || [])[1];
    const btn = item.querySelector('.accordion-button') || item.querySelector('.accordion-header') || item;
    const k = text.match(/KDA\s*[:：]\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/);
    const d = text.match(/(\d+)\s*分\s*(\d+)\s*秒/);
    const m = {
      id: grab(/對局\s*ID\s*[:：]\s*([\w-]+)/i),
      time: grab(/對局時間\s*[:：]\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2} \d{1,2}:\d{2}(?::\d{2})?)/)?.replace(/\//g, '-'),
      win: /勝利/.test(btn.textContent) ? true : /失敗|敗北/.test(btn.textContent) ? false : null,
      map: grab(/地圖\s*[:：]\s*([^|｜]+?)\s*[|｜]/),
      sec: d ? +d[1] * 60 + +d[2] : null,
      kda: k ? [+k[1], +k[2], +k[3]] : null,
      hero: hero(btn), me: {}, allies: [], enemies: []
    };
    // 每邊可能拆成多個分頁表格：含有自己的那些是己方，其餘是對方
    for (const t of item.querySelectorAll('table')) {
      const h = headOf(t), ni = nameCell(h), hi = heroCell(h) < 0 ? ni : heroCell(h);
      if (ni < 0) continue;
      const rows = [...t.rows].slice(1).filter(r => r.cells.length > ni);
      const mine = rows.find(r => isMe(r.cells[ni]));
      if (mine) h.forEach((label, i) => {
        const td = mine.cells[i];
        if (!label || !td || SKIP.test(label) || label === 'KDA' || label === 'K/D/A') return;
        if (/裝/.test(label)) { m.me[label] = items(td); return; }
        const v = tidy(td.textContent) || items(td).join('、');
        if (v) Object.assign(m.me, fields(label, v, td));
      });
      // 同一隊的每個分頁都列一次英雄，只取第一個讀得到的
      const side = mine ? 'allies' : 'enemies';
      if (!m[side].length) m[side] = rows.filter(r => r !== mine && r.cells[hi]).map(r => { const p = heroPic(r.cells[hi]); return p && { ...p, ...stats(r, h) }; }).filter(Boolean);
    }
    if (!m.id && m.time) m.id = m.time.replace(/\D/g, '') + '-' + (m.kda || []).join('-');
    return clean(m);
  };
  const full = m => Object.keys(m.me).length > 0;

  // 找出每一場的外框。不依賴網站的 class：從「對局時間」往外找，直到再大一層就會包到別場為止
  const TIME = /對局時間\s*[:：]\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2} \d{1,2}:\d{2}(?::\d{2})?)/g;
  const timesIn = el => new Set([...tidy(el.textContent).matchAll(TIME)].map(x => x[1]));
  const findUnits = () => {
    const many = timesIn(document.body).size > 1;
    const units = new Map();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (!walk.currentNode.data.includes('對局時間')) continue;
      let el = walk.currentNode.parentElement;
      if (!el || box.contains(el) || /^(SCRIPT|STYLE)$/.test(el.tagName)) continue;
      while (el && timesIn(el).size < 1) el = el.parentElement;
      if (!el || timesIn(el).size > 1) continue;
      if (many) while (el.parentElement && timesIn(el.parentElement).size === 1) el = el.parentElement;
      else el = el.closest('.player-match-item, .accordion-item') || el.parentElement;
      units.set([...timesIn(el)][0], el);
    }
    return units;
  };
  const toggleOf = el => el.querySelector('.accordion-button, [data-bs-toggle], summary, button, [role=button]') || el.firstElementChild;

  // 診斷用的樣本：每種地圖留一場，讀取當下就複製，免得網站收合後內容不見
  const samples = new Map();
  let short = false, diag = false;
  try {
    if (!findUnits().size) throw new Error('這裡沒有對戰紀錄。請先到「查玩家 › 歷史戰績」查詢自己的名字，看到對戰列表後再按書籤。');
    const expect = +(tidy(document.body.textContent).match(/近\s*(\d+)\s*場/) || [])[1] || 0;
    const seen = new Map();
    const startY = scrollY;
    for (;;) {
      for (const [time, el] of findUnits()) {
        if (seen.has(time)) continue;
        say('讀取對戰 ' + (seen.size + 1) + (expect ? ' / ' + expect : ''));
        let m = parse(el);
        if (!full(m)) {
          const b = toggleOf(el);
          if (b && !(b.tagName === 'A' && b.href)) {
            b.click();
            await until(() => full(m = parse(el)), 3000);
          }
        }
        seen.set(time, m);
        diag = true;
        const kind = m.map || '未知';
        if (!samples.has(kind) && samples.size < 4) samples.set(kind, el.cloneNode(true));
        await sleep(0);
      }
      if (!expect || seen.size >= expect) break;
      // 還不夠：有些列表要往下捲或按按鈕才會載入
      say('已讀 ' + seen.size + ' 場，載入更多…');
      const more = [...document.querySelectorAll('button')].find(b => !box.contains(b) && b.offsetParent && /^(載入更多|顯示更多|查看更多|更多對局|顯示全部)$/.test(tidy(b.textContent)));
      if (more) more.click();
      const last = [...findUnits().values()].pop();
      if (last) last.scrollIntoView({ block: 'end' });
      await sleep(150);
      scrollTo(0, document.documentElement.scrollHeight);
      if (!await until(() => [...findUnits().keys()].some(t => !seen.has(t)), 3000)) break;
    }
    scrollTo(0, startY);
    const got = [...seen.values()];
    short = expect > got.length;
    if (!got.some(full)) throw Object.assign(new Error('讀到 ' + got.length + ' 場，但找不到「' + ME + '」的詳細數據。\n請確認查的是自己的名字；如果沒錯，請按「下載診斷檔」傳給 Claude。'));

    const ok = got.filter(m => m.id && m.time);
    const part = ok.filter(m => !full(m)).length;
    // 對手人數應該比隊友多 1（自己不算在隊友裡）；經典競技一定是 4 對 5
    const noTeam = ok.filter(m => !m.enemies.length || m.allies.length + 1 !== m.enemies.length || (m.map === '經典競技' && m.enemies.length !== 5)).length;
    const noGear = ok.filter(m => [...m.allies, ...m.enemies].some(p => !p.items || !p.kda || p.gold === undefined)).length;
    const stuck = ok.filter(glued).length;
    const times = ok.map(m => m.time).sort();
    const days = times.length > 1 ? (new Date(times[times.length - 1].replace(' ', 'T')) - new Date(times[0].replace(' ', 'T'))) / 864e5 : 0;
    const every = Math.max(1, Math.floor(days * 0.7));
    say((short ? '頁面有 ' + expect + ' 場，只' : '') + '讀到 ' + ok.length + ' 場\n' + times[0] + '\n到 ' + times[times.length - 1] +
      (ok.length < got.length ? '\n另有 ' + (got.length - ok.length) + ' 場缺少時間，已略過。' : '') +
      (part ? '\n其中 ' + part + ' 場沒有詳細數據。' : '') +
      (noTeam ? '\n其中 ' + noTeam + ' 場陣容不完整。' : '') +
      (noGear ? '\n其中 ' + noGear + ' 場有玩家的數據或裝備沒抓到。' : '') +
      (stuck ? '\n其中 ' + stuck + ' 場有數字拆不開，先照原文保留。' : '') +
      (short || noTeam || noGear || stuck ? '\n請按「下載診斷檔」傳給 Claude。' : '\n建議每 ' + every + ' 天抓一次，才不會漏。'));

    const fileText = (list) => '{\n"player": ' + JSON.stringify(ME) + ',\n"matches": [\n' + list.map(m => JSON.stringify(m)).join(',\n') + '\n]\n}\n';
    const merge = old => {
      const map = new Map(old.map(m => [m.id, clean(m)]));
      let add = 0;
      for (const m of ok) {
        // 同一場重抓到時，以新的完整資料為準
        const old = map.get(m.id) || [...map.values()].find(o => o.time === m.time);
        if (!old) add++;
        if (old && full(old) && !full(m)) continue;
        if (old) map.delete(old.id);
        // 這次沒抓到陣容，就留著以前抓到的
        const keep = side => m[side].length ? m[side] : old?.[side] || [];
        map.set(m.id, { ...m, allies: keep('allies'), enemies: keep('enemies') });
      }
      return { list: [...map.values()].sort((a, b) => a.time < b.time ? 1 : -1), add };
    };

    if (window.showOpenFilePicker) button('併入 matches.json', async () => {
      try {
        const [h] = await showOpenFilePicker({ id: 'aov', types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }] });
        const raw = (await (await h.getFile()).text()).trim();
        let data;
        try { data = raw ? JSON.parse(raw) : { matches: [] }; } catch { data = null; }
        if (!data || !Array.isArray(data.matches)) { say('「' + h.name + '」不是歷史戰績檔，沒有寫入。請選 matches.json。'); return; }
        const gap = data.matches.length && !ok.some(m => data.matches.some(o => o.id === m.id));
        const r = merge(data.matches);
        const w = await h.createWritable();
        await w.write(fileText(r.list));
        await w.close();
        say('新增 ' + r.add + ' 場，目前共累積 ' + r.list.length + ' 場。' + (gap ? '\n注意：和上次的紀錄沒有重疊，中間可能漏了幾場。' : '') + '\n建議 ' + every + ' 天內再抓一次。');
      } catch (e) {
        if (e.name !== 'AbortError') say('沒有寫入：' + e.message);
      }
    });
    else button('下載這次的場次', () => download('matches-new.json', fileText(merge([]).list), 'application/json'));
  } catch (e) {
    say('沒有完成：' + e.message);
  }
  // 診斷檔：只留頁面結構和看得懂的標籤，其他玩家的名字、UID 一律遮掉
  const LABEL = /^(?:[\d\s.,:：%()（）|｜\/+-]|KDA|MVP|No|[KDA](?= ?\/|$)|對局|地圖|時間|勝利|失敗|敗北|我方|己方|隊友|敵方|對方|對手|[紅藍][方隊]|總|評分|名次|裝備|出裝|輸出|承傷|經濟|補兵|控場|治療|塔傷|排位|積分|額外|變化|分路|系統判定|英雄|玩家|名稱|暱稱|參團率?|信譽|分|秒|ID)*$/;
  const mask = root => {
    const c = root.cloneNode(true);
    c.querySelectorAll('script,style,input,select,textarea,iframe,noscript,#aov-grab').forEach(x => x.remove());
    const heroes = new Set([...c.querySelectorAll('img')].filter(i => /HeroHeadPath/.test(i.src)).flatMap(i => [tidy(i.alt), tidy(i.title)]).filter(Boolean));
    const mine = new Set([...c.querySelectorAll('table')].flatMap(t => {
      const ni = nameCell(headOf(t));
      return ni < 0 ? [] : [...t.rows].slice(1).filter(r => r.cells[ni] && isMe(r.cells[ni]));
    }));
    // 標題列和自己那一列照原樣，其餘只留數字和標籤
    const safe = (s, el) => {
      if (!s || s === ME || heroes.has(s) || LABEL.test(s)) return true;
      const tr = el.closest('tr');
      if (tr) return mine.has(tr) || (!!tr.querySelector('th') && !tr.querySelector('td'));
      return /^(對局時間|地圖|對局\s*ID|KDA)\s*[:：]/.test(s);
    };
    for (const t of textNodes(c)) if (!safe(tidy(t.data), t.parentElement)) t.data = '（遮住）';
    for (const el of [c, ...c.querySelectorAll('*')]) for (const a of [...el.attributes]) {
      if (/^(class|id|role|type|colspan|rowspan|data-bs-\w+|aria-(expanded|controls|hidden))$/.test(a.name)) continue;
      if (a.name === 'src') { el.setAttribute('src', /HeroHeadPath|equip|item/i.test(a.value) ? a.value.split('?')[0] : '（遮住）'); continue; }
      if (/^(alt|title)$/.test(a.name) && (heroes.has(tidy(a.value)) || /^裝備 \d+$/.test(tidy(a.value)))) continue;
      el.setAttribute(a.name, '');
    }
    return c.outerHTML.replace(/\d{9,}/g, '0');
  };
  if (diag) button('下載診斷檔', () => {
    const parts = [...samples].map(([kind, el]) => '<!-- 樣本：' + kind + ' -->\n' + mask(el));
    if (short) parts.push('<!-- 整頁 -->\n' + mask(document.querySelector('main') || document.body).slice(0, 300000));
    download('aov-history-sample.html', '<!-- 場次元素：' + findUnits().size + ' -->\n' + parts.join('\n'), 'text/html');
  });
  button('關閉', () => box.remove());
})();
