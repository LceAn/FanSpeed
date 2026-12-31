'use strict';

const FanBoard = (() => {

  const kindName={cpu:'CPU',case:'机箱',gpu:'GPU',board:'主板',other:'其他'};
  const typeName={cpu:'CPU 风扇',case:'机箱风扇',gpu:'显卡风扇',board:'主板 · 待标注',other:'其他设备'};
  const statusName={running:'运转中',zero:'零转速',unknown:'无读数',offline:'已离线',unpaired:'未配对'};
  const statusHint={
    zero:'传感器报告 0 RPM，可能是停转模式或接口未接风扇。',
    unknown:'传感器存在，但本次没有有效的转速读数。',
    offline:'本次采样找不到此传感器，重新扫描可刷新列表。',
    unpaired:'控制通道没有关联的转速传感器。'
  };
  let known=[], lastLayout='', display=[];
  function reset(){known=[];lastLayout='';display=[];}
  function receive(list){known=FanModel.track(known,list);}
  function inventory(){
    return FanModel.inventory({fans:known,ports:sample.ports},prefs.fanLabels,p=>
      paired(p) || known.find(f=>f.offline && prefs.pairs[p.id]===f.id));
  }
  function view(){
    lastLayout='';
    return `<section class="fanBoard" aria-label="全部风扇的实时状态">
      <div class="fanTools">
        <div id="fanStats"></div><div class="spacer"></div>
        <div id="fanTemps"></div>
        <button class="tone" data-do="organizeFans" id="organize">${icon('sliders',16)}整理风扇</button>
      </div>
      <div id="fanGrid"></div>
      <div id="freeOutputs"></div>
      <div id="fanLegend"></div>
    </section>`;
  }
  function artwork(role,id) {
    // A static shroud surrounds a separately animated, balanced rotor. The
    // bearings and the cooling fins stay still even while RPM changes.
    const cpu=role==='cpu', gpu=role==='gpu', tower=role==='case';
    const bladeCount=cpu?7:gpu?11:tower?9:7;
    const n=(length,paint)=>Array.from({length},(_,i)=>paint(i)).join('');
    const bolt=(x,y)=>`<g transform="translate(${x} ${y})"><circle r="3.9" fill="var(--shellEdge)"/><circle r="2.1" fill="var(--cap)"/><path d="M-1 0h2" stroke="var(--shellEdge)" stroke-width=".9"/></g>`;
    const screws=(d)=>[[-d,-d],[-d,d],[d,-d],[d,d]].map(([x,y])=>bolt(x,y)).join('');
    const frame=cpu?
      `<rect x="-52" y="-55" width="104" height="110" rx="10" fill="var(--shellEdge)"/>
       ${n(22,i=>`<rect x="-56" y="${5*i-54}" width="112" height="3" rx="1.5" fill="url(#${id}metal)"/>`)}
       <path d="M-45-40V40M45-40V40" stroke="var(--shellEdge)" opacity=".6" stroke-width="4"/>${screws(45)}`:
      gpu?
      `<path d="M-56-35L-35-55H41L57-39V34L35 55H-42L-56 41Z" fill="url(#${id}metal)" stroke="var(--shellEdge)" stroke-width="1.7"/>
       <path d="M-53-16V-33L-35-51H-14M53 16V33L35 51H14" fill="none" stroke="var(--bladeEnd)" stroke-width="4"/>
       ${n(4,i=>`<path d="M${14+i*6} -53l8 8M${-14-i*6} 53l-8-8" stroke="var(--shellEdge)" stroke-width="2.8"/>`)}
       ${bolt(44,-37)}${bolt(-44,37)}`:
      `<rect x="-55" y="-55" width="110" height="110" rx="${tower?17:12}" fill="url(#${id}metal)" stroke="var(--shellEdge)" stroke-width="1.6"/>
       ${tower?'<path d="M-31-52H31M-31 52H31M-52-31V31M52-31V31" fill="none" stroke="var(--bladeEnd)" stroke-width="2" stroke-linecap="round"/>':''}
       ${screws(44)}`;
    const path=gpu?'M-4-13Q-11-23-9-39Q-2-44 9-41Q5-29 3-13Z':
      tower?'M-4-12C-12-19-18-31-12-38Q-2-43 11-40C9-27 1-26 3-12Z':
        'M-5-12C-16-20-24-30-15-38Q-4-44 12-40C20-33 3-26 4-12Z';
    return `<svg aria-hidden="true" class="fanDevice" viewBox="-61 -61 122 122">
      <defs>
        <linearGradient id="${id}metal" x2=".7" y2="1">
          <stop stop-color="var(--shellLight)"/><stop offset=".6" stop-color="var(--shellBase)"/><stop offset="1" stop-color="var(--shellEdge)"/>
        </linearGradient>
        <linearGradient id="${id}blade" x1=".08" y1=".85" x2=".68" y2=".08">
          <stop stop-color="var(--bladeRoot)"/><stop offset=".68" stop-color="var(--bladeEnd)"/><stop offset="1" stop-color="var(--bladeLight)"/>
        </linearGradient>
        <radialGradient id="${id}well">
          <stop stop-color="var(--shellLight)"/><stop offset=".87" stop-color="var(--well)"/><stop offset="1" stop-color="var(--shellEdge)"/>
        </radialGradient>
      </defs>
      ${frame}
      <circle r="49" stroke="var(--shellLight)" stroke-width="2.5" fill="var(--shellEdge)"/>
      <circle r="46" fill="url(#${id}well)" stroke="var(--shellBase)" stroke-width="1.6"/>
      <circle r="43.8" fill="none" stroke="var(--shellLight)" stroke-width="1.3" stroke-dasharray="${cpu?'1.1 3.2':'12 2'}"/>
      <g class="fanWheel" fill="url(#${id}blade)">
        ${n(bladeCount,i=>`<g transform="rotate(${360*i/bladeCount})"><path d="${path}"/>
          <path d="${gpu?'M-7-39q5-3 13-1':'M-12-38q10-4 21-1'}" stroke="white" opacity=".42" stroke-linecap="round" stroke-width="1.2" fill="none"/></g>`)}
        <circle r="15" fill="var(--bladeRoot)"/>
        <circle r="13.3" fill="url(#${id}metal)" stroke="var(--shellLight)" stroke-width="1.5"/>
        <circle r="9.8" fill="var(--cap)" stroke="var(--shellEdge)" stroke-width=".65"/>
        <circle r="6" fill="none" stroke="var(--shellEdge)" stroke-width=".6"/>
        <circle r="3" fill="var(--bladeEnd)"/>
      </g>
    </svg>`;
  }
  function cardMarkup(card,i){
    const {source,role,title}=card;
    const detail=[kindName[role],source.name,source.device].join(' · ');
    return `<article class="fanCard" data-source="${esc(source.id)}" data-role="${role}" data-state="${card.status}">
      <div class="fanTexture"></div>
      <div class="fanHeading">
        <span class="fanEmblem" title="${kindName[role]}">${icon(role==='other'?'fan':role,19)}</span>
        <button class="fanName" title="${esc(detail)} · 编辑标注" aria-label="${esc(title)}，编辑风扇标注" data-do="organizeFans" data-id="${i}">
          <span class="clip">${esc(title)}</span>${icon('edit',13)}
        </button>
        <span class="fanState"></span>
      </div>
      <div class="fanReadout">
        <div class="fanNumbers">
          <div class="rpmLine"><b class="fanRpm"></b><span>RPM</span></div>
          <span class="fanDuty"></span>
        </div>
        ${artwork(role,'rotor'+i)}
      </div>
      <svg class="fanTrace" role="img" viewBox="0 0 260 38" preserveAspectRatio="none">
        <title></title><g transform="translate(0 1)" pointer-events="none"></g>
      </svg>
      <div class="fanActions">
        <span class="fanMode clip"></span>
        ${card.control?`<button class="fanLink" data-do="port" data-id="${esc(card.control.id)}"
            aria-label="调节${esc(title)}" title="打开 ${esc(card.control.name)} · ${esc(card.control.device)}">调节 ${icon('right',14)}</button>`:
          `<button class="fanLink" data-do="organizeFans" data-id="${i}" aria-label="整理${esc(title)}">标注 ${icon('right',14)}</button>`}
      </div>
    </article>`;
  }
  function write(el, value){
    if(el.textContent!==value)el.textContent=value;
  }
  const markup=new WeakMap();
  function html(el,value){
    if(markup.get(el)===value)return;
    el.innerHTML=value;
    markup.set(el,value);
  }

  function bars(values,min,max,id){
    const width=260/60;
    const columns=values.map((value,i)=>{
      if(value==null)return '';
      const x=(60-values.length+i)*width+.55;
      const h=2+33*(value-min)/(max-min);
      return `<rect x="${x.toFixed(2)}" y="${(35-h).toFixed(2)}" width="3.25" height="${h.toFixed(2)}" rx="1.6"/>`;
    }).join('');
    return `<defs><linearGradient id="${id}" x2="0" y2="1">
      <stop stop-color="var(--trace)" stop-opacity=".95"/><stop offset="1" stop-color="var(--trace)" stop-opacity=".28"/>
    </linearGradient></defs><g fill="url(#${id})">${columns}</g>`;
  }

  function updateCard(el,card,i,unpaired){
    const {source,rpm,status,control,role,links}=card;
    const active=control && state.active[control.id];
    const seconds=control && state.boostSeconds[control.id];
    if(el.dataset.state!==status)el.dataset.state=status;
    const badge=el.querySelector('.fanState');
    write(badge,statusName[status]);
    badge.title=statusHint[status]||'检测到有效转速';
    write(el.querySelector('.fanRpm'),num(rpm));
    const duty=el.querySelector('.fanDuty');
    const part=typeName[role];
    const dutyLabel=control ? '占空比 '+pct(control.value) :
      links.length>1 ? '关联 '+links.length+' 路控制' : part;
    write(duty,dutyLabel);
    duty.title=control?`${part} · ${control.name} · 实际占空比 ${pct(control.value)}`:dutyLabel;

    const mode=el.querySelector('.fanMode');
    let description=unpaired.some(port=>port.device===source.device)?'未配对':'仅测速';
    if(links.length>1)description='共用转速读数';
    if(control) {
      description=!active?'未接管':active.hot?'高温保护 · 100%':
        seconds!=null?'临时全速 · '+duration(seconds):
        active.rule.mode==='fixed'?'固定 · '+pct(active.output):active.rule.profile+' · '+pct(active.output);
    }
    if(status==='offline')description='等待重新连接';
    write(mode,description);
    mode.title=control?control.name+' · '+description:source.device+' · '+description;
    mode.classList.toggle('active',!!active);
    mode.classList.toggle('hot',!!active?.hot);

    // Adjust playback rate without restarting or jumping the rotor on each poll.
    const wheel=el.querySelector('.fanWheel');
    wheel.style.animationPlayState=status==='running'?'running':'paused';
    if(rpm>0){
      const rate=clamp(rpm/2050,.14,1.55);
      const animation=wheel.getAnimations()[0];
      if(animation && Math.abs(animation.playbackRate-rate)>.012)animation.updatePlaybackRate(rate);
    }
    const trace=el.querySelector('.fanTrace');
    const line=trace.querySelector('g'), title=trace.querySelector('title');
    const values=card.tach?FanModel.series(samples,source):[];
    const valid=values.filter(v=>v!==null);
    if(!valid.length){
      write(title,'暂无有效转速读数');
      html(line,'');
      return;
    }
    const lo=Math.min(...valid),hi=Math.max(...valid);
    const pad=Math.max(45,(hi-lo)*.18);
    const min=Math.max(0,lo-pad);
    const max=hi+pad;
    const path=FanModel.sparse(values)?bars(values,min,max,'rpmFill'+i):plot(values,260,35,min,max,'var(--trace)','rpmFill'+i,60);
    html(line,path);
    write(title,`近 ${values.length} 秒 · 最低 ${num(lo)} RPM · 最高 ${num(hi)} RPM · 有效 ${valid.length} 秒`);
  }
  function portMarkup(p){
    return `<button data-do="port" data-id="${esc(p.id)}" title="${esc(p.device)} · 打开风扇控制">
      <span class="clip">${label(p)}</span><b></b></button>`;
  }
  function refresh(){
    const grid=$('fanGrid');
    if(!grid)return;
    const {cards,unpaired}=inventory();
    display=cards;
    const {running,zero,missing}=FanModel.summary(cards);
    const stats=cards.length?`<span class="fanCount">共 <b>${cards.length}</b> 路</span>
      <span class="fanSummary running">${running} 运转</span>
      <span class="fanSummary">${zero} 零转速</span>
      ${missing?`<span class="fanSummary unavailable">${missing} 无转速数据</span>`:''}`:'';
    html($('fanStats'),stats);
    const temperatures=FanModel.temperatures(sample.temperatures);
    const temps=temperatures.map(t=>`<span data-group="${t.group}" title="${esc(t.device)}">${icon(t.group,16)}${t.label} <b>${num(t.value)}°</b></span>`).join('');
    html($('fanTemps'),temps);
    $('organize').hidden=!cards.length;
    const topology=JSON.stringify([cards.map(c=>[c.role,c.title,c.source.id,c.source.device,c.control?.id,c.control?.name,c.links.length]),
      unpaired.map(p=>[p.id,p.device,p.name])]);
    if(lastLayout!==topology){
      lastLayout=topology;
      grid.className=cards.length<3?'fanGrid few':'fanGrid';
      grid.innerHTML=cards.length?cards.map(cardMarkup).join(''):
        `<section class="card empty fanEmpty">${icon('fan',44)}<h2>暂未检测到风扇</h2>
          <p>检查设备支持情况。部分主板需要以管理员身份运行。</p>
          <button data-do="scan" class="tone">重新扫描</button>
          <button data-do="nav" data-id="sensors">查看传感器</button></section>`;
      $('freeOutputs').innerHTML=unpaired.length?`<section class="loosePorts">
         <span title="这些接口没有配对的转速读数，百分比为硬件占空比。">未配对的控制接口</span>
         <div>${unpaired.map(portMarkup).join('')}</div>
      </section>`:'';
    }
    cards.forEach((card,i)=>updateCard(grid.children[i],card,i,unpaired));
    const buttons=$('freeOutputs').querySelectorAll('button');
    unpaired.forEach((p,i)=>{
      write(buttons[i].querySelector('b'),pct(p.value));
      buttons[i].classList.toggle('active',!!state.active[p.id]);
    });
    const hints=[];
    if(zero)hints.push('0 RPM 可能是停转或空接口。');
    if(cards.some(c=>c.role==='board'))hints.push('可在「整理风扇」标注主板接口。');
    html($('fanLegend'),cards.length?`<span>${icon('sensors',16)}转速趋势 · 近 60 秒</span><span>${hints.join('')}</span>`:'');
    document.querySelectorAll('dialog[open] .fanEntry[data-source]').forEach(row=>{
      const card=cards.find(c=>FanModel.key(c.source)===row.dataset.key);
      if(card)write(row.querySelector('.entryRpm'),num(card.rpm)+' RPM');
    });
  }

  function organize(index) {
    const rows=display.slice();
    if(!rows.length)return;
    const before=JSON.stringify([rows.map(c=>FanModel.key(c.source)),sample.ports.map(p=>FanModel.key(p))]);
    const fields=rows.map((c,i)=>{
      const f=c.source, id=FanModel.key(f);
      const note=prefs.fanLabels[id] || {};
      const entries=[['auto','自动 · '+(c.automatic==='board'?'未标注':kindName[c.automatic])],
        ['cpu','CPU 风扇'],['case','机箱风扇'],['gpu','显卡风扇'],['other','其他']];
      const name=typeof note.name==='string'?note.name:'';
      return `<div class="fanEntry" data-source="${esc(f.id)}" data-key="${esc(id)}" data-role="${c.role}">
        <div class="entryIdentity" title="${esc(f.device+' · '+f.id)}">
          <span class="fanEmblem">${icon(c.role==='other'?'fan':c.role,18)}</span>
          <div><strong class="clip">${label(f)}</strong><span class="entryRpm">${num(c.rpm)} RPM</span></div>
        </div>
        <select class="fanRole" aria-label="${label(f)} 位置" ${f.group==='gpu'?'disabled':''}>${options(entries,f.group==='gpu'?'gpu':note.role||'auto')}</select>
        <input class="fanAlias" aria-label="${label(f)} 显示名称" maxlength="24" type="text" autocomplete="off" placeholder="${label(f)}" value="${esc(name)}">
      </div>`;
    }).join('');
    const links=sample.ports.map((port,i)=>{
      const available=sample.fans.filter(f=>f.device===port.device);
      const previous=paired(port)?.id??prefs.pairs[port.id]??'';
      const choices=[['','未配对'],...available.map(f=>[f.id,f.name+' · '+num(f.value)+' RPM'])];
      if(previous&&!choices.some(([id])=>id===previous))choices.push([previous,'原配对 · '+(paired(port)?.name||'离线')]);
      return `<label><span class="clip" title="${esc(port.device)}">${label(port)} · ${esc(shortName(port))}</span>
          <select data-previous="${esc(previous)}" class="tachSelector" aria-label="${label(port)} 关联的转速传感器">${options(choices,previous)}</select></label>`;
    }).join('');
    const body=`<div id="fanOrganizer">
      <div class="fanEntryHead"><span>原始读数</span><span>风扇位置</span><span>显示名称 · 留空保留原名</span></div>
      ${fields}
      ${links?`<details class="fanBindings"><summary>关联转速与控制通道</summary>
        <p>按实际接线选择转速传感器。编号可能不同，接线不确定时保留原配对。</p>${links}</details>`:''}
      <div id="fanError" role="alert"></div>
    </div>`;
    confirmAction('整理风扇','一次标注所有风扇，只影响本机显示。',()=>{
      const fail=msg=>{write($('fanError'),msg);$('fanError').scrollIntoView({block:'nearest'});return false;};
      const now=JSON.stringify([display.map(c=>FanModel.key(c.source)),sample.ports.map(p=>FanModel.key(p))]);
      if(now!==before)return fail('设备已变化，请取消后重新整理。');
      const labels={...prefs.fanLabels}, pairs={...prefs.pairs};
      const inputs=document.querySelectorAll('#fanOrganizer .fanEntry');
      rows.forEach((c,i)=>{
        const id=FanModel.key(c.source);
        const name=inputs[i].querySelector('.fanAlias').value.trim();
        const role=c.source.group==='gpu'?'auto':inputs[i].querySelector('.fanRole').value;
        if(!name && role==='auto')delete labels[id];
        else labels[id]={name,role};
      });
      const selections=[...document.querySelectorAll('#fanOrganizer .tachSelector')];
      for(const [i,select] of selections.entries()){
        if(select.value===select.dataset.previous)continue;
        if(select.value && selections.some(other=>other!==select && other.value===select.value))
          return fail('该转速传感器已关联另一个接口，请先解除重复配对。');
        const port=sample.ports[i];
        if(select.value&&!sample.fans.some(f=>f.id===select.value&&f.device===port.device))
          return fail('所选转速传感器已离线，请重新选择。');
        pairs[port.id]=select.value;
      }
      const previous=prefs;
      prefs={...previous,fanLabels:labels,pairs};
      try {save();} catch {prefs=previous;return fail('本机存储不可用，标注尚未保存。');}
      refresh();
      toast('已保存风扇标注');
    },body,'保存标注');
    $('dialogBody').scrollTop=0;
    if(index!=null)document.querySelectorAll('#fanOrganizer .fanAlias')[+index]?.focus();
  }
  return { view, refresh, reset, receive, organize };
})();
