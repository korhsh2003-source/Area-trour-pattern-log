(() => {
  'use strict';
  const STORE_KEY = 'trout-pattern-log-v1';
  const $ = (id) => document.getElementById(id);
  let sessions = loadSessions();
  let deferredInstallPrompt = null;
  let currentDetailId = null;
  let toastTimer = null;

  function loadSessions() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) { return []; }
  }
  function saveSessions() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(sessions)); }
    catch (error) { showToast('저장 공간이 부족합니다. JSON 백업 후 일부 기록을 정리해 주세요.'); }
    renderAll();
  }
  function uid() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  function num(value) { if (value === '' || value === null || value === undefined) return null; const n = Number(value); return Number.isFinite(n) ? n : null; }
  function fmt(value, digits = 1) { return value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? '—' : Number(value).toFixed(digits); }
  function esc(value) { return String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function showToast(message) {
    const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }
  function localDate() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function totalHits(s) { const byPattern=(s.patterns || []).reduce((a,p) => a + (Number(p.hitCount) || 0), 0); return s.totalBites !== null && s.totalBites !== undefined ? Number(s.totalBites) : byPattern; }
  function totalPatternLanded(s) { return (s.patterns || []).reduce((a,p) => a + (Number(p.landedCount) || 0), 0); }
  function getLanded(s) { return s.totalLanded !== null && s.totalLanded !== undefined ? Number(s.totalLanded) : totalPatternLanded(s); }
  function displayDate(s) { return (s.date || '').replaceAll('-', '.'); }

  function navigate(page) {
    document.querySelectorAll('.page').forEach(el => el.classList.toggle('active', el.id === `page-${page}`));
    document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.go === page));
    window.location.hash = page;
    if (page === 'dashboard') renderDashboard();
    if (page === 'history') renderHistory();
    if (page === 'insights') renderInsights();
    if (page === 'settings') renderSettings();
    window.scrollTo({top:0,behavior:'smooth'});
  }
  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-go]');
    if (target) navigate(target.dataset.go);
  });

  const patternTemplate = (index, data = {}) => {
    const depth = data.depth || '중층';
    const types = ['스푼','크랭크','미노우','바텀','기타'];
    const actions = ['일정 릴링','슬로우 릴링','스톱앤고','리프트 앤 폴','드래깅','트위칭','매직 저크','바텀 노크','기타'];
    return `<div class="pattern-entry" data-pattern>
      <div class="pattern-entry-head"><strong>패턴 ${index + 1}</strong><button type="button" class="remove-pattern" aria-label="패턴 삭제" title="패턴 삭제">×</button></div>
      <div class="pattern-fields">
        <label>히트 시간<input data-field="time" type="time" value="${esc(data.time || '10:00')}"></label>
        <label>수심층<select data-field="depth">${['상층','중층','하층','바텀'].map(v=>`<option ${depth===v?'selected':''}>${v}</option>`).join('')}</select></label>
        <label>루어 종류<select data-field="lureType">${types.map(v=>`<option ${(data.lureType||'스푼')===v?'selected':''}>${v}</option>`).join('')}</select></label>
        <label>루어명<input data-field="lure" placeholder="예: 발케놈, 페피노" value="${esc(data.lure || '')}"></label>
        <label>무게 (g)<input data-field="weight" type="number" min="0" step="0.1" placeholder="2.8" value="${data.weight ?? ''}"></label>
        <label>색상 / 컬러<input data-field="color" placeholder="예: 골드, 올리브" value="${esc(data.color || '')}"></label>
        <label>액션<select data-field="action">${actions.map(v=>`<option ${(data.action||'일정 릴링')===v?'selected':''}>${v}</option>`).join('')}</select></label>
        <label>리트리브 속도<input data-field="speed" placeholder="예: 아주 느리게" value="${esc(data.speed || '')}"></label>
        <label>히트 횟수<input data-field="hitCount" type="number" min="0" step="1" value="${data.hitCount ?? 1}"></label>
        <label>랜딩 수<input data-field="landedCount" type="number" min="0" step="1" value="${data.landedCount ?? 0}"></label>
      </div>
      <label>추가 메모 <span class="optional">선택</span><input data-field="notes" placeholder="예: 바람 불 때 먼 거리에서 반응" value="${esc(data.notes || '')}"></label>
    </div>`;
  };
  function addPattern(data = {}) {
    const list = $('patternList'); const index = list.querySelectorAll('[data-pattern]').length;
    list.insertAdjacentHTML('beforeend', patternTemplate(index, data)); renumberPatterns();
  }
  function renumberPatterns() { $('patternList').querySelectorAll('[data-pattern]').forEach((el,i)=>{el.querySelector('.pattern-entry-head strong').textContent=`패턴 ${i+1}`;}); }
  $('addPatternBtn').addEventListener('click', () => addPattern());
  $('patternList').addEventListener('click', (event) => {
    if (event.target.closest('.remove-pattern')) { event.target.closest('[data-pattern]').remove(); renumberPatterns(); }
  });

  function readPatternEntries() {
    return [...$('patternList').querySelectorAll('[data-pattern]')].map(entry => {
      const get = (key) => entry.querySelector(`[data-field="${key}"]`)?.value ?? '';
      return { id:uid(), time:get('time'), depth:get('depth'), lureType:get('lureType'), lure:get('lure').trim(), weight:num(get('weight')), color:get('color').trim(), action:get('action'), speed:get('speed').trim(), hitCount:Number(get('hitCount') || 0), landedCount:Number(get('landedCount') || 0), notes:get('notes').trim() };
    }).filter(p => p.lure || p.hitCount > 0 || p.landedCount > 0);
  }
  function resetForm() {
    $('sessionForm').reset(); $('sessionDate').value = localDate(); $('startTime').value = '08:00'; $('endTime').value = '17:00'; $('totalLanded').value = ''; $('patternList').innerHTML = ''; addPattern();
    $('weatherStatus').textContent = '날씨를 불러오면 기온·기압·바람·습도 등이 자동 입력됩니다.'; $('weatherStatus').className = 'inline-status';
  }
  $('sessionDate').value = localDate();
  addPattern();
  $('sessionForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const venue = $('venue').value.trim();
    if (!venue) { showToast('낚시터 이름을 입력해 주세요.'); $('venue').focus(); return; }
    const patterns = readPatternEntries();
    const session = {
      id:uid(), createdAt:new Date().toISOString(), date:$('sessionDate').value, startTime:$('startTime').value, endTime:$('endTime').value,
      venue, venueMemo:$('venueMemo').value.trim(), waterTemp:num($('waterTemp').value),
      weather:{ airTemp:num($('airTemp').value), humidity:num($('humidity').value), pressure:num($('pressure').value), windSpeed:num($('windSpeed').value), windDirection:$('windDirection').value.trim(), precipitation:num($('precipitation').value), weatherText:$('weatherText').value.trim(), weatherAt:$('weatherAt').value.trim(), latitude:num($('latitude').value), longitude:num($('longitude').value), source:$('weatherAt').value ? 'Open-Meteo snapshot' : 'manual/unknown' },
      totalLanded:num($('totalLanded').value), totalBites:num($('totalBites').value), notes:$('sessionNotes').value.trim(), patterns
    };
    sessions.unshift(session); saveSessions(); resetForm(); showToast('조행 기록을 저장했습니다.'); navigate('dashboard');
  });

  const weatherCodes = {0:'맑음',1:'대체로 맑음',2:'부분적으로 흐림',3:'흐림',45:'안개',48:'착빙 안개',51:'이슬비',53:'이슬비',55:'강한 이슬비',56:'어는 이슬비',57:'어는 이슬비',61:'약한 비',63:'비',65:'강한 비',66:'어는 비',67:'강한 어는 비',71:'약한 눈',73:'눈',75:'강한 눈',77:'싸락눈',80:'소나기',81:'소나기',82:'강한 소나기',85:'눈 소나기',86:'강한 눈 소나기',95:'뇌우',96:'우박 동반 뇌우',99:'강한 우박 뇌우'};
  function degToDirection(deg) { if (deg === null || deg === undefined) return ''; return ['북','북북동','북동','동북동','동','동남동','남동','남남동','남','남남서','남서','서남서','서','서북서','북서','북북서'][Math.round(deg/22.5)%16] + ` (${Math.round(deg)}°)`; }
  function getPosition() {
    return new Promise((resolve,reject) => {
      if (!navigator.geolocation) return reject(new Error('이 브라우저에서는 위치 기능을 사용할 수 없습니다.'));
      navigator.geolocation.getCurrentPosition(pos => resolve({lat:pos.coords.latitude,lon:pos.coords.longitude}), err => reject(new Error(err.code===1?'위치 권한이 거부되었습니다. 위도·경도를 직접 입력해 주세요.':'위치를 확인하지 못했습니다.')), {enableHighAccuracy:false,timeout:12000,maximumAge:300000});
    });
  }
  $('weatherBtn').addEventListener('click', async () => {
    const btn = $('weatherBtn'); const status = $('weatherStatus'); btn.disabled = true; btn.textContent = '조회 중…'; status.className='inline-status'; status.textContent='현재 위치와 날씨를 조회하고 있습니다.';
    try {
      let lat = num($('latitude').value), lon = num($('longitude').value);
      if (lat === null || lon === null) { const pos = await getPosition(); lat=pos.lat; lon=pos.lon; }
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) throw new Error('위도·경도 범위를 확인해 주세요.');
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({latitude:lat,longitude:lon,current:'temperature_2m,relative_humidity_2m,precipitation,pressure_msl,wind_speed_10m,wind_direction_10m,weather_code',wind_speed_unit:'ms',timezone:'auto'}).toString();
      const response = await fetch(url); if (!response.ok) throw new Error('날씨 서버 응답 오류');
      const data = await response.json(); const c = data.current; if (!c) throw new Error('현재 날씨 데이터가 없습니다.');
      $('latitude').value=lat.toFixed(5); $('longitude').value=lon.toFixed(5);
      $('airTemp').value=c.temperature_2m ?? ''; $('humidity').value=c.relative_humidity_2m ?? ''; $('pressure').value=c.pressure_msl ?? '';
      $('windSpeed').value=c.wind_speed_10m ?? ''; $('windDirection').value=degToDirection(c.wind_direction_10m); $('precipitation').value=c.precipitation ?? '';
      $('weatherText').value=weatherCodes[c.weather_code] || `날씨 코드 ${c.weather_code}`; $('weatherAt').value=(c.time || '').replace('T',' ');
      status.className='inline-status success'; status.textContent=`날씨를 가져왔습니다 · ${data.timezone || '현지 시간'} · ${$('weatherAt').value}`;
    } catch (error) { status.className='inline-status error'; status.textContent=error.message || '날씨를 가져오지 못했습니다.'; }
    finally { btn.disabled=false; btn.textContent='⌖ 날씨 가져오기'; }
  });

  function renderSessionItem(s) {
    const landed=getLanded(s), hits=totalHits(s), temp=s.waterTemp===null||s.waterTemp===undefined?'수온 미입력':`${fmt(s.waterTemp)}°C`;
    return `<article class="session-item" data-session-id="${esc(s.id)}" tabindex="0" role="button" aria-label="${esc(s.venue)} ${esc(displayDate(s))} 상세 보기"><div class="session-main"><div class="session-date">${esc(displayDate(s))} · ${esc(s.startTime || '시간 미기록')}</div><div class="session-name">${esc(s.venue)}${s.venueMemo?` <span style="font-weight:400;color:#879488">· ${esc(s.venueMemo)}</span>`:''}</div><div class="session-meta">${temp} · ${esc(s.weather?.weatherText || '날씨 미기록')} · 패턴 ${(s.patterns||[]).length}건</div></div><div class="session-metrics"><div><b>${landed}</b><small>LANDING</small></div><div><b>${hits}</b><small>HITS</small></div></div></article>`;
  }
  function renderDashboard() {
    const totalLanded=sessions.reduce((a,s)=>a+getLanded(s),0), hits=sessions.reduce((a,s)=>a+totalHits(s),0), temps=sessions.map(s=>s.waterTemp).filter(v=>v!==null&&v!==undefined&&Number.isFinite(Number(v)));
    $('statSessions').textContent=sessions.length; $('statLanded').textContent=totalLanded; $('statHits').textContent=hits; $('statTemp').textContent=temps.length?`${fmt(temps.reduce((a,b)=>a+Number(b),0)/temps.length)}°`:'—'; $('dataCount').textContent=`${sessions.length}개 세션`;
    const recent=[...sessions].sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,4);
    $('recentSessions').className=recent.length?'session-list':'session-list empty-state';
    $('recentSessions').innerHTML=recent.length?recent.map(renderSessionItem).join(''):`<div class="empty-symbol">◌</div><strong>아직 기록이 없습니다.</strong><p>첫 조행을 저장하면 이곳에 모아 보여드릴게요.</p><button class="secondary-button" data-go="new">첫 조행 기록하기</button>`;
    $('dashboardInsight').textContent=buildDashboardInsight();
  }
  function buildDashboardInsight() {
    const withTemp=sessions.filter(s=>s.waterTemp!==null&&s.waterTemp!==undefined);
    if (sessions.length===0) return '기록이 쌓이면 나만의 히트 패턴을 찾아드려요.';
    if (withTemp.length<3) return `현재 ${sessions.length}회 출조를 기록했어요. 수온을 포함한 기록이 3회 이상 쌓이면 유사 조건을 비교할 수 있습니다.`;
    const last=withTemp[0]; const comparable=withTemp.filter(s=>Math.abs(Number(s.waterTemp)-Number(last.waterTemp))<=2 && s.id!==last.id);
    if (!comparable.length) return `최근 기록 수온은 ${fmt(last.waterTemp)}°C입니다. 비슷한 수온대의 조행이 더 쌓이면 유영층과 루어 경향을 비교할 수 있어요.`;
    const layers={}; comparable.flatMap(s=>s.patterns||[]).forEach(p=>{layers[p.depth]=(layers[p.depth]||0)+(Number(p.hitCount)||0);});
    const top=Object.entries(layers).sort((a,b)=>b[1]-a[1])[0];
    return top?`최근 수온 ${fmt(last.waterTemp)}°C와 ±2°C 이내인 과거 ${comparable.length}회 조행에서는 ${top[0]} 히트가 가장 많이 기록됐어요.`:'유사 수온 조행이 있습니다. 패턴 기록을 추가하면 비교가 더 정확해집니다.';
  }
  function renderHistory() {
    const q=$('historySearch').value.trim().toLowerCase(), sort=$('historySort').value;
    let rows=sessions.filter(s=>`${s.venue} ${s.venueMemo||''} ${s.notes||''}`.toLowerCase().includes(q));
    rows.sort((a,b)=>sort==='oldest'?(a.date||'').localeCompare(b.date||''):sort==='landed'?getLanded(b)-getLanded(a):(b.date||'').localeCompare(a.date||''));
    $('historyList').className=rows.length?'session-list':'session-list empty-state';
    $('historyList').innerHTML=rows.length?rows.map(renderSessionItem).join(''):`<div class="empty-symbol">◌</div><strong>${sessions.length?'검색 결과가 없습니다.':'저장된 조행이 없습니다.'}</strong><p>${sessions.length?'검색어를 바꿔보세요.':'조행 기록을 저장하면 이곳에서 확인할 수 있습니다.'}</p>`;
  }
  $('historySearch').addEventListener('input', renderHistory); $('historySort').addEventListener('change', renderHistory);
  function openDetail(id) {
    const s=sessions.find(x=>x.id===id); if(!s)return; currentDetailId=id;
    $('detailTitle').textContent=`${s.venue} · ${displayDate(s)}`;
    const w=s.weather||{};
    const cells=[['출조 시간',`${s.startTime||'—'} ~ ${s.endTime||'—'}`],['수온',s.waterTemp===null||s.waterTemp===undefined?'—':`${fmt(s.waterTemp)}°C`],['랜딩',`${getLanded(s)}마리`],['히트 기록',`${totalHits(s)}회`],['기온',w.airTemp===null||w.airTemp===undefined?'—':`${fmt(w.airTemp)}°C`],['날씨',w.weatherText||'—'],['기압',w.pressure===null||w.pressure===undefined?'—':`${fmt(w.pressure)} hPa`],['풍속 / 풍향',`${w.windSpeed===null||w.windSpeed===undefined?'—':`${fmt(w.windSpeed)} m/s`} ${w.windDirection||''}`],['습도',w.humidity===null||w.humidity===undefined?'—':`${w.humidity}%`],['강수량',w.precipitation===null||w.precipitation===undefined?'—':`${fmt(w.precipitation)} mm`]];
    const patterns=(s.patterns||[]).map(p=>`<div class="detail-pattern"><strong>${esc(p.time||'시간 미기록')} · ${esc(p.depth||'층 미기록')} · ${esc(p.lure||p.lureType||'루어 미기록')} ${p.weight!==null&&p.weight!==undefined?`${fmt(p.weight)}g`:''}</strong><p>${esc(p.lureType||'')} ${p.color?`· ${esc(p.color)}`:''} · ${esc(p.action||'액션 미기록')} ${p.speed?`· ${esc(p.speed)}`:''}<br>히트 ${Number(p.hitCount)||0}회 / 랜딩 ${Number(p.landedCount)||0}마리${p.notes?`<br>${esc(p.notes)}`:''}</p></div>`).join('') || '<p class="help-text">별도 패턴 기록이 없습니다.</p>';
    $('detailContent').innerHTML=`<div class="detail-section"><h3>환경 및 조과</h3><div class="detail-grid">${cells.map(([k,v])=>`<div class="detail-cell"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>${s.venueMemo?`<p class="help-text">장소 메모: ${esc(s.venueMemo)}</p>`:''}${s.notes?`<p class="help-text" style="margin-top:12px">조행 메모: ${esc(s.notes)}</p>`:''}</div><div class="detail-section"><h3>히트 패턴 · ${(s.patterns||[]).length}건</h3>${patterns}</div><p class="help-text">날씨 조회 기록: ${esc(w.weatherAt||'없음')} · ${esc(w.source||'')}</p>`;
    $('detailDialog').showModal();
  }
  $('historyList').addEventListener('click', event=>{const item=event.target.closest('[data-session-id]');if(item)openDetail(item.dataset.sessionId);});
  $('recentSessions').addEventListener('click', event=>{const item=event.target.closest('[data-session-id]');if(item)openDetail(item.dataset.sessionId);});
  ['historyList','recentSessions'].forEach(id=>$(id).addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('[data-session-id]')){event.preventDefault();openDetail(event.target.dataset.sessionId);}}));
  function closeDetail(){ $('detailDialog').close(); currentDetailId=null; }
  $('closeDetail').addEventListener('click',closeDetail); $('closeDetailBottom').addEventListener('click',closeDetail);
  $('deleteSessionBtn').addEventListener('click',()=>{if(!currentDetailId)return;if(!confirm('이 조행 기록을 삭제할까요? 삭제 후에는 복구할 수 없습니다.'))return;sessions=sessions.filter(s=>s.id!==currentDetailId);closeDetail();saveSessions();showToast('조행 기록을 삭제했습니다.');});

  const depthColors={상층:'#a8c77d',중층:'#64977a',하층:'#47715f',바텀:'#324e43'};
  function renderInsights() {
    const patterns=sessions.flatMap(s=>(s.patterns||[]).map(p=>({...p,session:s}))).filter(p=>p.lure||p.hitCount>0);
    const tempRows={}; const tempSessions=sessions.filter(s=>s.waterTemp!==null&&s.waterTemp!==undefined);
    tempSessions.forEach(s=>{const t=Number(s.waterTemp);const key=t<8?'8°C 미만':t<12?'8–11.9°C':t<16?'12–15.9°C':'16°C 이상';if(!tempRows[key])tempRows[key]={상층:0,중층:0,하층:0,바텀:0,total:0};(s.patterns||[]).forEach(p=>{const n=Number(p.hitCount)||0;tempRows[key][p.depth]=(tempRows[key][p.depth]||0)+n;tempRows[key].total+=n;});});
    const keys=['8°C 미만','8–11.9°C','12–15.9°C','16°C 이상'].filter(k=>tempRows[k]);
    $('tempLayerChart').innerHTML=keys.length?`<div class="legend">${Object.entries(depthColors).map(([k,c])=>`<span><i style="background:${c}"></i>${k}</span>`).join('')}</div><div class="stack-chart">${keys.map(k=>{const row=tempRows[k],total=row.total||1;return `<div class="stack-row"><span class="stack-label">${k}</span><div class="stack-track">${Object.entries(depthColors).map(([d,c])=>`<i class="stack-seg" title="${d}: ${row[d]||0}" style="width:${(row[d]||0)/total*100}%;background:${c}"></i>`).join('')}</div><span class="stack-value">${row.total}</span></div>`;}).join('')}</div><p class="help-text" style="margin-top:12px">수온 기록 ${tempSessions.length}회 · 패턴 히트 이벤트 기준</p>`:'<div class="chart-empty">수온과 패턴 기록이 쌓이면 분석할 수 있습니다.</div>';
    const lureMap={}; patterns.forEach(p=>{const key=p.lure||p.lureType||'이름 미기록';lureMap[key]=(lureMap[key]||0)+(Number(p.hitCount)||0);});
    $('lureChart').innerHTML=renderBars(lureMap,'기록된 히트가 없습니다.');
    const timeMap={'오전 이른 시간':0,'오전 후반':0,'오후':0,'저녁':0};
    patterns.forEach(p=>{const h=Number((p.time||'12:00').split(':')[0]);const key=h<10?'오전 이른 시간':h<12?'오전 후반':h<17?'오후':'저녁';timeMap[key]+=Number(p.hitCount)||0;});
    $('timeChart').innerHTML=renderBars(timeMap,'시간이 포함된 패턴 기록이 없습니다.');
    const weatherMap={}; sessions.forEach(s=>{const key=s.weather?.weatherText||'날씨 미기록';weatherMap[key]=(weatherMap[key]||0)+getLanded(s);});
    $('weatherChart').innerHTML=renderBars(weatherMap,'날씨가 기록된 조행이 없습니다.');
    renderRecommendations();
  }
  function renderBars(map,emptyText) {
    const entries=Object.entries(map).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,7); if(!entries.length)return `<div class="chart-empty">${emptyText}</div>`;
    const max=Math.max(...entries.map(e=>e[1]),1);
    return `<div class="bar-list">${entries.map(([name,value])=>`<div class="bar-item"><span class="bar-label" title="${esc(name)}">${esc(name)}</span><div class="bar-track"><div class="bar-fill" style="width:${value/max*100}%"></div></div><span class="bar-value">${value}</span></div>`).join('')}</div>`;
  }
  function renderRecommendations() {
    const valid=sessions.filter(s=>s.waterTemp!==null&&s.waterTemp!==undefined&&Number.isFinite(Number(s.waterTemp))).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    if(valid.length<3){$('recommendations').innerHTML=`<div class="chart-empty">수온이 입력된 조행이 ${valid.length}회입니다. 3회 이상 기록하면 최근 수온과 유사한 과거 패턴을 비교합니다.</div>`;return;}
    const latest=valid[0], similar=valid.slice(1).filter(s=>Math.abs(Number(s.waterTemp)-Number(latest.waterTemp))<=2);
    if(!similar.length){$('recommendations').innerHTML=`<div class="recommendation"><strong>최근 기록 수온 ${fmt(latest.waterTemp)}°C</strong><p>±2°C 범위의 과거 조행이 아직 없습니다. 조행을 더 쌓으면 유사 수온대 결과가 표시됩니다.</p></div>`;return;}
    const all=similar.flatMap(s=>(s.patterns||[]).map(p=>({...p,date:s.date,venue:s.venue}))); const count=all.reduce((a,p)=>a+(Number(p.hitCount)||0),0);
    const aggregate=(key)=>{const m={};all.forEach(p=>{const k=p[key]||'미기록';m[k]=(m[k]||0)+(Number(p.hitCount)||0);});return Object.entries(m).sort((a,b)=>b[1]-a[1])[0];};
    const layer=aggregate('depth'), lure=aggregate('lure'), action=aggregate('action');
    const cards=[];
    cards.push(`<div class="recommendation"><strong>비슷한 수온의 과거 기록 ${similar.length}회</strong><p>최근 기록 ${fmt(latest.waterTemp)}°C 기준 ±2°C 범위입니다. 해당 기록에서 히트 이벤트 ${count}회가 집계됐습니다.</p></div>`);
    if(layer)cards.push(`<div class="recommendation"><strong>자주 기록된 수심층: ${esc(layer[0])}</strong><p>유사 조건 패턴에서 ${layer[1]}회 히트가 기록됐습니다. 먼저 탐색해 볼 후보층으로 참고하세요.</p></div>`);
    if(lure)cards.push(`<div class="recommendation"><strong>자주 기록된 루어: ${esc(lure[0])}</strong><p>${lure[1]}회 히트 기록이 있습니다. 루어 단독 효과가 아니라 당시 액션·시간·장소가 함께 반영된 관측치입니다.</p></div>`);
    if(action)cards.push(`<div class="recommendation"><strong>자주 기록된 액션: ${esc(action[0])}</strong><p>유사 조건에서 ${action[1]}회 히트로 기록됐습니다.</p></div>`);
    $('recommendations').innerHTML=cards.join('');
  }
  function renderSettings(){ $('dataCount').textContent=`${sessions.length}개 세션 · ${sessions.reduce((a,s)=>a+(s.patterns||[]).length,0)}개 패턴`; }
  function renderAll(){renderDashboard();renderHistory();renderInsights();renderSettings();}

  function downloadBlob(content,type,filename) {
    const blob=new Blob([content],{type}); const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  $('exportBtn').addEventListener('click',()=>{const payload={app:'Trout Pattern Log',version:'1.0.0',exportedAt:new Date().toISOString(),sessions};downloadBlob(JSON.stringify(payload,null,2),'application/json',`trout-pattern-log-${localDate()}.json`);showToast('JSON 백업 파일을 만들었습니다.');});
  $('importFile').addEventListener('change',async(event)=>{const file=event.target.files?.[0];if(!file)return;try{const obj=JSON.parse(await file.text());const incoming=Array.isArray(obj)?obj:obj.sessions;if(!Array.isArray(incoming))throw new Error('올바른 백업 파일이 아닙니다.');const known=new Set(sessions.map(s=>s.id));const valid=incoming.filter(s=>s&&typeof s==='object'&&s.date&&s.venue).map(s=>({...s,id:s.id||uid(),patterns:Array.isArray(s.patterns)?s.patterns:[],weather:s.weather||{}}));const fresh=valid.filter(s=>!known.has(s.id));sessions=[...fresh,...sessions];saveSessions();showToast(`${fresh.length}개 조행을 가져왔습니다. (중복 제외)`);}catch(error){showToast(error.message||'파일을 읽지 못했습니다.');}finally{event.target.value='';}});
  $('csvBtn').addEventListener('click',()=>{const rows=[['date','venue','water_temp_c','weather','air_temp_c','pressure_hpa','wind_speed_ms','session_landed','pattern_time','depth','lure_type','lure','weight_g','color','action','speed','hit_count','pattern_landed','pattern_notes']];sessions.forEach(s=>{(s.patterns?.length?s.patterns:[{}]).forEach(p=>rows.push([s.date,s.venue,s.waterTemp,s.weather?.weatherText,s.weather?.airTemp,s.weather?.pressure,s.weather?.windSpeed,getLanded(s),p.time,p.depth,p.lureType,p.lure,p.weight,p.color,p.action,p.speed,p.hitCount,p.landedCount,p.notes]));});const csv='\ufeff'+rows.map(r=>r.map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(',')).join('\r\n');downloadBlob(csv,'text/csv;charset=utf-8',`trout-pattern-log-${localDate()}.csv`);showToast('CSV 파일을 내보냈습니다.');});
  $('clearBtn').addEventListener('click',()=>{if(!confirm('모든 조행과 패턴 기록을 영구 삭제할까요? 먼저 JSON 백업을 권장합니다.'))return;sessions=[];saveSessions();showToast('모든 기록을 삭제했습니다.');});

  window.addEventListener('beforeinstallprompt',(event)=>{event.preventDefault();deferredInstallPrompt=event;$('installBtn').hidden=false;});
  $('installBtn').addEventListener('click',async()=>{if(!deferredInstallPrompt){showToast('브라우저 메뉴에서 홈 화면에 추가를 선택해 주세요.');return;}deferredInstallPrompt.prompt();await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;$('installBtn').hidden=true;});
  if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  const initial=(location.hash||'#dashboard').slice(1); navigate(['dashboard','new','history','insights','settings'].includes(initial)?initial:'dashboard');
  renderAll();
})();
