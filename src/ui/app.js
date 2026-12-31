'use strict';

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const send = (action, id='', rule=null) => chrome.webview.postMessage({action,id,rule});
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const path = {
  fans:'M4 18a10 10 0 1 1 16 0M7 20h10M12 12l5-5M10 13a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  case:'M5 3h14v18H5ZM8 6h5m3 0h.1M9 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  board:'M3 3h18v18H3ZM7 7h6v6H7Zm10 0v5M7 17h10m-7-4v4',
  modes:'M13.6 2 4 13h7l-.7 9L20 10h-7.1L13.6 2Z',
  leaf:'M4 17C0 4 13 8 21 3c0 11-4 18-14 15M3 21l12-11',
  balance:'M3 12h18M5 7h14M7 17h10',
  dial:'M3.5 18a10 10 0 1 1 17 0ZM12 14l5-6M5 12h1m12 0h1M8 7l.5 1M12 6v1',
  check:'m5 12 4 4L19 6',
  timer:'M12 5a8 8 0 1 0 0 16 8 8 0 1 0 0-16M9 2h6m-3 0v3m5 2 2-2m-7 4v5l3 1',
  save:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-5-7 5ZM9 8h6m-3-3v6',
  layers:'M2 7l10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  bin:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  edit:'M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5',
  home:'M4 3h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1V4q0-1 1-1Zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1V4q0-1 1-1ZM4 14h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1v-5q0-1 1-1Zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1v-5q0-1 1-1Z',
  curve:'M3 3v16q0 2 2 2h16M6 16c12 0 3-11 15-11M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  sensors:'M2 12h5l3-8 4 16 3-8h5',
  settings:'M10 2h4l.7 2.6 2 .9 2.5-1.3 2 3.4-2 2 .2 2.4-.2 2.4 2 2-2 3.4-2.5-1.3-2 .9L14 22h-4l-.7-2.6-2-.9-2.5 1.3-2-3.4 2-2-.2-2.4.2-2.4-2-2 2-3.4 2.5 1.3 2-.9ZM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 1 0 0-7.2',
  cpu:'M7 5h10q2 0 2 2v10q0 2-2 2H7q-2 0-2-2V7q0-2 2-2ZM9 9h6v6H9ZM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  gpu:'M2 4v16M2 6h18q2 0 2 2v8H2m5 0v3h9v-3M9 8.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5M15 10h3m-3 3h3',
  moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  sun:'M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  refresh:'M21 5v6h-6M3 19v-6h6M4 8a9 9 0 0 1 16 1M20 16a9 9 0 0 1-16-1',
  right:'M9 5l7 7-7 7',close:'M5 5l14 14M5 19 19 5',min:'M4 12h16',max:'M4 4h16v16H4Z',
  sliders:'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M15 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4M9 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4M15 16a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  temp:'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0ZM12 9v9',
  info:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 11v6m0-10v.4',
  exit:'M10 3H5q-2 0-2 2v14q0 2 2 2h5m-1-9h12m-5-5 5 5-5 5',
};
function blades() {
  return Array.from({length:6},(_,i)=>`<path transform="rotate(${60*i})" d="M0-10C-24-12-22-33-12-36C2-40 10-33 6-26C2-19 2-17 5-9Z"/>`).join('')+'<circle r="7"/>';
}
function icon(k,n=20) {
  return k==='fan' ? `<svg width="${n}" height="${n}" viewBox="-43 -43 86 86" fill="currentColor">${blades()}</svg>` :
    `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path[k]}"/></svg>`;
}
function circle(k,label,act=k,n=19) {
  return `<button class="circle" title="${label}" aria-label="${label}" data-do="${act}">${icon(k,n)}</button>`;
}
const pages = {fans:'风扇总览',modes:'快捷模式',home:'仪表盘',curve:'风扇控制',sensors:'传感器',settings:'设置'};
const nav = k => `<button data-do="nav" data-id="${k}" title="${pages[k]}">${icon(k)}<span>${pages[k]}</span></button>`;
$('mark').innerHTML = icon('fan',30);
$('mainNav').innerHTML = ['fans','modes','home','curve','sensors'].map(nav).join('');
$('bottomNav').innerHTML = nav('settings');
$('window').innerHTML = circle('min','最小化','min',15)+circle('max','最大化 / 还原','max',14)+circle('close','关闭','close',15);

let state, sample, prefs, storeKey, page='fans', selected='', heroId='', draft, historySpan=60, sensorGroup='temp';
let samples=[], signature='', draftInitial='', confirmFn, toastTimer;
const systemTheme = matchMedia('(prefers-color-scheme:dark)');
const timeline = new Telemetry.Timeline();
let sensorSpan=60, gapsOnly=false;
const profiles = Modes.profiles;
const preset = Modes.points;
const defaultRule = () => ({mode:'curve',source:'max',percent:55,points:preset('均衡'),profile:'均衡',hysteresis:3});
const currentPort = () => sample.ports.find(p=>p.id===selected);
const running = () => state.active[selected];
const count = () => Object.keys(state.active).length;
const shortName = item => item.device.split(' · ')[0];
const label = item => esc(item.name);
const num = n => n == null ? '—' : Math.round(n).toLocaleString('en-US');
const pct = n => n == null ? '—' : Math.round(n)+'%';
function save() {
  if (!state.capture) localStorage.setItem(storeKey,JSON.stringify(prefs));
}
function loadDraft() {
  draft = structuredClone(running()?.rule || prefs.rules[selected] || defaultRule());
  draftInitial=JSON.stringify(draft);
}
function theme() {
  const dark = prefs.theme==='dark' || prefs.theme==='system' && systemTheme.matches;
  document.documentElement.classList.toggle('dark', dark);
  $('tools').innerHTML = circle('refresh','重新扫描硬件','scan')+circle(dark?'sun':'moon','切换主题','theme');
  send('theme',dark?'dark':'light');
}
systemTheme.addEventListener('change',()=>{if(prefs) theme()});
function toast(msg) {
  $('toast').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').textContent='',3500);
}
function confirmAction(title,text,fn,body='',button='确认') {
  if(document.querySelector('dialog').open)return;
  $('dialogTitle').textContent=title;
  $('dialogText').textContent=text;
  $('dialogBody').innerHTML=body;
  $('confirm').textContent=button;
  $('confirm').disabled=false;
  confirmFn=fn;
  document.querySelector('dialog').showModal();
}
function options(items,id) {
  return items.map(([key,text])=>`<option value="${esc(key)}" ${key===id?'selected':''}>${esc(text)}</option>`).join('');
}
function segments(action,entries,chosen) {
  return `<div class="segments">${entries.map(([k,v])=>`<button data-do="${action}" data-id="${k}" class="${k===chosen?'on':''}">${v}</button>`).join('')}</div>`;
}
function peak(s,g) {
  if(!s) return null;
  const list=s.temperatures.filter(t=>t.group===g && t.value>0);
  const preferred=list.filter(t=>g==='cpu'?/package|core max|tctl/i.test(t.name):/gpu core|gpu temperature/i.test(t.name));
  const values=(preferred.length?preferred:list).map(t=>t.value);
  return values.length?Math.max(...values):null;
}
function sensorPair(p) {
  const saved=prefs.pairs?.[p.id];
  if(typeof saved==='string') return {id:saved,via:'manual'};
  if(state.demo) return {id:'f'+p.id.slice(1),via:'demo'};
  return {id:Modes.tach(p,sample.ports,sample.fans),via:'auto'};
}
function paired(p) {
  const id=sensorPair(p).id;
  return sample.fans.find(f=>f.id===id);
}
function stateLabel(id) {
  const a=state.active[id];
  return !a ? '未接管' : a.hot ? '高温保护' : state.boostSeconds[id]!=null?'临时全速':
    a.rule.mode==='fixed' ? '固定 '+pct(a.output) : esc(a.rule.profile)+'曲线';
}
function rotor(rpm) {
  return `<div class="rotor"><svg viewBox="-80 -80 160 160">
    <defs><linearGradient id="fanpaint" x2=".35" y2="1"><stop stop-color="#66bcff"/><stop offset="1" stop-color="#2360ec"/></linearGradient></defs>
    <circle r="75" fill="var(--tint)" opacity=".38"/><circle r="70" fill="none" stroke="var(--blue)" opacity=".48" stroke-width="4" stroke-dasharray="1 5.109"/>
    <circle r="62" fill="var(--paper)" opacity=".80"/><circle r="58" stroke="var(--tint)" fill="none"/>
    </svg><svg viewBox="-80 -80 160 160" class="blades" style="--spin:${rpm?clamp(6800/rpm,2,16):9}s;animation-play-state:${rpm>0?'running':'paused'}">
    <g transform="scale(1.38)" fill="url(#fanpaint)">${blades()}</g>
    <circle r="3.5" fill="var(--paper)"/></svg></div>`;
}
function plot(values,w,h,min,max,color,key,span,fill=true) {
  const dx=w/(span-1);
  const pts=values.slice(-span).map((v,i,a)=>v==null?null:[w-dx*(a.length-i-1),h-clamp((v-min)/(max-min),0,1)*h]);
  let svg='',chunk=[];
  function draw() {
    if (!chunk.length) return;
    let d='M'+chunk[0].join(' ');
    for (let i=1;i<chunk.length;i++) {
      const [x,y]=chunk[i],prev=chunk[i-1];
      d+=` C${x-dx*.55} ${prev[1]} ${x-dx*.45} ${y} ${x} ${y}`;
    }
    const last=chunk.at(-1);
    if(fill) svg+=`<path d="${d} L${last[0]} ${h} L${chunk[0][0]} ${h}Z" fill="url(#${key})"/>`;
    svg+=`<path d="${d}" stroke="${color}" vector-effect="non-scaling-stroke" stroke-width="2.1" fill="none"/>`;
    if(chunk.length===1) svg+=`<circle cx="${last[0]-2}" cy="${last[1]}" r="2.8" fill="${color}"/>`;
    chunk=[];
  }
  for(const pt of pts) { if(pt) chunk.push(pt); else draw(); }
  draw();
  return `<defs><linearGradient id="${key}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity=".025"/></linearGradient></defs>`+svg;
}
function metric(group) {
  const v = peak(sample,group);
  const vals=samples.slice(-60).map(s=>peak(s,group)), good=vals.filter(x=>x!=null);
  const color=group==='cpu'?'var(--blue)':'var(--teal)';
  return `<div class="card metric" style="--plot:${color}"><div class="top">${icon(group,19)}${group.toUpperCase()} 温度</div>
    <div class="big">${num(v)}<small>°C</small></div>
    <p>${v==null?'暂无有效读数':'峰值 '+num(Math.max(...good))+' °C'}</p>
    <svg class="spark" viewBox="0 0 200 64" preserveAspectRatio="none">${plot(vals,200,64,Math.min(...good)-5,Math.max(...good)+3,color,group,60)}</svg></div>`;
}
function trend() {
  const cpu=samples.map(s=>peak(s,'cpu')),gpu=samples.map(s=>peak(s,'gpu'));
  const vals=[...cpu.slice(-historySpan),...gpu.slice(-historySpan)].filter(v=>v!=null);
  if(!vals.length) return '<div class="empty">等待温度读数</div>';
  const lo=Math.max(0,Math.floor((Math.min(...vals)-2)/5)*5), step=Math.max(5,Math.ceil((Math.max(...vals)+2-lo)/4));
  const grid=Array.from({length:5},(_,i)=>`<text x="-10" y="${i*44+4}" text-anchor="end">${lo+(4-i)*step}°</text><path d="M0 ${i*44}H352" stroke="var(--grid)" stroke-dasharray="4 4"/><text x="${88*i}" y="200" text-anchor="middle">${i===4?'现在':Math.round(historySpan*(1-i/4))+'s'}</text>`).join('');
  return `<svg viewBox="-35 -12 405 220" class="history" preserveAspectRatio="none">${grid}
    ${plot(cpu,352,176,lo,lo+step*4,'var(--blue)','cpuTrend',historySpan)}
    ${plot(gpu,352,176,lo,lo+step*4,'var(--teal)','gpuTrend',historySpan)}</svg>`;
}
function fanRow(p) {
  const rpm=paired(p)?.value;
  return `<button class="fanrow" data-do="port" data-id="${esc(p.id)}">
    <span class="tile">${icon(p.group==='gpu'?'gpu':'fan',22)}</span>
    <span class="spacer clip"><strong class="clip">${label(p)}</strong><small>${stateLabel(p.id)}</small></span>
    <span class="rate">${num(rpm)} <small>RPM</small></span>
    <span class="progress">${pct(p.value)}<div class="track"><div style="width:${clamp(p.value||0,0,100)}%"></div></div></span>
    ${icon('right',15)}</button>`;
}
const modes = [['auto','硬件自动'],['curve','温控曲线'],['fixed','固定转速']];
function home() {
  const f=sample.fans.find(f=>f.id===heroId) || sample.fans[0];
  const p=sample.ports.find(p=>paired(p)?.id===f?.id && f);
  const active=running();
  return `<div class="grid overview">
    <div class="card hero">
      ${rotor(f?.value)}
      <div class="top">${icon('fan',21)}${f?`<select aria-label="转速传感器" id="heroFan">${options(sample.fans.map(f=>[f.id,f.name]),f.id)}</select>`:'风扇转速'}</div>
      <div class="big">${num(f?.value)}<small>RPM</small></div>
      <div class="inline">${p?`<span class="chip blue">${stateLabel(p.id)}</span><span>占空比 ${pct(p.value)}</span>`:`<span class="clip">${f?esc(shortName(f)):'未检测到转速传感器'}</span>`}</div>
    </div>
    ${metric('cpu')}${metric('gpu')}
    </div>
    ${currentPort()?`<div class="card strategy">
      <h3>${icon('sliders',18)}调速模式</h3>
      <select aria-label="控制通道" id="quickPort" style="max-width:22%">${options(sample.ports.map(p=>[p.id,p.name]),selected)}</select>
      <div class="spacer"></div>${segments('quick',modes,active?.rule.mode || 'auto')}
      <button class="link" data-do="port" data-id="${esc(selected)}">调节 ${icon('right',15)}</button>
    </div>`:'<div class="banner">未发现控制通道。请检查硬件支持及管理员权限。</div>'}
    <div class="grid lower">
      <div class="card"><div class="row"><h2>风扇通道</h2><span class="chip">${sample.ports.length}</span><div class="spacer"></div>
        <button class="link" data-do="nav" data-id="sensors">全部传感器 ${icon('right',15)}</button></div>
        <div class="fanrows">${sample.ports.map(fanRow).join('') || '<div class="empty">没有可调节的风扇</div>'}</div>
      </div>
      <div class="card"><div class="row between"><h2>温度趋势</h2><select aria-label="时间范围" id="historySpan">${options([[60,'1 分钟'],[180,'3 分钟'],[300,'5 分钟']],historySpan)}</select></div>
        <div class="legend"><span><i style="background:var(--blue)"></i>CPU</span><span><i style="background:var(--teal)"></i>GPU</span></div>${trend()}
      </div>
    </div>`;
}
function graph(){
  const pts=draft.points.map(({x,y})=>[x*4.8,240-y*2.4]);
  const d='M0 '+pts[0][1]+' L'+pts.map(pt=>pt.join(' ')).join(' L')+' H480';
  let grid='';
  for(let i=0;i<=5;i++) {
    grid+=`<path d="M0 ${i*48}H480 M${i*96} 0V240" fill="none" stroke="var(--grid)" stroke-dasharray="5 4"/>
      <text x="-10" y="${i*48+4}" text-anchor="end">${100-i*20}%</text>
      <text x="${i*96}" y="263" text-anchor="middle">${i*20}°</text>`;
  }
  const p=currentPort();
  const values=sample.temperatures.filter(t=>draft.source==='max'?['cpu','gpu'].includes(t.group):
    draft.source==='device'?(p.group==='gpu'?t.device===p.device:t.group==='cpu'):t.id===draft.source)
    .map(t=>t.value).filter(t=>t>0&&t<=125);
  const x=Math.min(480,Math.max(...values)*4.8);
  return `<defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="var(--blue)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue)" stop-opacity=".03"/></linearGradient></defs>
    ${grid}
    ${values.length?`<path d="M${x} 0V240" stroke="var(--teal)" stroke-width="1.6" stroke-dasharray="4 5"/>`:''}
    <path d="${d}V240H0Z" fill="url(#shade)"/><path d="${d}" stroke="var(--blue)" stroke-width="3" fill="none"/>
    ${pts.map(([x,y],i)=>`<circle class="handle" data-i="${i}" cx="${x}" cy="${y}" r="7"/>`).join('')}`;
}
function pointFields(){
  return draft.points.map(({x,y},i)=>`<div class="point">${['x','y'].map(k=>`<label><input aria-label="节点 ${i+1} ${k==='x'?'温度':'转速'}" type="number" data-i="${i}" data-k="${k}" value="${k==='x'?x:y}">${k==='x'?'°':'%'}</label>`).join('')}</div>`).join('');
}
function changePoint(i,k,v) {
  const a=draft.points, prev=a[i-1],next=a[i+1];
  a[i][k]=k==='x'?clamp(Math.round(v),(prev?.x??-1)+1,(next?.x??101)-1):clamp(Math.round(v),prev?.y??30,next?.y??100);
  draft.profile='自定义';
  $('points').innerHTML=pointFields();
  $('graph').innerHTML=graph();
  document.querySelectorAll('[data-do=profile]').forEach(b=>b.classList.remove('on'));
  $('profileName').textContent='自定义';
}
function liveStatus() {
  const p=currentPort(),a=running();
  if(!p) return '';
  return `<div class="row between"><b>${stateLabel(p.id)}</b><span class="muted">${num(paired(p)?.value)} RPM</span></div>
    <p class="note">硬件读数 ${pct(p.value)}　目标 ${pct(a?.output)}</p>`;
}
function editor() {
  const p=currentPort();
  if(!p) return '<div class="card empty">没有可用的风扇通道。请以管理员身份运行，或在设置中重新扫描。</div>';
  const min=Math.max(30,p.min);
  const optionsSource=[['max','CPU / GPU 最高温度'],['device',p.group==='gpu'?'本张显卡最高温度':'CPU 最高温度'],...sample.temperatures.filter(t=>t.value>0).map(t=>[t.id,t.name+' · '+t.device])];
  const fans=[['','未配对'],...sample.fans.map(f=>[f.id,f.name+' · '+f.device])];
  if(!optionsSource.some(([k])=>k===draft.source)) optionsSource.push([draft.source,'原温度源已离线']);
  return `<div class="grid editor"><div class="card">
    <label class="field">控制通道<select id="port">${options(sample.ports.map(p=>[p.id,p.name+' · '+p.device]),selected)}</select></label>
    <label class="field">转速传感器<select id="pair">${options(fans,paired(p)?.id || '')}</select></label>
    <label class="field">温度源<select id="source">${options(optionsSource,draft.source)}</select></label>
    ${segments('mode',modes.slice(1),draft.mode)}
    ${draft.mode==='curve'?`<label class="field"><span class="row between">降温回差<b id="hVal">${draft.hysteresis} °C</b></span>
      <input type="range" id="hys" min="0" max="6" value="${draft.hysteresis}"></label>`:''}
    <div class="subcard" id="liveStatus">${liveStatus()}</div>
    <div class="actions"><button class="tone" data-do="stop" ${running()?'':'disabled'}>恢复自动</button>
      <button class="primary" data-do="apply" ${sample.blocked||state.pending?'disabled':''}>应用设置</button></div>
    </div>
    <div class="card">
      ${draft.mode==='curve'?`
        <div class="row between"><h2>温控曲线 <span id="profileName" class="chip blue">${esc(draft.profile)}</span></h2>
          ${segments('profile',Object.keys(profiles).map(k=>[k,k]),draft.profile)}</div>
        <p class="note">拖动节点或修改下方数值。绿色虚线标记当前温度。</p>
        <svg viewBox="-48 -15 552 290" id="graph" class="graph">${graph()}</svg>
        <div class="points" id="points">${pointFields()}</div>`:`
        <h2>固定转速</h2><div class="big" id="fixedNum">${Math.max(min,draft.percent)}<small>%</small></div>
        <label class="field">目标占空比<input id="fixed" type="range" min="${min}" max="100" value="${Math.max(min,draft.percent)}"></label>`}
      <p class="note">最低输出 ${min}%，温度达到 85 °C 时请求全速。转速配对仅用于显示，请核对实际接线。</p>
      <div class="actions"><button class="tone" data-do="save">保存到本机</button><button data-do="reload">撤销编辑</button></div>
    </div>
  </div>`;
}
const sensorTypes={
  temp:['temperatures','T','°C'], fan:['fans','R','RPM'], control:['ports','C','%']
};
const pairLabels={manual:'手动配对',auto:'自动匹配',demo:'演示配对',missing:'配对失效',none:'未配对'};
const readingText=v=>v==null?'—':String(v);
const collectSensors=()=>Telemetry.collect(samples,sensorSpan,sensorPair);

function sensorTable(report) {
  const [key,prefix,unit]=sensorTypes[sensorGroup];
  const rows=report[key];
  const count=rows.filter(row=>row.valid<report.slots).length;
  const name=prefix==='T'?'温度传感器':prefix==='R'?'转速传感器':'控制通道';
  const details=rows.map((row,i)=>{
    if(gapsOnly && row.valid===report.slots) return '';
    const item=sample[key][i];
    const pair=prefix==='C'?` · ${pairLabels[row.pairing]}${row.tach?' R'+row.tach:''}`:'';
    const caption=shortName(item)+pair;
    return `<tr>
      <th scope="row"><div class="reading-key"><span class="sensor-id">${prefix}${i+1}</span>
        <div><b class="clip" title="${label(item)}">${label(item)}</b>
        <span class="clip" title="${esc(item.device+pair)}">${esc(caption)}</span></div></div></th>
      <td class="reading-live">${readingText(row.current)}</td>
      <td>${readingText(row.min)}</td><td>${readingText(row.mean)}</td><td>${readingText(row.max)}</td>
      <td><span class="quality ${row.valid<report.slots?'partial':''}">${row.valid}/${report.slots}</span></td>
    </tr>`;
  }).join('');
  return `<table class="readings" aria-label="${name}，单位 ${unit}">
    <thead><tr><th scope="col">${name} · ${unit}</th><th>当前</th><th>最低</th><th>平均</th><th>最高</th><th>有效秒数</th></tr></thead>
    <tbody>${details||`<tr><td colspan="6" class="empty">${rows.length?'这段时间内读数完整':'未检测到'+name}</td></tr>`}</tbody></table>
    <p class="sensor-foot">已采样 ${report.slots} 秒 · ${count} 项有缺读。空缺以 — 标记，0 计入统计。${prefix==='C'?'百分比是通道读数，实际转速请核对 R 编号。':''}</p>`;
}

function refreshSensors() {
  $('sensorRows').innerHTML=sensorTable(collectSensors());
}

function sensors(){
  return `<div class="card telemetry">
    <div class="row sensor-bar">
      ${segments('group',[['temp','温度'],['fan','风扇转速'],['control','控制通道']],sensorGroup)}
      <div class="spacer"></div>
      <select id="sensorSpan" aria-label="统计时长">${options([[60,'近 1 分钟'],[180,'近 3 分钟'],[300,'近 5 分钟']],sensorSpan)}</select>
      <label><input type="checkbox" id="gapsOnly" ${gapsOnly?'checked':''}>仅看缺读</label>
      <button class="tone" data-do="sensorReport">${icon('save',16)} 脱敏报告</button>
    </div>
    <div id="sensorRows">${sensorTable(collectSensors())}</div>
  </div>`;
}

function previewReport() {
  // Freeze precisely what the person reviewed, even if another reading arrives.
  const snapshot=collectSensors();
  const groups={gpu:'显卡',cpu:'CPU',board:'主板',other:'其他'};
  const rows=Object.values(sensorTypes).map(([key,prefix,unit])=>snapshot[key].map((s,i)=>{
    const pair=prefix==='C'?` · ${pairLabels[s.pairing]}${s.tach?' R'+s.tach:''}`:'';
    return `<tr><th>${prefix}${i+1}</th><td>${groups[s.group]}${pair}</td>
      <td>${readingText(s.current)} ${unit}</td><td>${readingText(s.min)} / ${readingText(s.mean)} / ${readingText(s.max)}</td>
      <td>${s.valid}/${snapshot.slots}</td></tr>`;
  }).join('')).join('');
  const body=`<div class="report-table" tabindex="0"><table>
    <thead><tr><th>编号</th><th>类型与配对</th><th>当前</th><th>低 / 均 / 高</th><th>有效秒数</th></tr></thead>
    <tbody>${rows}</tbody></table></div><p class="sensor-foot">T 温度 · R 转速 · C 控制通道。编号仅用于本次报告。报告只记录读数，调速与复位效果需另行确认。</p>`;
  confirmAction('脱敏报告预览',
    `${state.demo?'演示数据':'监测数据'} · 近 ${sensorSpan/60} 分钟，已采样 ${snapshot.slots} 秒。汇总全部三类读数，省略设备名称、编号和路径。`,
    ()=>chrome.webview.postMessage({action:'saveReport',report:snapshot}),body,'保存 JSON');
}
function settings(){
  const row=(title,desc,control)=>`<div class="setting"><div class="spacer"><h3>${title}</h3><p>${desc}</p></div>${control}</div>`;
  return `<div class="grid">
    <div class="card">
      ${row('外观','选择 FanSpeed 的显示主题。',segments('appearance',[['system','跟随系统'],['light','浅色'],['dark','深色']],prefs.theme))}
      ${row('启动页面','打开 FanSpeed 时优先显示的视图。',segments('startup',[['fans','风扇总览'],['modes','快捷模式']],prefs.startPage))}
      ${row('关闭时最小化到托盘','在后台继续监测和调速。可以从托盘菜单退出。',`<button role="switch" aria-label="关闭到托盘" aria-checked="${!!prefs.tray}" class="switch ${prefs.tray?'on':''}" data-do="tray"></button>`)}
      ${row('硬件扫描',state.demo?'演示模式使用模拟数据，不访问硬件。':state.admin?'当前以管理员身份运行。':'当前以普通权限运行。部分主板需要管理员权限。','<button class="tone" data-do="scan">重新扫描</button>')}
      ${row('恢复硬件自动控制','停止全部调速，向已接管的通道请求恢复默认模式。',`<button class="tone" data-do="reset" ${count()||state.pending?'':'disabled'}>恢复全部</button>`)}
    </div>
    <div class="card"><h2>${icon('fan',23)} FanSpeed <span class="chip">v0.3.0</span></h2>
      <p class="note">Windows x64 · MIT 开源 · LibreHardwareMonitor 0.9.6<br>每秒采集一次。应用设置仅在本次运行有效，保存的参数需要手动应用。<br>调速前请退出其他风扇管理工具。硬件和驱动可能忽略指令，请检查实际转速。</p>
      <button class="link" data-do="quit">${icon('exit',17)}退出 FanSpeed</button>
    </div></div>`;
}

function render(){
  $('heading').textContent=pages[page];
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.id===page));
  $('content').innerHTML=({fans:FanBoard.view,modes:quickPage,home,curve:editor,sensors,settings})[page]();
  if(page==='fans') FanBoard.refresh();
}
function go(next) {
  page=next;
  $('scroll').scrollTop=0;
  render();
}
function update(data) {
  if(data.shortcut) return shortcutAction(data.shortcut);
  if(data.error){
    quick.busy='';
    document.querySelector('dialog').close();
    $('status').textContent='采集失败';
    $('notice').innerHTML='';
    $('content').innerHTML=`<div class="card empty">${esc(data.error)}<br>${data.pending?'恢复控制未成功，请检查硬件。':'<button class="tone" data-do="scan">重试</button>'}</div>`;
    timeline.session=undefined;
    timeline.second=undefined;
    samples=[];
    state=null;
    return;
  }
  if(!data.sample) return toast(data.message);
  const first=!state;
  const scanned=first||state.session!==data.session;
  const previousRule=state?.active[selected]?.rule;
  state=data;
  sample=data.sample;
  if (data.completed) quick.busy='';
  if(first){
    const launching=!storeKey;
    storeKey=state.demo?'demo-v1':'settings-v1';
    prefs={theme:'system',pairs:{},rules:{},tray:false,scenes:[],speed:75,fanLabels:{},startPage:'fans'};
    if(!state.capture){
      try { Object.assign(prefs,JSON.parse(localStorage.getItem(storeKey)||'{}')); } catch {}
    } else prefs.theme='light';
    if(!Array.isArray(prefs.scenes)) prefs.scenes=[];
    if(!prefs.fanLabels || typeof prefs.fanLabels!=='object')prefs.fanLabels={};
    if(prefs.startPage!=='modes')prefs.startPage='fans';
    if(launching)page=prefs.startPage;
    quick.speed=Number.isInteger(prefs.speed)?clamp(prefs.speed,30,100):75;
    theme();
    send('tray',prefs.tray?'yes':'no');
    $('demo').innerHTML=data.demo?'<span class="chip amber">演示模式</span>':'';
  }
  samples=timeline.push(data.session, data.elapsedMs??performance.now(), sample, data.history);
  if(scanned) FanBoard.reset();
  FanBoard.receive(sample.fans);
  if(scanned||!currentPort()){
    selected=sample.ports[0]?.id||'';
    loadDraft();
  } else if(JSON.stringify(previousRule)!==JSON.stringify(running()?.rule) && draftInitial===JSON.stringify(draft)){
    // Reflect group changes without replacing an unfinished edit.
    loadDraft();
  }
  const sig=JSON.stringify([sample.blocked,data.pending,Object.entries(data.active).map(([id,a])=>[id,a.rule,a.hot]),
    Object.keys(data.boostSeconds),sample.ports.map(p=>[p.id,p.device,p.min,p.max]),sample.fans.map(p=>p.id),
    sample.temperatures.filter(t=>t.value>0&&t.value<=125).map(t=>t.id)]);
  const changed=scanned||signature!==sig;
  signature=sig;
  $('status').className='status'+(data.pending?' warn':'');
  $('status').textContent=data.pending?'恢复失败':count()?count()+' 个通道调速中':'实时监测';
  const note=data.pending?'硬件复位未成功，请检查风扇状态。':sample.blocked?'FanControl 正在运行，当前仅监测。请完全退出后再应用调速。':
    data.warning||(!data.demo&&!data.admin&&!peak(sample,'cpu')?'CPU 温度不可用。要读取主板通道，请以管理员身份重新启动。':'');
  $('notice').innerHTML=note?`<div class="banner">${icon('info',17)}${esc(note)}</div>`:'';
  if(!first && page==='fans') FanBoard.refresh();
  else if(page==='sensors'&&!first&&$('sensorRows')) refreshSensors();
  else if(first||changed||(page==='modes'&&data.completed)) render();
  else if(page==='modes') refreshQuick();
  else if(page==='home') {
    // Keep the native select popup and rotor animation alive across telemetry ticks.
    const temp=document.createElement('div');
    temp.innerHTML=home();
    for(const sel of ['.hero .big','.hero .inline','.metric','.fanrows','.history','.lower .empty']){
      const parts=temp.querySelectorAll(sel);
      $('content').querySelectorAll(sel).forEach((el,i)=>{if(parts[i])el.innerHTML=parts[i].innerHTML});
    }
    if(!!$('content').querySelector('.history')!==!!temp.querySelector('.history')||
       !!$('content').querySelector('.strategy .on') && $('content').querySelector('.strategy .on').dataset.id!==(running()?.rule.mode||'auto')) render();
    const next=temp.querySelector('.blades');
    if(next) $('content').querySelector('.blades').style.cssText=next.style.cssText;
  } else if(page==='curve'&&$('liveStatus')){
    $('liveStatus').innerHTML=liveStatus();
    if($('graph')&&!drag) $('graph').innerHTML=graph();
  }
  if(data.message) toast(data.message);
  if(data.capture) window.previewReady=true;
  if(first && quick.launch) shortcutAction(quick.launch);
}
function persistRule(){
  prefs.rules[selected]=structuredClone(draft);
  draftInitial=JSON.stringify(draft);
  save();
}
function release(){
  if(!running()) return;
  send('stop',selected);
}
function apply(){
  if(!currentPort()||sample.blocked) return;
  const id=selected, rule=structuredClone(draft);
  const submit=()=>{persistRule();send('apply',id,rule)};
  if(state.demo) return submit();
  confirmAction('接管这个风扇？',currentPort().name+' · '+currentPort().device+'\n'+
    (rule.mode==='fixed'?'固定占空比 '+rule.percent+'%':rule.profile+'温控曲线')+
    '。请确认风扇接线、最低稳定转速和温度源，并关闭其他调速工具。应用后请观察实际转速。',submit);
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-do]');
  if(!btn) return;
  const {do:action,id}=btn.dataset;
  if(['min','max','close','quit'].includes(action)) return send(action);
  if(action==='scan'){
    const scan=()=>{send('scan');toast('正在重新扫描')};
    if(state&&count()) return confirmAction('重新扫描硬件？','将先恢复所有风扇的自动控制。',scan);
    return scan();
  }
  if(!state) return;
  if(quickAction(action,id))return;
  switch(action){
    case 'nav':go(id);break;
    case 'organizeFans':FanBoard.organize(id);break;
    case 'startup':prefs.startPage=id;save();render();break;
    case 'port':selected=id;loadDraft();go('curve');break;
    case 'quick':
      if(id==='auto') running()?release():toast('当前通道未被 FanSpeed 接管');
      else {loadDraft();draft.mode=id;go('curve');}
      break;
    case 'mode':draft.mode=id;render();break;
    case 'group':sensorGroup=id;render();break;
    case 'sensorReport':previewReport();break;
    case 'profile':draft.profile=id;draft.points=preset(id);render();break;
    case 'apply':apply();break;
    case 'save':persistRule();toast('参数已保存，尚未应用');break;
    case 'reload':loadDraft();render();break;
    case 'stop':release();break;
    case 'reset':send('reset');break;
    case 'appearance':case 'theme':
      prefs.theme=id||(document.documentElement.classList.contains('dark')?'light':'dark');
      theme();save();render();break;
    case 'tray':prefs.tray=!prefs.tray;save();send('tray',prefs.tray?'yes':'no');render();break;
    case 'confirm':if(confirmFn?.()!==false)document.querySelector('dialog').close();break;
    case 'cancel':document.querySelector('dialog').close();break;
  }
});
document.addEventListener('change',e=>{
  const el=e.target,v=el.value;
  if(el.id==='sensorSpan'){sensorSpan=Number(v);refreshSensors();return;}
  if(el.id==='gapsOnly'){gapsOnly=el.checked;refreshSensors();return;}
  if(el.id==='gpuDevice'){quick.device=v;render();return;}
  if(el.hasAttribute('data-channel')){checkSelection();return;}
  if(el.dataset.k) {
    if(v!=='')changePoint(+el.dataset.i,el.dataset.k,+v);
    else $('points').innerHTML=pointFields();
    return;
  }
  switch(el.id){
    case 'heroFan':heroId=v;break;
    case 'port':case 'quickPort':selected=v;loadDraft();break;
    case 'historySpan':historySpan=+v;break;
    case 'pair':prefs.pairs[selected]=v;save();break;
    case 'source':draft.source=v;break;
    default:return;
  }
  render();
});
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='groupSpeed'){setGroupSpeed(+el.value);return;}
  if(el.id==='fixed'){draft.percent=+el.value;$('fixedNum').innerHTML=el.value+'<small>%</small>';}
  if(el.id==='hys'){draft.hysteresis=+el.value;$('hVal').textContent=el.value+' °C';}
});
let drag=null;
document.addEventListener('pointerdown',e=>{
  if(e.target.classList.contains('handle')){
    e.preventDefault();
    drag={i:+e.target.dataset.i,pointer:e.pointerId};
    $('graph').setPointerCapture(e.pointerId);
  }
});
document.addEventListener('pointermove',e=>{
  if(!drag||drag.pointer!==e.pointerId||!$('graph'))return;
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform($('graph').getScreenCTM().inverse());
  changePoint(drag.i,'x',pt.x/4.8);
  changePoint(drag.i,'y',100-pt.y/2.4);
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])
  document.addEventListener(event,()=>drag=null);

// Runs only with the isolated demo backend in the native --capture smoke test.
window.preview=target=>{
  if(!state?.capture) return false;
  if(document.querySelector('dialog').open)document.querySelector('dialog').close();
  if(target==='organize'){go('fans');FanBoard.organize();return true;}
  if(['fansDark','compactFans'].includes(target))target='fans';
  if(target==='gpu'){quick.scope='gpu';target='modes';}
  else if(['modes','modesDark','compactModes'].includes(target)){quick.scope='all';target='modes';}
  if(target==='report') {go('sensors');previewReport();return true;}
  if(target==='compactSensors'){sensorGroup='control';target='sensors';}
  if(target==='compact')target='home';
  if(target==='compactCurve')target='curve';
  if(target==='dark'){prefs.theme='dark';theme();target='home';}
  go(target);
  return $('scroll').scrollWidth<=$('scroll').clientWidth+1;
};
chrome.webview.addEventListener('message',e=>update(e.data));
send('ready');
