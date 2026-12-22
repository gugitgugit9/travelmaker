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
  const timed=it=>it.status!=='skipped' && it.start!=null;
  function cascade(list, anchor){
    const live=list.filter(timed);
    live.forEach((it,i)=>{
      if(it.fixed) return;
      if(i===0){ if(anchor!=null) it.start=anchor; return; }
      it.start=end(live[i-1]);
    });
    markOverlaps(list);
    return list;
  }
  function markOverlaps(list){
    const live=list.filter(timed);
    list.forEach(it=>it.overlap=false);
    for(let i=1;i<live.length;i++){
      if(live[i].start<end(live[i-1])){ live[i].overlap=true; live[i-1].overlap=true; }
    }
  }
  /** 첫 일정의 원래 시작 시간 (순서를 바꿔도 하루의 시작점은 유지) */
  const anchorOf=list=>{ const live=list.filter(timed); return live.length?Math.min(...live.map(it=>it.start)):9*60; };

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
  .qa-added li{cursor:pointer;min-height:44px}
  .qa-added li i{font-style:normal;color:#B6B7BB;font-size:18px}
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
      const list=opt.getList(st.day).filter(timed);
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
          <ul class="qa-added">${dayItems.slice(-3).map(it=>`<li class="${st.added.includes(it)?'':'prev'}" data-qa-item="${it.id}" role="button" tabindex="0"><b>${it.start==null?'시간 미정':fmt(it.start)+'–'+fmt(end(it))}</b><span>${it.place}</span><i aria-hidden="true">›</i></li>`).join('') || ''}</ul>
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
      const li=e.target.closest('[data-qa-item]');
      if(li && opt.onItemTap){ const it=opt.getList(st.day).find(x=>x.id===li.dataset.qaItem); if(it) opt.onItemTap(st.day,it); return; }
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
    qaRefresh=()=>{ if(!el.classList.contains('on')) return; const pl=el.querySelector('#qaPlace').value, me=el.querySelector('#qaMemo').value; render(); el.querySelector('#qaPlace').value=pl; el.querySelector('#qaMemo').value=me; el.querySelector('#qaPlace').dispatchEvent(new Event('input')); };
    requestAnimationFrame(()=>{ dim.classList.add('on'); el.classList.add('on'); });
  }
  let qaRefresh=null;


  /* ---------- 일정 상세 시트 (플로우 2-2-1) ----------
   * ItemSheet.open({ host, days:[{label}], day, item, getList(d)→배열(그대로 고침), mode:'edit'|'view',
   *                  onChange(), extra:{label, sub, onTap}(선택 · 예: 예약 보기) })
   * - 시트 안 변경은 [저장]으로 한꺼번에 반영. 삭제만 바로 + 되돌리기
   */
  const LINK_MAX=5;
  function linkSource(url){
    let h=''; try{ h=new URL(url).hostname.replace(/^www\./,''); }catch(e){ return null; }
    const u=url.toLowerCase();
    if(h.includes('blog.naver.com')||h.includes('m.blog.naver.com')) return {name:'네이버 블로그',ic:'N',c:'#03C75A'};
    if(h.includes('map.naver.com')||h==='naver.me') return {name:'네이버 지도',ic:'N',c:'#03C75A'};
    if(h.includes('tistory.com')) return {name:'티스토리',ic:'T',c:'#EB531F'};
    if(h.includes('instagram.com')) return {name:'인스타그램',ic:'IG',c:'#C13584'};
    if(h.includes('youtube.com')||h==='youtu.be') return {name:'유튜브',ic:'▶',c:'#E5000F'};
    if((h.includes('google.')&&u.includes('/maps'))||h==='maps.app.goo.gl'||h==='goo.gl') return {name:'구글 지도',ic:'G',c:'#4285F4'};
    if(h.includes('map.kakao.com')||h==='kko.to') return {name:'카카오맵',ic:'K',c:'#FAB005'};
    return {name:'웹사이트',ic:'🔗',c:'#6E6F73',host:h};
  }
  const shortUrl=url=>{ try{ const x=new URL(url); return (x.hostname.replace(/^www\./,'')+x.pathname).replace(/\/$/,'').slice(0,32)+((x.hostname+x.pathname).length>32?'…':''); }catch(e){ return url; } };
  const ISCSS=`
  .is-dim{position:absolute;inset:0;background:rgba(0,0,0,.5);z-index:80;opacity:0;pointer-events:none;transition:opacity .2s}
  .is-dim.on{opacity:1;pointer-events:auto}
  .is{position:absolute;left:0;right:0;bottom:0;z-index:81;background:#fff;border-radius:28px 28px 0 0;max-height:94%;display:flex;flex-direction:column;
      transform:translateY(100%);visibility:hidden;transition:transform .28s cubic-bezier(.33,1,.68,1),visibility .28s}
  .is.on{transform:none;visibility:visible}
  .is-head{flex:none;padding:8px 20px 4px;display:flex;align-items:flex-start;gap:8px}
  .is-grab{position:absolute;left:50%;top:8px;transform:translateX(-50%);width:40px;height:4px;border-radius:9999px;background:#DADBDF}
  .is-place{flex:1;min-width:0;margin-top:14px;font:inherit;font-size:22px;font-weight:700;line-height:30px;border:0;border-bottom:2px solid transparent;outline:0;padding:2px 0;color:#1B1C1F;background:none}
  .is-place:focus{border-bottom-color:#4154FF}
  .is-place-ro{flex:1;margin-top:14px;font-size:22px;font-weight:700;line-height:30px}
  .is-x{width:44px;height:44px;margin-top:8px;margin-right:-10px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#6E6F73;flex:none}
  .is-body{flex:1;overflow-y:auto;padding:4px 20px 12px;scrollbar-width:none}
  .is-body::-webkit-scrollbar{display:none}
  .is-sub{font-size:14px;font-weight:600;color:#6E6F73;margin-bottom:4px}
  .is-lbl{display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:700;margin:16px 0 8px;color:#1B1C1F}
  .is-lbl small{font-weight:500;color:#6E6F73}
  .is-chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -20px;padding:0 20px}
  .is-chips::-webkit-scrollbar{display:none}
  .is-chips button{flex:none;min-height:40px;padding:0 12px;border-radius:9999px;background:#F7F8FB;font-size:13px;font-weight:600;color:#6E6F73;border:1px solid transparent}
  .is-chips button.on{background:#1B1C1F;color:#fff}
  .is-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:52px}
  .is-row .k{font-size:15px;font-weight:600}
  .is-row .k small{display:block;font-size:12px;font-weight:400;color:#6E6F73;line-height:17px;margin-top:2px}
  .is-tg{width:52px;height:32px;border-radius:9999px;background:#DADBDF;position:relative;flex:none;transition:background .2s}
  .is-tg::after{content:"";position:absolute;left:3px;top:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2);transition:transform .2s cubic-bezier(.33,1,.68,1)}
  .is-tg.on{background:#4154FF}.is-tg.on::after{transform:translateX(20px)}
  .is-tgh{min-width:52px;min-height:44px;display:flex;align-items:center;justify-content:flex-end}
  .is-time{display:flex;gap:8px;align-items:center}
  .is-time input[type=time]{height:44px;border-radius:12px;border:1px solid #DADBDF;padding:0 10px;font:inherit;font-size:16px;font-weight:700}
  .is-step{display:flex;align-items:center;gap:6px}
  .is-step button{width:44px;height:44px;border-radius:12px;border:1px solid #DADBDF;font-weight:700;font-size:14px;background:#fff}
  .is-step span{min-width:76px;text-align:center;font-weight:700}
  .is-durchips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
  .is-durchips button{min-height:40px;padding:0 12px;border-radius:9999px;border:1px solid #DADBDF;background:#fff;font-size:13px;font-weight:600;color:#6E6F73}
  .is-durchips button.on{background:#1B1C1F;border-color:#1B1C1F;color:#fff}
  .is-notime{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:12px;background:#F7F8FB;font-size:14px;color:#6E6F73}
  .is-notime button{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid #DADBDF;background:#fff;font-weight:700;color:#4154FF}
  .is-links{list-style:none;display:flex;flex-direction:column;gap:8px}
  .is-link{display:flex;align-items:center;gap:10px;border:1px solid #E9EAEF;border-radius:14px;padding:8px 4px 8px 10px}
  .is-src{width:32px;height:32px;border-radius:10px;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none}
  .is-link .tx{flex:1;min-width:0}
  .is-link .tx small{display:block;font-size:11px;font-weight:700;color:#6E6F73}
  .is-link input{width:100%;border:0;outline:0;font:inherit;font-size:14px;font-weight:600;padding:2px 0;background:none;color:#1B1C1F;border-bottom:1px dashed transparent}
  .is-link input:focus{border-bottom-color:#B2BAFF}
  .is-link input::placeholder{color:#B6B7BB;font-weight:500}
  .is-link .u{display:block;font-size:11px;color:#8B8D92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .is-link .ttl-ro{font-size:14px;font-weight:600}
  .is-link a,.is-link .lx{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#6E6F73;flex:none;text-decoration:none}
  .is-link a{color:#4154FF}
  .is-addlink{display:flex;gap:8px;margin-top:8px}
  .is-addlink input{flex:1;min-width:0;height:44px;border-radius:12px;border:1px dashed #B2BAFF;padding:0 12px;font:inherit;font-size:14px;outline:0}
  .is-addlink input:focus{border-style:solid;border-color:#4154FF}
  .is-addlink button{flex:none;height:44px;padding:0 14px;border-radius:12px;background:#1B1C1F;color:#fff;font-weight:700;font-size:14px}
  .is-addlink button:disabled{background:#DADBDF}
  .is-hint{font-size:12px;color:#6E6F73;margin-top:6px}
  .is-err{font-size:12px;color:#E5000F;margin-top:6px;font-weight:600}
  .is-memo{width:100%;min-height:72px;border-radius:12px;border:1px solid #DADBDF;padding:10px 12px;font:inherit;font-size:14px;line-height:20px;resize:none;outline:0}
  .is-memo:focus{border:2px solid #4154FF;padding:9px 11px}
  .is-memo-ro{font-size:14px;line-height:21px;color:#1B1C1F;white-space:pre-line}
  .is-extra{width:100%;min-height:52px;margin-top:4px;display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:14px;background:#F5F6FF;color:#1B1C1F;text-align:left;font-size:14px;font-weight:700}
  .is-extra small{display:block;font-size:12px;font-weight:500;color:#6E6F73;margin-top:2px}
  .is-extra span{flex:1}
  .is-extra i{font-style:normal;color:#4154FF;font-size:18px}
  .is-order{display:flex;gap:6px}
  .is-order button{min-height:44px;padding:0 12px;border-radius:12px;border:1px solid #DADBDF;background:#fff;font-size:14px;font-weight:600}
  .is-order button:disabled{color:#B6B7BB}
  .is-del{margin-top:12px;min-height:44px;font-size:14px;font-weight:600;color:#6E6F73;text-decoration:underline;text-underline-offset:3px}
  .is-foot{flex:none;padding:10px 20px calc(20px + env(safe-area-inset-bottom));border-top:1px solid #F2F3F7}
  .is-prev{font-size:13px;line-height:19px;color:#4154FF;font-weight:600;margin-bottom:8px;min-height:0}
  .is-prev .ov{color:#E5000F}
  .is-save{width:100%;height:52px;border-radius:16px;background:#4154FF;color:#fff;font-size:16px;font-weight:700}
  .is-save:disabled{background:#DADBDF}
  .is-dlg{position:absolute;inset:0;z-index:90;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;padding:24px}
  .is-dlg div{background:#fff;border-radius:20px;padding:22px 20px 16px;width:100%;max-width:300px}
  .is-dlg b{display:block;font-size:17px}
  .is-dlg p{font-size:14px;color:#6E6F73;margin-top:6px;line-height:20px}
  .is-dlg span{display:flex;gap:8px;margin-top:16px}
  .is-dlg button{flex:1;height:48px;border-radius:14px;font-weight:700;font-size:15px}
  .is-dlg .k{background:#F7F8FB;border:1px solid #E9EAEF}
  .is-dlg .d{background:#1B1C1F;color:#fff}
  .is-snack{position:absolute;left:12px;right:12px;bottom:96px;z-index:95;background:#1B1C1F;color:#fff;border-radius:16px;padding:6px 6px 6px 16px;display:flex;align-items:center;gap:8px;font-size:14px;line-height:20px;
     transform:translateY(16px);opacity:0;pointer-events:none;transition:transform .25s cubic-bezier(.33,1,.68,1),opacity .2s}
  .is-snack.on{transform:none;opacity:1;pointer-events:auto}
  .is-snack span{flex:1;padding:8px 0;white-space:pre-line}
  .is-snack button{min-height:44px;padding:0 12px;font-weight:700;color:#B2BAFF}
  `;
  const clone=o=>JSON.parse(JSON.stringify(o));
  const esc=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const X='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  function snack(host,msg,undo){
    if(!document.getElementById('is-style')){ const st=document.createElement('style'); st.id='is-style'; st.textContent=ISCSS; document.head.appendChild(st); }   // 시트를 열기 전에 불러도 모양이 잡히게
    let sn=host.querySelector('.is-snack');
    if(!sn){ sn=document.createElement('div'); sn.className='is-snack'; sn.setAttribute('role','status'); host.appendChild(sn); }
    sn.innerHTML=`<span>${msg}</span>${undo?'<button type="button">되돌리기</button>':''}`;
    if(undo) sn.querySelector('button').onclick=()=>{ undo(); sn.classList.remove('on'); };
    sn.classList.add('on'); clearTimeout(sn._t); sn._t=setTimeout(()=>sn.classList.remove('on'),5000);
  }

  function openItem(opt){
    const host=opt.host, mode=opt.mode||'edit';
    if(!document.getElementById('is-style')){ const st=document.createElement('style'); st.id='is-style'; st.textContent=ISCSS; document.head.appendChild(st); }
    let dim=host.querySelector('.is-dim'), el=host.querySelector('.is');
    if(!el){ dim=document.createElement('div'); dim.className='is-dim'; el=document.createElement('div'); el.className='is'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','일정 상세'); host.appendChild(dim); host.appendChild(el); }
    const old=host.querySelector('.is-snack'); if(old) old.classList.remove('on');
    const src=opt.item, srcDay=opt.day;
    const srcList=()=>opt.getList(srcDay);
    const d={ place:src.place, day:srcDay, fixed:!!src.fixed, start:src.start, dur:src.dur||60, memo:src.memo||'', links:clone(src.links||[]),
              idx:srcList().indexOf(src) };
    const orig=JSON.stringify(d);
    const dirty=()=>JSON.stringify(d)!==orig;
    let err='';

    // 저장했을 때의 결과를 복사본으로 미리 계산
    function simulate(){
      const lists={}; const days=[...new Set([srcDay,d.day])];
      days.forEach(k=>lists[k]=clone(opt.getList(k)));
      const anchors={}; days.forEach(k=>anchors[k]=anchorOf(opt.getList(k)));
      const from=lists[srcDay]; const i=from.findIndex(x=>x.id===src.id); const me=from.splice(i,1)[0];
      Object.assign(me,{place:d.place,fixed:d.fixed,start:d.start,dur:d.dur,memo:d.memo,links:d.links});
      if(d.day!==srcDay){
        const to=lists[d.day]; const timedTo=to.filter(timed);
        if(!me.fixed && me.start!=null) me.start = timedTo.length? Math.max(...timedTo.map(end)) : (me.start);
        to.push(me);
        if(me.fixed && me.start!=null) to.sort((a,b)=>(a.start??1e9)-(b.start??1e9));
      } else from.splice(Math.max(0,Math.min(d.idx,from.length)),0,me);
      days.forEach(k=>cascade(lists[k], anchors[k]));
      return {lists,me};
    }
    function preview(){
      if(mode!=='edit'||!dirty()) return '';
      const {lists,me}=simulate(); const before={}; opt.getList(srcDay).concat(d.day!==srcDay?opt.getList(d.day):[]).forEach(x=>before[x.id]=x.start);
      const moved=Object.values(lists).flat().filter(x=>x.id!==src.id && before[x.id]!==undefined && before[x.id]!==x.start).length;
      const parts=[];
      if(d.day!==srcDay) parts.push(`${opt.days[d.day].label} 맨 끝으로 옮겨요${me.start!=null?` (${fmt(me.start)})`:''}`);
      if(moved) parts.push(`뒤 일정 ${moved}개 시간이 바뀌어요`);
      const ov=lists[d.day].some(x=>x.overlap);
      return parts.length||ov ? `저장하면 ${parts.join(' · ')||'이렇게 바뀌어요'}${ov?' · <span class="ov">📌 일정과 시간 겹침</span>':''}` : '';
    }
    function render(){
      const ro=mode==='view';
      const timeBlock = ro ? '' : `
        <div class="is-lbl">일차</div>
        <div class="is-chips">${opt.days.map((x,i)=>`<button type="button" class="${i===d.day?'on':''}" data-is-day="${i}">${esc(x.label)}</button>`).join('')}</div>
        <div class="is-row" style="margin-top:8px"><span class="k">📌 시간 고정<small>켜면 앞 일정이 바뀌어도 이 시간을 지켜요</small></span>
          <button type="button" class="is-tgh" data-is="pin" role="switch" aria-checked="${d.fixed}" aria-label="시간 고정"><span class="is-tg ${d.fixed?'on':''}"></span></button></div>
        <div class="is-lbl">시간${d.start!=null?` · ${fmt(d.start)} – ${fmt(d.start+d.dur)}`:''} <small>시작을 직접 바꾸면 📌가 켜져요</small></div>
        ${d.start==null
          ? `<div class="is-notime">시간 미정이에요<button type="button" data-is="settime">시간 정하기</button></div>`
          : `<div class="is-row" style="min-height:44px"><div class="is-time"><input type="time" id="isStart" value="${fmt(d.start)}" step="300" aria-label="시작 시간"></div>
               <div class="is-step"><button type="button" data-is-dd="-30" aria-label="30분 줄이기">−30</button><span>${durLabel(d.dur)}</span><button type="button" data-is-dd="30" aria-label="30분 늘리기">+30</button></div></div>
             <div class="is-durchips">${[30,60,90,120].map(m=>`<button type="button" class="${d.dur===m?'on':''}" data-is-dur="${m}">${durLabel(m)}</button>`).join('')}</div>`}`;
      const links=d.links.map((l,i)=>{ const s=linkSource(l.url)||{name:'링크',ic:'🔗',c:'#6E6F73'}; return `<li class="is-link">
          <span class="is-src" style="background:${s.c}" aria-hidden="true">${s.ic}</span>
          <span class="tx"><small>${esc(s.name)}${s.host?` · ${esc(s.host)}`:''}</small>
            ${ro ? `<span class="ttl-ro">${esc(l.title||shortUrl(l.url))}</span>`
                 : `<input value="${esc(l.title)}" placeholder="제목 (자동으로 불러올 예정)" data-is-ltitle="${i}" aria-label="링크 제목" maxlength="40">`}
            <span class="u">${esc(shortUrl(l.url))}</span></span>
          <a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(s.name)} 열기"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></a>
          ${ro?'':`<button type="button" class="lx" data-is-ldel="${i}" aria-label="링크 삭제">${X.replace(/22/g,'18')}</button>`}</li>`; }).join('');
      const list=srcList();
      el.innerHTML=`<div class="is-grab"></div>
        <div class="is-head">${ro?`<div class="is-place-ro">${esc(d.place)}</div>`:`<input class="is-place" id="isPlace" value="${esc(d.place)}" aria-label="장소 / 할 일" maxlength="30">`}
          <button type="button" class="is-x" data-is="close" aria-label="닫기">${X}</button></div>
        <div class="is-body">
          ${ro&&d.start!=null?`<p class="is-sub">${d.fixed?'📌 ':''}${fmt(d.start)} – ${fmt(d.start+d.dur)}</p>`:''}
          ${opt.extra?`<button type="button" class="is-extra" data-is="extra"><span>${esc(opt.extra.label)}${opt.extra.sub?`<small>${esc(opt.extra.sub)}</small>`:''}</span><i>›</i></button>`:''}
          ${timeBlock}
          <div class="is-lbl">링크 <small>${d.links.length}/${LINK_MAX}</small></div>
          ${d.links.length?`<ul class="is-links">${links}</ul>`:(ro?'<p class="is-hint">링크가 없어요</p>':'')}
          ${!ro&&d.links.length<LINK_MAX?`<div class="is-addlink"><input id="isLink" type="url" inputmode="url" placeholder="블로그 · 인스타 · 지도 링크 붙여넣기" aria-label="링크 붙여넣기"><button type="button" data-is="addlink" disabled>추가</button></div>
            ${err?`<p class="is-err">${err}</p>`:'<p class="is-hint">누르면 그 앱이나 브라우저로 열려요</p>'}`:''}
          <div class="is-lbl">메모</div>
          ${ro?`<p class="is-memo-ro">${esc(d.memo)||'<span style="color:#B6B7BB">메모가 없어요</span>'}</p>`:`<textarea class="is-memo" id="isMemo" placeholder="예약번호, 입구 위치, 주문할 메뉴" maxlength="200">${esc(d.memo)}</textarea>`}
          ${mode==='edit'?`<div class="is-row"><span class="k">순서</span><span class="is-order"><button type="button" data-is-mv="-1" ${d.day!==srcDay||d.idx<=0?'disabled':''}>↑ 위로</button><button type="button" data-is-mv="1" ${d.day!==srcDay||d.idx>=list.length-1?'disabled':''}>↓ 아래로</button></span></div>
            <button type="button" class="is-del" data-is="del">이 일정 삭제</button>`:''}
        </div>
        ${mode==='view'?'':`<div class="is-foot"><p class="is-prev" id="isPrev">${preview()}</p><button type="button" class="is-save" data-is="save" ${dirty()&&d.place.trim()?'':'disabled'}>저장</button></div>`}`;
      bind();
    }
    function soft(){ const p=el.querySelector('#isPrev'); if(p) p.innerHTML=preview(); const sv=el.querySelector('[data-is="save"]'); if(sv) sv.disabled=!(dirty()&&d.place.trim()); }
    function bind(){
      const pl=el.querySelector('#isPlace'); if(pl) pl.oninput=()=>{ d.place=pl.value; soft(); };
      const me=el.querySelector('#isMemo'); if(me) me.oninput=()=>{ d.memo=me.value; soft(); };
      const ts=el.querySelector('#isStart'); if(ts) ts.onchange=()=>{ if(!ts.value) return; d.start=parse(ts.value); d.fixed=true; render(); };
      el.querySelectorAll('[data-is-ltitle]').forEach(inp=>inp.oninput=()=>{ d.links[+inp.dataset.isLtitle].title=inp.value; soft(); });
      const li=el.querySelector('#isLink');
      if(li){ const btn=el.querySelector('[data-is="addlink"]');
        li.oninput=()=>{ btn.disabled=!li.value.trim(); };
        li.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); addLink(li.value); } };
        li.onpaste=()=>setTimeout(()=>addLink(li.value),0); }
    }
    function addLink(v){
      v=(v||'').trim(); if(!v) return;
      if(!/^https?:\/\//i.test(v)) v='https://'+v;
      if(!linkSource(v)){ err='링크 주소가 맞는지 확인해 주세요'; render(); return; }
      if(d.links.length>=LINK_MAX){ err=`링크는 ${LINK_MAX}개까지 넣을 수 있어요`; render(); return; }
      err=''; d.links.push({url:v,title:''}); render();
      const ins=el.querySelectorAll('[data-is-ltitle]'); if(ins.length) ins[ins.length-1].focus({preventScroll:true});
    }
    function commit(){
      const {lists}=simulate();
      Object.entries(lists).forEach(([k,arr])=>{
        const real=opt.getList(+k); const byId=Object.fromEntries(real.map(x=>[x.id,x]));
        const next=arr.map(x=>{ const r=byId[x.id]||src; Object.assign(r,x); return r; });
        real.splice(0,real.length,...next);
      });
    }
    function close(force){
      if(!force && mode!=='view' && dirty()){
        const dlg=document.createElement('div'); dlg.className='is-dlg'; dlg.setAttribute('role','alertdialog');
        dlg.innerHTML='<div><b>고친 내용을 버릴까요?</b><p>저장하지 않은 내용은 사라져요.</p><span><button type="button" class="k">계속 고치기</button><button type="button" class="d">버리기</button></span></div>';
        host.appendChild(dlg);
        dlg.querySelector('.k').onclick=()=>dlg.remove();
        dlg.querySelector('.d').onclick=()=>{ dlg.remove(); close(true); };
        return;
      }
      el.classList.remove('on'); dim.classList.remove('on'); host.scrollTop=0;
    }
    el.onclick=e=>{
      const t=e.target;
      const dy=t.closest('[data-is-day]'); if(dy){ d.day=+dy.dataset.isDay; render(); return; }
      const du=t.closest('[data-is-dur]'); if(du){ d.dur=+du.dataset.isDur; render(); return; }
      const dd=t.closest('[data-is-dd]'); if(dd){ d.dur=Math.max(15,d.dur+ +dd.dataset.isDd); render(); return; }
      const mv=t.closest('[data-is-mv]'); if(mv){ d.idx=Math.max(0,Math.min(srcList().length-1,d.idx+ +mv.dataset.isMv)); render(); return; }
      const ld=t.closest('[data-is-ldel]'); if(ld){ d.links.splice(+ld.dataset.isLdel,1); err=''; render(); return; }
      const a=t.closest('[data-is]'); if(!a) return;
      const k=a.dataset.is;
      if(k==='close') close(false);
      if(k==='extra'){ close(false); if(!el.classList.contains('on')) opt.extra.onTap(); return; }
      if(k==='pin'){ d.fixed=!d.fixed; render(); }
      if(k==='settime'){ const live=opt.getList(d.day).filter(timed); d.start= live.length?Math.max(...live.map(end)):9*60; render(); }
      if(k==='addlink') addLink(el.querySelector('#isLink').value);
      if(k==='save'){ if(!d.place.trim()) return; commit(); close(true); opt.onChange&&opt.onChange({type:'save',day:d.day}); snack(host,'저장했어요'); }
      if(k==='del'){
        const real=srcList(); const before=real.slice(); const snap=clone(real); const anchor=anchorOf(real);
        real.splice(real.indexOf(src),1); cascade(real,anchor);
        close(true); opt.onChange&&opt.onChange({type:'delete',day:srcDay});
        const booking=src.from==='booking'||(src.tags||[]).some(x=>x==='항공'||x==='숙소');
        snack(host,'삭제했어요'+(booking?'\n항공·숙소 탭 정보는 그대로 남아요':''),()=>{
          before.forEach((x,i)=>Object.assign(x,snap[i])); real.splice(0,real.length,...before);
          opt.onChange&&opt.onChange({type:'undo',day:srcDay});
        });
      }
    };
    dim.onclick=()=>close(false);
    render();
    requestAnimationFrame(()=>{ dim.classList.add('on'); el.classList.add('on'); });
  }

  window.Schedule={ fmt, parse, end, durLabel, cascade, markOverlaps, anchorOf, linkSource };
  window.QuickAdd={ open, refresh(){ qaRefresh&&qaRefresh(); }, get lastDur(){return lastDur;} };
  window.ItemSheet={ open:openItem, snack };
})();
