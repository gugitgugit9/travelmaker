/* 트래블메이커 프로토타입 공용: 일정 시간 규칙 + "이어서 추가" 시트
 * 규칙 출처: docs/planning/service-definition.md 8-2 "일정 시간 규칙"
 *  - 일정 = 시작 시간(start, 분) + 소요 시간(dur, 분)
 *  - fixed(📌 시간 고정): 예약에서 읽은 시간 / 사용자가 시작 시간을 직접 고친 일정 → true
 *                         이어서 추가로 자동으로 이어진 일정 → false (따라가기)
 *  - 바꾼 뒤에는 따라가기 일정만 직전 일정 끝 시간에 이어 붙고, 고정 일정은 그대로
 *  - 고정 일정과 겹치면 overlap 표시 (자동으로 고치지 않음)
 */
(function(){
  const pad=n=>String(n).padStart(2,'0');
  const fmt=m=>{ m=((m%1440)+1440)%1440; return `${pad(Math.floor(m/60))}:${pad(m%60)}`; };
  const parse=t=>{ const [h,mm]=t.split(':').map(Number); return h*60+mm; };
  const durLabel=d=> d<60?`${d}분`: d%60? `${Math.floor(d/60)}시간 ${d%60}분` : `${d/60}시간`;
  const end=it=>it.start+it.dur;

  /** 순서대로 다시 이어 붙이기. anchor = 이 날 첫 일정이 따라가기일 때 쓸 시작 시간 */
  function cascade(list, anchor){
    const live=list.filter(it=>it.status!=='skipped');
    live.forEach((it,i)=>{
      if(it.fixed) return;
      if(i===0){ if(anchor!=null) it.start=anchor; return; }
      it.start=end(live[i-1]);
    });
    markOverlaps(list);
    return list;
  }
  function markOverlaps(list){
    const live=list.filter(it=>it.status!=='skipped');
    list.forEach(it=>it.overlap=false);
    for(let i=1;i<live.length;i++){
      if(live[i].start<end(live[i-1])){ live[i].overlap=true; live[i-1].overlap=true; }
    }
  }
  /** 첫 일정의 원래 시작 시간 (순서를 바꿔도 하루의 시작점은 유지) */
  const anchorOf=list=>{ const live=list.filter(it=>it.status!=='skipped'); return live.length?Math.min(...live.map(it=>it.start)):9*60; };

  /* ---------- 이어서 추가 시트 ---------- */
  const CSS=`
  .qa-dim{position:absolute;inset:0;background:rgba(0,0,0,.5);z-index:70;opacity:0;pointer-events:none;transition:opacity .2s}
  .qa-dim.on{opacity:1;pointer-events:auto}
  .qa{position:absolute;left:0;right:0;bottom:0;z-index:71;background:#fff;border-radius:28px 28px 0 0;max-height:92%;display:flex;flex-direction:column;
      transform:translateY(100%);visibility:hidden;transition:transform .28s cubic-bezier(.33,1,.68,1),visibility .28s}
  .qa.on{transform:none;visibility:visible}
  .qa-head{padding:8px 20px 0;flex:none}
  .qa-grab{width:40px;height:4px;border-radius:9999px;background:#DADBDF;margin:4px auto 12px}
  .qa-title{display:flex;align-items:center;justify-content:space-between}
  .qa-title h2{font-size:20px;font-weight:700}
  .qa-x{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#6E6F73;margin-right:-10px}
  .qa-days{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:12px -20px 0;padding:0 20px}
  .qa-days::-webkit-scrollbar{display:none}
  .qa-days button{flex:none;min-height:40px;padding:0 12px;border-radius:9999px;background:#F7F8FB;font-size:13px;font-weight:600;color:#6E6F73}
  .qa-days button.on{background:#1B1C1F;color:#fff}
  .qa-body{flex:1;overflow-y:auto;padding:12px 20px 8px;scrollbar-width:none}
  .qa-body::-webkit-scrollbar{display:none}
  .qa-added{list-style:none;display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
  .qa-added li{display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:12px;background:#F5F6FF;font-size:13px;animation:qaIn .3s cubic-bezier(.33,1,.68,1)}
  .qa-added li b{font-weight:700;color:#4154FF;flex:none}
  .qa-added li span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
  .qa-added li.prev{background:#F7F8FB}.qa-added li.prev b{color:#6E6F73}
  @keyframes qaIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  @media (prefers-reduced-motion:reduce){.qa-added li{animation:none}}
  .qa-lbl{display:block;font-size:13px;font-weight:700;margin:14px 0 6px}
  .qa-lbl small{font-weight:500;color:#6E6F73;margin-left:4px}
  .qa-field{height:52px;border-radius:14px;border:1px solid #DADBDF;display:flex;align-items:center;padding:0 14px;gap:8px}
  .qa-field:focus-within{border:2px solid #4154FF;padding:0 13px}
  .qa-field input{flex:1;min-width:0;border:0;outline:0;font:inherit;font-size:16px;background:none;color:#1B1C1F}
  .qa-field input::placeholder{color:#B6B7BB}
  .qa-time{display:flex;align-items:center;gap:8px}
  .qa-time .auto{flex:1;height:52px;border-radius:14px;background:#F7F8FB;display:flex;align-items:center;padding:0 14px;gap:8px;font-size:16px;font-weight:700}
  .qa-time .auto small{font-size:12px;font-weight:600;color:#6E6F73}
  .qa-time .chg{min-height:44px;padding:0 10px;font-size:13px;font-weight:700;color:#4154FF}
  .qa-time input[type=time]{height:52px;border-radius:14px;border:2px solid #4154FF;padding:0 12px;font:inherit;font-size:16px;font-weight:700;flex:1}
  .qa-chips{display:flex;flex-wrap:wrap;gap:6px}
  .qa-chips button{min-height:44px;padding:0 14px;border-radius:9999px;border:1px solid #DADBDF;background:#fff;font-size:14px;font-weight:600;color:#6E6F73}
  .qa-chips button.on{background:#1B1C1F;border-color:#1B1C1F;color:#fff}
  .qa-custom{display:none;gap:8px;align-items:center;margin-top:8px}
  .qa-custom.on{display:flex}
  .qa-custom input{width:72px;height:44px;border-radius:12px;border:1px solid #DADBDF;text-align:center;font:inherit;font-size:16px}
  .qa-preview{margin-top:14px;font-size:13px;color:#6E6F73}
  .qa-preview b{color:#1B1C1F}
  .qa-foot{flex:none;display:flex;gap:8px;padding:12px 20px calc(20px + env(safe-area-inset-bottom));border-top:1px solid #F2F3F7}
  .qa-foot button{height:52px;border-radius:16px;font-size:16px;font-weight:700}
  .qa-foot .done{flex:none;width:96px;background:#F7F8FB;border:1px solid #E9EAEF}
  .qa-foot .more{flex:1;background:#4154FF;color:#fff}
  .qa-foot .more:disabled{background:#DADBDF}
  `;
  const DURS=[30,60,90,120];
  let lastDur=60;

  /**
   * QuickAdd.open({ host, days:[{label}], day, getList(day)→items, onAdd(day,item), onDone(addedCount), title })
   */
  function open(opt){
    const host=opt.host;
    if(!document.getElementById('qa-style')){ const st=document.createElement('style'); st.id='qa-style'; st.textContent=CSS; document.head.appendChild(st); }
    let dim=host.querySelector('.qa-dim'), el=host.querySelector('.qa');
    if(!el){
      dim=document.createElement('div'); dim.className='qa-dim';
      el=document.createElement('div'); el.className='qa'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','일정 추가');
      host.appendChild(dim); host.appendChild(el);
    }
    const st={ day:opt.day||0, dur:lastDur, custom:false, manualStart:null, added:[] };

    function nextStart(){
      const list=opt.getList(st.day).filter(it=>it.status!=='skipped');
      return list.length ? Math.max(...list.map(end)) : null;
    }
    function render(){
      const ns=nextStart(), first=ns===null;
      const startVal = st.manualStart ?? (first ? 9*60 : ns);
      const dayItems=opt.getList(st.day);
      el.innerHTML=`
        <div class="qa-head">
          <div class="qa-grab"></div>
          <div class="qa-title"><h2>${opt.title||'일정 추가'}</h2><button class="qa-x" data-qa="close" aria-label="닫기"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
          <div class="qa-days">${opt.days.map((d,i)=>`<button class="${i===st.day?'on':''}" data-qa-day="${i}">${d.label}</button>`).join('')}</div>
        </div>
        <div class="qa-body">
          <ul class="qa-added">${dayItems.slice(-3).map(it=>`<li class="${st.added.includes(it)?'':'prev'}"><b>${fmt(it.start)}–${fmt(end(it))}</b><span>${it.place}</span></li>`).join('') || ''}</ul>
          <label class="qa-lbl" for="qaPlace">장소 / 할 일</label>
          <div class="qa-field"><input id="qaPlace" placeholder="예: 도톤보리 저녁, 이동, 호텔에서 쉬기" maxlength="30" autocomplete="off"></div>
          <span class="qa-lbl">시작 시간 <small>${first?'이날 첫 일정이에요':'앞 일정이 끝나는 시간이에요'}</small></span>
          <div class="qa-time" id="qaTime">${
            (first || st.manualStart!==null)
              ? `<input type="time" id="qaStart" value="${fmt(startVal)}" step="300" aria-label="시작 시간">${!first?'<button class="chg" data-qa="auto">자동으로</button>':''}`
              : `<div class="auto">${fmt(startVal)} <small>자동</small></div><button class="chg" data-qa="manual">바꾸기</button>`
          }</div>
          <span class="qa-lbl">소요 시간</span>
          <div class="qa-chips">${DURS.map(d=>`<button class="${!st.custom&&st.dur===d?'on':''}" data-qa-dur="${d}">${durLabel(d)}</button>`).join('')}<button class="${st.custom?'on':''}" data-qa-dur="custom">직접 입력</button></div>
          <div class="qa-custom ${st.custom?'on':''}"><input id="qaH" type="number" min="0" max="23" value="${Math.floor(st.dur/60)}" aria-label="시간"> 시간 <input id="qaM" type="number" min="0" max="55" step="5" value="${st.dur%60}" aria-label="분"> 분</div>
          <label class="qa-lbl" for="qaMemo">메모 <small>선택</small></label>
          <div class="qa-field"><input id="qaMemo" placeholder="예: 예약번호, 입구 위치" maxlength="40" autocomplete="off"></div>
          <p class="qa-preview" id="qaPrev"></p>
        </div>
        <div class="qa-foot"><button class="done" data-qa="done">완료</button><button class="more" data-qa="add" disabled>추가하고 계속</button></div>`;
      const place=el.querySelector('#qaPlace');
      const upd=()=>{
        el.querySelector('[data-qa="add"]').disabled=!place.value.trim();
        const s=curStart(); el.querySelector('#qaPrev').innerHTML = place.value.trim()? `<b>${fmt(s)} – ${fmt(s+st.dur)}</b> · ${place.value.trim()}` : '';
      };
      place.addEventListener('input',upd);
      place.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); add(); } });
      const ts=el.querySelector('#qaStart'); if(ts) ts.addEventListener('input',()=>{ st.manualStart=parse(ts.value); upd(); });
      const h=el.querySelector('#qaH'), m=el.querySelector('#qaM');
      [h,m].forEach(x=>x&&x.addEventListener('input',()=>{ st.dur=Math.max(5,(+h.value||0)*60+(+m.value||0)); lastDur=st.dur; upd(); }));
      setTimeout(()=>place.focus({preventScroll:true}),120);
      upd();
    }
    function curStart(){ const ns=nextStart(); return st.manualStart ?? (ns===null?9*60:ns); }
    function add(){
      const place=el.querySelector('#qaPlace'); const v=place.value.trim(); if(!v) return;
      const ns=nextStart();
      const item={ id:'q'+Date.now()+Math.random().toString(16).slice(2,6), place:v, start:curStart(), dur:st.dur,
        // 그날 첫 일정을 기본값 그대로 두면 따라가기, 시작 시간을 직접 바꾸면 고정
        fixed: st.manualStart!==null && !(ns===null && st.manualStart===9*60),
        memo:el.querySelector('#qaMemo').value.trim(), nw:true, status:'todo' };
      opt.onAdd(st.day,item); st.added.push(item); st.manualStart=null;
      render();
    }
    function close(done){
      el.classList.remove('on'); dim.classList.remove('on');
      host.scrollTop=0;
      if(done) opt.onDone && opt.onDone(st.added.length, st.day);
      else opt.onCancel && opt.onCancel(st.added.length);
    }
    el.onclick=e=>{
      const a=e.target.closest('[data-qa]'); const d=e.target.closest('[data-qa-day]'); const du=e.target.closest('[data-qa-dur]');
      if(d){ st.day=+d.dataset.qaDay; st.manualStart=null; render(); return; }
      if(du){ if(du.dataset.qaDur==='custom'){ st.custom=true; } else { st.custom=false; st.dur=+du.dataset.qaDur; lastDur=st.dur; } const keep=el.querySelector('#qaPlace').value, memo=el.querySelector('#qaMemo').value; render(); el.querySelector('#qaPlace').value=keep; el.querySelector('#qaMemo').value=memo; el.querySelector('#qaPlace').dispatchEvent(new Event('input')); return; }
      if(!a) return;
      const k=a.dataset.qa;
      if(k==='close') close(st.added.length>0);
      if(k==='done'){ if(el.querySelector('#qaPlace').value.trim()) add(); close(true); }
      if(k==='add') add();
      if(k==='manual'){ st.manualStart=curStart(); const keep=el.querySelector('#qaPlace').value; render(); el.querySelector('#qaPlace').value=keep; }
      if(k==='auto'){ st.manualStart=null; const keep=el.querySelector('#qaPlace').value; render(); el.querySelector('#qaPlace').value=keep; el.querySelector('#qaPlace').dispatchEvent(new Event('input')); }
    };
    dim.onclick=()=>close(st.added.length>0);
    st.dur=lastDur;
    render();
    requestAnimationFrame(()=>{ dim.classList.add('on'); el.classList.add('on'); });
  }

  window.Schedule={ fmt, parse, end, durLabel, cascade, markOverlaps, anchorOf };
  window.QuickAdd={ open, get lastDur(){return lastDur;} };
})();
