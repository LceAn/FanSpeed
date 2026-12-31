'use strict';

const quick = { scope:'all', device:'', checked:[], speed:75, busy:'', serial:0, launch:'' };
const scopes = {all:'全部风扇',gpu:'显卡风扇',board:'主板风扇',custom:'自选通道'};
const targets = () => Modes.select(sample.ports,quick.scope,quick.device,quick.checked);
const activeIn = ports => ports.filter(p=>state.active[p.id]);
const boostIn = ports => ports.filter(p=>state.boostSeconds[p.id]!=null);
const duration = seconds => Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
const deviceName = p => p.device.split(' · ')[0];
const sceneEligible = () => count()>0 && !Object.keys(state.boostSeconds).length && !state.pending;
const groupTitle = () => quick.scope==='gpu'&&quick.device ? quick.device.split(' · ')[0] : scopes[quick.scope];

function modeCard(id,title,subtitle,glyph,color,selected,disabled){
  const full=id==='full', chosen=id===selected;
  const wave=full? `<svg class="fullRotor" viewBox="-46 -46 92 92" fill="currentColor">${blades()}</svg>` :
    `<svg class="modeLine" viewBox="0 0 180 57" preserveAspectRatio="none" aria-hidden="true">
      ${[0,1,2].map(i=>{
        const d=['M-3 36Q36 36 56 30T115 23T188 1','M-3 45Q35 44 66 27T125 15T188 -5','M-3 51C55 49 64 18 108 12S156 3 188 -6'][['静音','均衡','性能'].indexOf(id)];
        return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${i===0?2:1.4}" opacity="${.7-.21*i}" transform="translate(0 ${i*7})"/>`;
      }).join('')}
    </svg>`;
  return `<button class="modeCard ${color} ${chosen?'chosen':''}" data-do="preset" data-id="${id}"
    aria-pressed="${chosen}" ${disabled?'disabled':''}>
    ${wave}<span class="modeIcon">${icon(glyph,21)}</span>
    <strong>${title}</strong><span class="modeText">${subtitle}</span>
    ${chosen?`<span class="picked">${icon('check',15)}</span>`:''}
  </button>`;
}

function modeNames(ports){
  const mode=Modes.current(ports,state.active,state.boostSeconds);
  if(!ports.length)return '暂无通道';
  return ({auto:'硬件自动',full:'全速 100%',mixed:'混合模式',custom:'自定义曲线',boost:'临时全速'})[mode]
    || (mode.startsWith('fixed-')?'固定 '+mode.slice(6)+'%':mode);
}
function liveRows(ports) {
  return ports.map(p=>{
    const a=state.active[p.id];
    const seconds=state.boostSeconds[p.id];
    const text=seconds!=null?duration(seconds):a?.hot?'高温保护':!a?'自动':
      a.rule.mode==='fixed'?pct(a.output):esc(a.rule.profile)+' · '+pct(a.output);
    const rpm=paired(p)?.value;
    return `<button class="quickRow" data-do="port" data-id="${esc(p.id)}" title="${esc(p.device)} · 进入风扇控制">
      ${icon(p.group==='gpu'?'gpu':'fan',17)}<span class="clip">${label(p)}</span>
      <span class="measured">${pct(p.value)} <small>${rpm==null?'':num(rpm)+' RPM'}</small></span>
      <span class="stateTag ${a?'owned':''}">${text}</span>${icon('right',13)}
    </button>`;
  }).join('')||'<p class="empty">没有可调节的风扇</p>';
}
function scopeTitle(ports) {
  const devices=[...new Set(ports.filter(p=>p.group==='gpu').map(p=>p.device))];
  if(quick.scope==='gpu'){
    const choices=[...new Set(sample.ports.filter(p=>p.group==='gpu').map(p=>p.device))];
    if(choices.length>1) return `<select id="gpuDevice" aria-label="选择显卡">${options([['','所有显卡'],...choices.map(d=>[d,d])],quick.device)}</select>`;
    if(devices.length) return `<span class="clip">${esc(deviceName(ports[0]))} · ${ports.length} 个控制通道</span>`;
  }
  return `<span>通道状态 <small>${ports.length}</small></span>`;
}
function quickPage() {
  const ports=targets(), mode=Modes.current(ports,state.active,state.boostSeconds);
  const reason=Modes.problem(ports,sample,state.pending);
  const disabled=!!(quick.busy||reason);
  const cards=[
    ['静音','静音','轻载 · 低噪音','leaf','quiet'],
    ['均衡','均衡','日常 · 自动调节','balance','balanced'],
    ['性能','性能','游戏 · 加强散热','dial','power'],
    ['full','全速','固定 100%','fan','full']
  ];
  const scopesBar=Object.entries(scopes).map(([id,title])=>{
    const n=Modes.select(sample.ports,id,'',quick.checked).length;
    return `<button data-do="scope" data-id="${id}" aria-pressed="${quick.scope===id}"
      class="${quick.scope===id?'on':''}" ${!n&&id!=='custom'?'disabled':''}>
      ${icon(({all:'layers',board:'cpu',gpu:'gpu',custom:'sliders'})[id],17)}
      ${title}${id!=='custom'||n?`<small>${n}</small>`:''}</button>`;
  }).join('');
  const timed=boostIn(ports);
  const canRelease=activeIn(ports).length>0||state.pending;
  const saved=prefs.scenes.map((s,i)=>{
    const connected=Modes.canLoad(s.items,sample.ports);
    const manual=s.items.filter(e=>e.rule!=null).length;
    return `<div class="scene">
      <button data-do="loadScene" data-id="${i}" ${!connected||quick.busy||state.pending||sample.blocked?'disabled':''}>
        <span class="tile">${icon('layers',18)}</span><span class="clip"><b class="clip">${esc(s.name)}</b>
        <small>${connected?`${manual} 路调速 · ${s.items.length-manual} 路自动`:'设备变化，暂不可用'}</small></span>
      </button>
      <button class="circle" data-do="renameScene" data-id="${i}" aria-label="重命名" title="重命名">${icon('edit',16)}</button>
      <button class="circle" data-do="deleteScene" data-id="${i}" aria-label="删除组合" title="删除组合">${icon('bin',16)}</button>
    </div>`;
  }).join('');
  if(!sample.ports.length) return `<div class="card empty"><h2>暂无可调节的风扇</h2>请确认硬件支持并以管理员身份运行。<br>
    <button data-do="scan" class="tone">重新扫描</button> <button data-do="nav" data-id="sensors">查看传感器</button></div>`;
  return `<div class="quickRoot">
    <div class="scopeBar">
      <div class="segments scopes">${scopesBar}</div>
      <div class="thermal" id="groupTemps">${thermal()}</div>
    </div>
    ${reason&&!sample.blocked&&!state.pending?`<div class="banner">${icon('info',16)}${esc(reason)}</div>`:''}
    <div class="modeCards">${cards.map(c=>modeCard(...c,mode,disabled)).join('')}</div>
    <div class="quickStrip">
      <div class="now"><span class="dot ${activeIn(ports).length?'green':''}"></span>
        <span class="clip">${esc(groupTitle())}</span><strong>${esc(modeNames(ports))}</strong>
      </div><div class="spacer"></div>
      ${timed.length?
        `<button class="link" data-do="endBoost">${icon('timer',16)}结束临时全速 <span id="countdown">${duration(Math.max(...timed.map(p=>state.boostSeconds[p.id])))}</span></button>`:
        `<button class="link" data-do="preset" data-id="boost" ${disabled?'disabled':''}>${icon('timer',16)}全速 5 分钟</button>`}
      <button class="tone" data-do="preset" data-id="auto" ${!canRelease||quick.busy?'disabled':''}>${icon('refresh',16)}恢复自动</button>
    </div>
    <div class="quickGrid">
      <section class="card speedCard"><div class="row between"><h2>统一转速</h2><span class="chip blue">${ports.length} 个通道</span></div>
        <div class="dutyLine"><label for="groupSpeed"><span id="speedNum">${quick.speed}</span><small>%</small></label><span>目标占空比</span></div>
        <input id="groupSpeed" type="range" min="30" max="100" step="1" value="${quick.speed}" aria-label="统一转速百分比" style="--progress:${(quick.speed-30)/.7}%">
        <div class="speedMarks">${[40,50,60,75,90].map(n=>`<button class="${quick.speed===n?'marked':''}" data-do="setSpeed" data-id="${n}">${n}%</button>`).join('')}</div>
        <button class="primary applyGroup" data-do="groupFixed" ${disabled?'disabled':''}>应用到${quick.scope==='custom'?'所选通道':scopes[quick.scope]}</button>
      </section>
      <section class="card channels">
        <h2>${scopeTitle(ports)}</h2>
        <div class="channelHead"><span>通道</span><span>硬件读数</span><span>控制目标</span></div>
        <div id="quickRows">${liveRows(ports)}</div>
        ${quick.scope==='gpu' && ports.length ? `<p class="gpuHint">${icon('info',15)}
          ${ports.length===1?'驱动仅开放 1 个控制通道，多个实体风扇可能联动。':'按驱动开放的通道统一调速。温控模式跟随各自显卡的最高温度。'}</p>`:''}
      </section>
    </div>
    <section class="card sceneShelf">
      <div class="row between"><h2>我的组合</h2>
        <button class="link" data-do="saveScene" ${!sceneEligible()||quick.busy?'disabled':''}>${icon('save',17)}保存当前组合</button></div>
      ${saved?`<div class="sceneGrid">${saved}</div>`:`<p>${Object.keys(state.boostSeconds).length?'临时全速结束后可保存组合。':'分别给主板和显卡设好模式后，可把整机设置存为一个组合。'}</p>`}
    </section>
  </div>`;
}
function thermal(){
  return `<span>${icon('cpu',16)} CPU <b>${num(peak(sample,'cpu'))}°</b></span><span>${icon('gpu',17)} GPU <b>${num(peak(sample,'gpu'))}°</b></span>`;
}
function refreshQuick(){
  if(!sample.ports.length)return;
  const ports=targets();
  $('groupTemps').innerHTML=thermal();
  // Do not replace a slider or focused button while handling a sample.
  const rows=$('quickRows');
  if(rows){
    const next=document.createElement('div');
    next.innerHTML=liveRows(ports);
    Array.from(rows.children).forEach((row,i)=>{
      const other=next.children[i];
      if(other&&row.innerHTML!==other.innerHTML)row.innerHTML=other.innerHTML;
    });
  }
  if($('countdown')) $('countdown').textContent=duration(Math.max(0,...ports.map(p=>state.boostSeconds[p.id]||0)));
}
function setGroupSpeed(n){
  quick.speed=clamp(Math.round(n),30,100);
  $('speedNum').textContent=quick.speed;
  $('groupSpeed').value=quick.speed;
  $('groupSpeed').style.setProperty('--progress',(quick.speed-30)/.7+'%');
  document.querySelectorAll('[data-do=setSpeed]').forEach(el=>el.classList.toggle('marked',+el.dataset.id===quick.speed));
}
function chooseChannels(){
  const checked=quick.checked.length?quick.checked:targets().map(p=>p.id);
  const body=sample.ports.map(p=>`<label class="channelChoice">
    <input type="checkbox" data-channel="${esc(p.id)}" ${checked.includes(p.id)?'checked':''}>
    <b>${label(p)}</b><small class="clip">${esc(deviceName(p))}</small></label>`).join('');
  confirmAction('选择风扇','仅调节勾选的通道。请排除水泵和用途不明的接口。',()=>{
    quick.checked=checkedChannels();
    quick.scope='custom';quick.device='';
    render();
  },body,'选好');
  checkSelection();
}
const checkedChannels=()=>[...document.querySelectorAll('[data-channel]:checked')].map(el=>el.dataset.channel);
function checkSelection(){
  const n=checkedChannels().length;
  $('confirm').disabled=!n;
  $('confirm').textContent='选好 '+n+' 个通道';
}
function sceneName(index){
  const edit=index!==undefined;
  const items=edit?prefs.scenes[index].items:Modes.snapshot(sample.ports,state.active);
  const value=edit?prefs.scenes[index].name:'';
  confirmAction(edit?'重命名组合':'保存当前组合',edit?'给这个组合取一个好记的名字。':
    '保存全部 '+items.length+' 个通道的当前规则，包括由硬件自动管理的通道。',()=>{
    const name=$('sceneName').value.trim();
    if(!name||prefs.scenes.some((s,i)=>i!==index&&s.name===name)){
      $('nameError').textContent=name?'已有同名组合。':'请输入组合名称。';
      return false;
    }
    if(edit) prefs.scenes[index].name=name;
    else prefs.scenes.push({name,items});
    save();render();toast('已保存「'+name+'」');
  },`<input type="text" id="sceneName" maxlength="24" placeholder="例如，游戏或夜间" autocomplete="off" aria-label="组合名称" value="${esc(value)}"><small id="nameError"></small>`,'保存');
  $('sceneName').focus();
}
function sendBatch(items,action='batch',boost=false){
  if(quick.busy)return;
  quick.busy='change-'+(++quick.serial);
  chrome.webview.postMessage({action,items,boost,id:quick.busy});
  if(page==='modes')render();
}
function planDialog(title,items,boost=false){
  if(!Modes.canLoad(items,sample.ports))return toast('硬件已变化，请重新选择通道。');
  const controlled=items.filter(x=>x.rule).map(x=>sample.ports.find(p=>p.id===x.id));
  const reason=Modes.problem(controlled,sample,state.pending);
  if(reason)return toast(reason);
  const rows=items.map(({id,rule})=>{
    const p=sample.ports.find(p=>p.id===id);
    const next=rule==null?'硬件自动':rule.mode==='curve'?rule.profile+'曲线':pct(Math.max(rule.percent,p.min));
    const source=rule?.mode==='curve'?(rule.source==='max'?'CPU / GPU 最高温度':
      rule.source==='device'?(p.group==='gpu'?'本卡最高温度':'CPU 最高温度'):
      sample.temperatures.find(t=>t.id===rule.source)?.name||'温度源离线'):null;
    return `<div class="changeRow"><span class="clip">${label(p)}<small class="clip">${esc(source?deviceName(p)+' · '+source:p.device)}</small></span>
      <span class="chip blue">${esc(next)}</span></div>`;
  }).join('');
  const guidance=boost?'5 分钟后恢复各通道之前的设置。':
    items.some(x=>x.rule?.mode==='curve')?'温控通道会随所选温度自动调整。':'百分比为目标占空比，请留意实际转速。';
  confirmAction(title, (state.demo?'演示 · ':'')+items.length+' 个通道。'+guidance,()=>{
    if(!Modes.canLoad(items,sample.ports))return toast('通道已变化，请重新选择。');
    prefs.speed=quick.speed;save();
    sendBatch(items,'batch',boost);
  },`<div class="changes">${rows}</div><p class="checkNote">请确认接线和最低稳定转速，避开水泵并关闭其他调速工具。</p>`,'确认应用');
}
function quickAction(action,id){
  const ports=targets();
  switch(action){
    case 'scope':
      if(id==='custom')chooseChannels();
      else {quick.scope=id;quick.device='';render();}
      break;
    case 'preset':
      if(id==='auto'){
        if(ports.length)sendBatch(Modes.plan(ports,'auto'));
      } else {
        const name=id==='full'?'全速 100%':id==='boost'?'全速 5 分钟':id;
        planDialog(groupTitle()+' · '+name,Modes.plan(ports,id),id==='boost');
      }
      break;
    case 'groupFixed':planDialog(groupTitle()+' · 固定 '+quick.speed+'%',Modes.plan(ports,'fixed',quick.speed));break;
    case 'endBoost':sendBatch(Modes.plan(boostIn(ports),'auto'),'endBoost');break;
    case 'setSpeed':setGroupSpeed(+id);break;
    case 'saveScene':if(sceneEligible())sceneName();break;
    case 'renameScene':sceneName(+id);break;
    case 'deleteScene':confirmAction('删除「'+prefs.scenes[+id].name+'」？','当前正在运行的设置会保留。',()=>{
      prefs.scenes.splice(+id,1);save();render();
    },'','删除');break;
    case 'loadScene':{
      const s=prefs.scenes[+id];
      planDialog('应用「'+s.name+'」？',s.items);
      break;
    }
    default:return false;
  }
  return true;
}
function shortcutAction(command){
  if(!state){quick.launch=command;return;}
  quick.launch='';
  const modal=document.querySelector('dialog');
  if(modal.open)modal.close();
  if(['fans','home','curve','settings'].includes(command)){go(command);return;}
  quick.scope=command==='gpu'?'gpu':'all';quick.device='';
  go('modes');
  if(command==='full'||command==='boost')quickAction('preset',command);
  if(command==='gpu'&&!targets().length)toast('未检测到显卡调速通道');
}
