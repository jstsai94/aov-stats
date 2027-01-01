// 「抓傳說戰績」書籤的原始碼。在 AOV 排行榜的玩家資訊頁執行，輸出網站用的 data.json。
// 只輸出白名單欄位：不含 UID、Acnt ID、信譽、簽名、登入時間。
(async () => {
  const ME = '有錢有閒.'; // 自己的玩家名稱：存成 data.json；其他玩家存成「名稱.json」
  document.getElementById('aov-grab')?.remove();
  const box = document.createElement('div');
  box.id = 'aov-grab';
  box.style.cssText = 'position:fixed;top:20px;right:20px;z-index:99999;max-width:320px;background:rgb(17,26,46);color:white;padding:14px 18px;border:1px solid rgb(234,179,8);border-radius:10px;font:14px/1.6 sans-serif;white-space:pre-line';
  const msg = document.createElement('div');
  box.append(msg);
  document.body.append(box);
  const say = s => { msg.textContent = s; };
  const button = (label, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'margin:10px 8px 0 0;padding:8px 14px;border:0;border-radius:8px;background:rgb(234,179,8);color:black;font-weight:700;cursor:pointer';
    b.onclick = fn;
    box.append(b);
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (ok, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (ok()) return true; await sleep(25); }
    return ok();
  };
  const leaf = (root, label) => [...root.querySelectorAll('button,div,span,li,a')].find(e => e.childElementCount === 0 && e.textContent.trim() === label);
  const pct = (w, g) => g > 0 ? +(w / g * 100).toFixed(1) : null;
  const games = n => n.toLocaleString('en-US') + ' 場';
  const rate = (w, g) => g > 0 ? (w / g * 100).toFixed(2) + '%' : '—';

  // 把一個賽季分頁的文字拆成各模式
  const modes = text => {
    const out = [];
    const re = /(?:^|\n)(一般對戰|排位賽|巔峰賽)\s*\n([\s\S]*?)(?=\n(?:一般對戰|排位賽|巔峰賽)\s*\n|$)/g;
    for (const m of text.matchAll(re)) {
      const wl = m[2].match(/勝場\s*\/\s*敗場：\s*([\d,]+)\s*\/\s*([\d,]+)/);
      if (!wl) continue;
      const n = s => +s.replace(/,/g, '');
      const f = r => parseFloat((m[2].match(r) || [])[1] || 0);
      const avg = m[2].match(/平均 K\/D\/A：\s*([\d.]+)\s*\/\s*([\d.]+)\s*\/\s*([\d.]+)/) || [0, 0, 0, 0];
      const w = n(wl[1]), g = w + n(wl[2]);
      if (g) out.push({ mode: m[1], w, g, k: avg[1] * g, d: avg[2] * g, a: avg[3] * g, kda: f(/KDA：\s*([\d.]+)/), score: f(/(?:表現分\(平均\)|平均評分)：\s*([\d.]+)/), gpm: f(/每分鐘收入：\s*([\d.]+)/),
        avg: [+avg[1], +avg[2], +avg[3]],
        dmg: f(/(?:對英雄傷害|輸出)：\s*平均\s*([\d.]+)/), taken: f(/(?:受英雄傷害|承傷)：\s*平均\s*([\d.]+)/),
        min: f(/遊玩時數：\s*(\d+)\s*小時/) * 60 + f(/遊玩時數：\s*(?:\d+\s*小時\s*)?(\d+)\s*分鐘/),
        medals: (m[2].match(/金\/銀\/MVP 次數：\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/) || []).slice(1).map(Number) });
    }
    return out;
  };

  // 點開英雄時顯示的細節：每個模式一筆，輸出與承傷是場均
  const detail = list => list.map(x => ({
    mode: x.mode, g: x.g, wr: pct(x.w, x.g), kda: x.kda, avg: x.avg, dmg: Math.round(x.dmg), taken: Math.round(x.taken),
    gpm: x.gpm, score: +x.score.toFixed(1), min: x.min, ...(x.medals.length ? { medals: x.medals } : {})
  }));

  try {
    const page = document.body.innerText;
    const lines = page.slice(page.indexOf('玩家資訊')).split('\n').map(s => s.trim()).filter(Boolean);
    if (lines[0] !== '玩家資訊' || !leaf(document, '英雄數據')) throw new Error('請先打開某位玩家的「玩家資訊」頁，再按書籤。');
    const name = lines[1];

    const readTab = async (label, mark) => {
      say('讀取' + label + '…');
      leaf(document, label)?.click();
      await until(() => mark.test(document.body.innerText), 3000);
      return document.body.innerText;
    };
    const rank = await readTab('排位資訊', /目前段位：/);
    const mode = await readTab('模式勝率', /排位賽：\s*\d+\s*\/\s*\d+/);
    const pick = (t, re) => (t.match(re) || [])[1]?.trim() || '—';
    const sr = rank.match(/本賽季排位\(勝場\/總場\)：\s*(\d+)\s*\/\s*(\d+)/);
    const ar = mode.match(/排位賽：\s*(\d+)\s*\/\s*(\d+)/);

    say('切換到英雄數據…');
    leaf(document, '英雄數據').click();
    const isHead = e => e.innerText && e.innerText.includes('總場次：') && e.innerText.includes('歷史最高戰力：');
    await until(() => [...document.querySelectorAll('div')].some(isHead), 5000);
    await sleep(400);
    const divs = [...document.querySelectorAll('div')].filter(isHead);
    const heads = divs.filter(c => !divs.some(o => o !== c && c.contains(o)));
    if (!heads.length) throw new Error('找不到英雄數據，請重新整理頁面後再試。');
    const cardOf = h => {
      let cur = h;
      while (cur.parentElement && cur.parentElement !== document.body) {
        if ((cur.parentElement.innerText.match(/歷史最高戰力：/g) || []).length > 1) break;
        cur = cur.parentElement;
      }
      return cur;
    };

    const heroes = [], count = {}, missed = [];
    const sum = { g: 0, w: 0, sg: 0, sw: 0 };
    for (let i = 0; i < heads.length; i++) {
      say('讀取英雄 ' + (i + 1) + ' / ' + heads.length);
      const card = cardOf(heads[i]);
      const body = () => { const t = card.innerText, k = t.lastIndexOf('目前賽季資料'); return k < 0 ? '' : t.slice(k + 6).trim(); };
      if (!card.innerText.includes('目前賽季資料')) {
        (card.querySelector('svg')?.parentElement || heads[i]).click();
        await until(() => card.innerText.includes('目前賽季資料'), 1000);
      }
      const isSeason = t => t.includes('表現分(平均)');
      const isCareer = t => /對英雄傷害：|平均評分：/.test(t);
      const before = body();
      leaf(card, '總賽季資料')?.click();
      await until(() => { const t = body(); return isCareer(t) || (t !== before && t.includes('敗場：') && !isSeason(t)); }, 900);
      const career = isSeason(body()) ? '' : body();
      leaf(card, '目前賽季資料')?.click();
      const switched = await until(() => body() !== career && !isCareer(body()), 900);
      const season = switched ? body() : '';

      const head = card.innerText;
      let hero = head.split('\n')[0].split('總場次：')[0].trim();
      count[hero] = (count[hero] || 0) + 1;
      if (count[hero] > 1) hero += '(' + count[hero] + ')';
      const g = +(head.match(/總場次：\s*(\d+)/) || [])[1] || 0;
      const wl = head.match(/勝敗場：\s*(\d+)\s*-\s*(\d+)/);
      const w = wl ? +wl[1] : 0;
      const src = [...card.querySelectorAll('img')].map(x => x.src).find(s => s.includes('HeroHeadPath')) || '';
      const C = modes(career), S = modes(season), cr = C.find(x => x.mode === '排位賽'), r = S.find(x => x.mode === '排位賽');
      const add = k => S.reduce((t, x) => t + x[k], 0), mean = k => S.reduce((t, x) => t + x[k] * x.g, 0) / add('g');
      const sg = add('g'), sw = add('w');
      if (!C.length || !switched) missed.push(hero);
      sum.g += g; sum.w += w; sum.sg += sg; sum.sw += sw;
      heroes.push({
        name: hero, hid: (src.match(/HeroHeadPath\/(\d+)/) || [])[1] || '',
        allGames: g, allWr: pct(w, g),
        allRankGames: cr ? cr.g : C.length ? 0 : null, allRankWr: cr ? pct(cr.w, cr.g) : null,
        seasonGames: sg, seasonWr: pct(sw, sg), seasonRankGames: r ? r.g : 0, seasonRankWr: r ? pct(r.w, r.g) : null,
        kda: !sg ? null : S.length === 1 ? S[0].kda : +((add('k') + add('a')) / Math.max(1, Math.round(add('d')))).toFixed(2),
        gpm: sg ? Math.round(mean('gpm')) : null, score: sg ? +mean('score').toFixed(1) : null,
        rankKda: r ? r.kda : null, rankGpm: r ? r.gpm : null, rankScore: r ? +r.score.toFixed(1) : null,
        detail: { season: detail(S), all: detail(C) }
      });
    }

    const profile = {
      name, currRank: pick(rank, /目前段位：\s*([^\n]+)/), maxRank: pick(rank, /歷史最高段位：\s*([^\n]+)/),
      allGames: games(sum.g), allWr: rate(sum.w, sum.g),
      allRankGames: ar ? games(+ar[2]) : '—', allRankWr: ar ? rate(+ar[1], +ar[2]) : '—',
      seasonGames: games(sum.sg), seasonWr: rate(sum.sw, sum.sg),
      seasonRankGames: sr ? games(+sr[2]) : '—', seasonRankWr: sr ? rate(+sr[1], +sr[2]) : '—',
      updated: new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' }).slice(0, 16)
    };
    const text = '{\n"profile": ' + JSON.stringify(profile) + ',\n"heroes": [\n' + heroes.map(h => JSON.stringify(h)).join(',\n') + '\n]\n}\n';
    const file = name === ME ? 'data.json' : name.replace(/[\\/:*?"<>|]/g, '_') + '.json';

    say(name + '：讀到 ' + heroes.length + ' 隻英雄' + (missed.length
      ? '\n有 ' + missed.length + ' 隻沒讀完整：' + missed.slice(0, 5).join('、') + (missed.length > 5 ? '…' : '') + '\n建議重新整理頁面再抓一次。'
      : '，資料完整。'));
    // 存檔視窗一定要由點擊觸發，所以最後留一顆按鈕
    button('儲存 ' + file, async () => {
      try {
        if (!window.showSaveFilePicker) throw 0;
        const h = await showSaveFilePicker({ id: 'aov', suggestedName: file, types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }] });
        const out = await h.createWritable();
        await out.write(text);
        await out.close();
        say('已儲存 ' + h.name);
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.download = file;
        a.click();
        say('已下載 ' + file + '，請把它移到專案資料夾。');
      }
    });
  } catch (e) {
    say('沒有完成：' + e.message);
  }
  button('關閉', () => box.remove());
})();
