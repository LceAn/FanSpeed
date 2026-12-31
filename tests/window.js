// Runs inside the installed WebView2 against the isolated --capture device.
(async () => {
  const steps = [];
  try {
    const find = selector => {
      const el = document.querySelector(selector);
      if (!el) throw Error('missing ' + selector);
      return el;
    };
    const check = (ok, name) => {
      if (!ok) throw Error(name);
      steps.push(name);
    };
    const act = (action,id) => find('[data-do="'+action+'"]'+(id==null?'':'[data-id="'+id+'"]'));
    const click = (action,id) => {
      const button = act(action,id);
      if(button.disabled) throw Error('disabled '+action+' '+id);
      button.click();
    };
    const waitFor = async (condition,name) => {
      for(let t=0;t<150;t++){
        if(condition()){steps.push(name);return;}
        await new Promise(r=>setTimeout(r,20));
      }
      throw Error('timeout '+name);
    };
    const apply = async (action,id,checkState) => {
      click(action,id);
      check(document.querySelector('dialog').open,'one confirmation for '+action);
      click('confirm');
      await waitFor(()=>checkState()&&!quick.busy,'applied '+action+' '+(id??''));
    };
    check(state.demo && state.capture && !count(),'isolated demo at startup');
    check(page==='fans','open directly in the all-fan overview');
    const initial = state;
    const all = selector => [...document.querySelectorAll(selector)];
    const cards = () => all('.fanCard');
    const card = id => find('.fanCard[data-source="'+id+'"]');
    check(cards().length === sample.fans.length,'each tachometer is visible at the same time');
    check(['cpu','gpu','case'].every(role=>find('.fanCard[data-role="'+role+'"] .fanWheel')),'three fan families');
    check(!document.getElementById('heroFan'),'no single-sensor selector on overview');
    check(cards().every(c=>c.querySelector('.fanTrace')&&c.querySelector('.fanRpm')),'readings and trend on every card');
    check(cards().every(c=>c.querySelector('.fanTrace[role=img] title')?.textContent.includes('RPM')),'accessible trend range on every card');
    check(card('f5').querySelector('.fanMode').textContent==='仅测速','tachometer without a controller is labelled explicitly');
    check(find('#fanLegend').textContent.includes('60 秒'),'timeline is expressed in seconds');
    const afterGap={...initial,elapsedMs:initial.elapsedMs+4000};
    update(afterGap);
    check(samples.slice(-4,-1).every(s=>s===null) && card('f0').querySelectorAll('.fanTrace path[stroke]').length===2,'trend never bridges a missing second');
    const thinHistory=[initial.sample,null,initial.sample,null,initial.sample,null];
    update({...initial,session:22,history:thinHistory});
    check(card('f0').querySelectorAll('.fanTrace rect').length===4 && card('f5').querySelectorAll('.fanTrace rect').length===4,'sparse samples only draw observed seconds, including zeros');
    update(initial);
    check(!card('f0').querySelector('.fanTrace rect') && !!card('f0').querySelector('.fanTrace path[stroke]'),'normal sensor cadence restores line charts');
    for(const fan of cards()){
      const rotor=fan.querySelector('.fanWheel'), spin=rotor.getAnimations()[0];
      if(!spin || fan.dataset.state!=='running')continue;
      const center=rect=>[rect.left+rect.width/2,rect.top+rect.height/2];
      const frame=center(rotor.ownerSVGElement.getBoundingClientRect());
      spin.pause();
      for(const t of [0,250,520,760]){
        spin.currentTime=t;
        const hub=center(rotor.querySelector('circle:last-child').getBoundingClientRect());
        check(Math.hypot(hub[0]-frame[0],hub[1]-frame[1])<1,'rotor stays centered at '+t+'ms');
      }
      spin.play();
    }
    const altered=(list)=>({...initial,sample:{...initial.sample,fans:list}});
    const changed=initial.sample.fans.map((f,i)=>({...f,value:i===0?0:i===1?null:1900}));
    const wheel=card('f0').querySelector('.fanWheel');
    act('organizeFans').focus();
    update(altered(changed));
    check(card('f0').dataset.state==='zero' && card('f0').querySelector('.fanRpm').textContent==='0','zero is explicit');
    check(card('f1').dataset.state==='unknown' && card('f1').querySelector('.fanRpm').textContent==='—','missing telemetry stays missing');
    check(getComputedStyle(wheel).animationPlayState==='paused','idle fan stays still');
    check(document.activeElement===act('organizeFans') && wheel===card('f0').querySelector('.fanWheel'),'live update keeps focus and animation nodes');
    update(altered(changed.slice(1)));
    check(card('f0').dataset.state==='offline' && card('f0').querySelector('.fanRpm').textContent==='—','disconnected fan never shows last speed');
    update(initial);
    check(card('f0').dataset.state==='running' && card('f0').querySelector('.fanRpm').textContent!=='0','reconnected fan is live');
    click('organizeFans');
    check(all('.fanEntry').length===sample.fans.length,'all fan labels editable in one place');
    find('.fanEntry[data-source="f1"] .fanAlias').value='包围 <img src=x>';
    find('.fanEntry[data-source="f1"] .fanRole').value='cpu';
    update(initial);
    click('cancel');
    check(card('f1').dataset.role==='case','cancel leaves original classification');
    click('organizeFans');
    find('.fanEntry[data-source="f1"] .fanAlias').value='包围 <img src=x>';
    find('.fanEntry[data-source="f1"] .fanRole').value='cpu';
    click('confirm');
    check(card('f1').dataset.role==='cpu' && card('f1').textContent.includes('<img src=x>') && !card('f1').querySelector('img'),'role and safe display name');
    check(count()===0 && sample.fans[1].name==='机箱前置','label changes never write');
    click('organizeFans');
    find('.fanEntry[data-source="f1"] .fanAlias').value='';
    find('.fanEntry[data-source="f1"] .fanRole').value='auto';
    click('confirm');
    check(card('f1').dataset.role==='case' && card('f1').textContent.includes('机箱前置'),'clear override');
    card('f2').querySelector('[data-do=port]').click();
    check(page==='curve' && selected==='p2','jump to the matching controller');
    click('nav','fans');
    const unpaired = {...initial,sample:{...sample,ports:[]}};
    update(unpaired);
    check(cards().length===sample.fans.length && !document.querySelector('.fanCard [data-do=port]'),'read-only cards without control');
    const boards = Array.from({length:5},(_,i)=>({id:'sensor'+i,device:'Board',name:'Fan #'+(i+1),group:'board',value:i<2?1400+i*30:0}));
    const gpu = {id:'sensor-gpu',device:'Graphics',name:'GPU',group:'gpu',value:723};
    const ports = boards.concat(gpu).map((s,i)=>({...s,id:'out'+i,min:0,max:100,value:i===1?61:100}));
    const realShape = {...initial,demo:false,session:2,history:[],sample:{...initial.sample,fans:boards.concat(gpu),ports,
      temperatures:[...initial.sample.temperatures,{id:'cpu2',device:'second CPU',name:'CPU Package',group:'cpu',value:46}]}};
    // Cover a dual-socket board using anonymous sensor labels and no pairing.
    // The fixture only runs inside the isolated capture backend.
    window.testBoardLayout=()=>{
      const history=Array.from({length:59},(_,i)=>i%2?{...realShape.sample,fans:realShape.sample.fans.map((f,j)=>
        ({...f,value:f.value?Math.round(f.value+Math.sin(i*.24+j)*19+Math.cos(i*.41)*11):0}))}:null);
      update({...realShape,session:'test'+innerWidth,history});
      go('fans');
      return cards().length===6 && all('#freeOutputs button').length===5;
    };
    window.testWideValues=()=>{
      const fans=realShape.sample.fans.map((f,i)=>({...f,name:'Very long fan name 机箱风扇 '+i,value:i===1?null:12805}));
      update({...realShape,sample:{...realShape.sample,fans}});
      return cards().length===6 && find('.fanRpm').textContent==='12,805' && card('sensor1').dataset.state==='unknown';
    };
    window.checkFanLayout=()=>{
      const grid=find('#fanGrid').getBoundingClientRect();
      const visible=find('#scroll').getBoundingClientRect();
      return cards().every(c=>{
        const rpm=c.querySelector('.rpmLine').getBoundingClientRect();
        const rotor=c.querySelector('.fanDevice').getBoundingClientRect();
        const last=c.querySelector('.rpmLine span').getBoundingClientRect();
        const status=c.querySelector('.fanState').getBoundingClientRect();
        const frame=c.getBoundingClientRect();
        return last.right<=rotor.left+5 && rpm.left>=grid.left && frame.bottom<=visible.bottom &&
          status.right<=frame.right && c.scrollWidth<=c.clientWidth+1;
      }) && grid.right<=visible.right && $('scroll').scrollWidth<=$('scroll').clientWidth+1;
    };
    update(realShape);
    check(cards().length===6 && all('#freeOutputs button').length===5,'unpaired controls have their own row, no duplicate sensors');
    check(all('.fanCard[data-role=board]').length===5 && card('sensor0').querySelector('.fanName').textContent.trim()==='Fan #1','generic names remain unassigned');
    check(card('sensor0').querySelector('.fanMode').textContent==='未配对' && find('#fanLegend').textContent.includes('0 RPM'),'unassigned, zero and read-only stay distinct');
    check(card('sensor-gpu').querySelector('[data-do=port]').dataset.id==='out5','one-to-one GPU pairing');
    check(find('#fanTemps').textContent.includes('CPU 2'),'both processor temperatures visible');
    click('organizeFans');
    const assigned=all('.tachSelector');
    assigned[0].value=assigned[1].value='sensor0';
    click('confirm');
    check(find('dialog').open && find('#fanError').textContent.length>0,'prevent duplicate manual bindings');
    assigned[0].value='';
    click('confirm');
    check(card('sensor0').querySelector('.fanDuty').textContent.includes('61%') && !count(),'reversed control number paired without a write');
    click('organizeFans');
    all('.tachSelector')[1].value='';
    click('confirm');
    check(!card('sensor0').querySelector('[data-do=port]'),'remove a manual link');
    update({...initial,sample:{...initial.sample,fans:[],ports:[]}});
    check(!!find('.fanEmpty [data-do=scan]'),'empty overview with rescan');
    update(initial);
    click('nav','settings');
    click('startup','modes');
    check(prefs.startPage==='modes'&&!count(),'choose the previous startup page without writing');
    click('startup','fans');
    click('nav','modes');
    const noPorts = {...initial, sample:{...sample,ports:[],fans:[]}};
    update(noPorts);
    update(noPorts);
    check(find('#content').textContent.includes('暂无可调节'),'keep empty state on subsequent samples');
    update(initial);
    click('nav','sensors');
    click('group','control');
    check(find('#sensorRows').innerText.includes('C1') && find('#sensorRows').innerText.includes('R1'),'independent channel and tach codes');
    const aligned=()=>{
      const cols=[...document.querySelectorAll('.readings thead th')].map(el=>el.getBoundingClientRect());
      const values=[...document.querySelectorAll('.readings tbody tr:first-child > *')].map(el=>el.getBoundingClientRect());
      return cols.length===6 && values.length===6 && values.every((cell,i)=>
        Math.abs(cell.right-cols[i].right)<1 && Math.abs(cell.top-values[0].top)<1);
    };
    check(aligned(),'headers align with all six sensor value columns');
    find('#gapsOnly').click();
    check(find('#sensorRows').innerText.includes('读数完整'),'filter sensors without gaps');
    find('#gapsOnly').click();
    const span=find('#sensorSpan');
    span.value='300';
    span.dispatchEvent(new Event('change',{bubbles:true}));
    update(initial);
    check(span===find('#sensorSpan') && span.value==='300','telemetry tick preserves controls');
    click('sensorReport');
    const preview=find('#dialogBody').innerText;
    check(find('#dialogBody').scrollHeight<=find('#dialogBody').clientHeight+1,'a single scroll area in preview');
    check(!preview.includes(sample.ports[0].device) && preview.includes('C1') && preview.includes('R1'),'redacted preview');
    update(initial);
    check(find('#dialogBody').innerText===preview,'preview remains frozen');
    click('cancel');
    check(!count() && !document.querySelector('dialog').open,'cancel keeps hardware untouched');
    click('sensorReport');
    click('confirm');
    await waitFor(()=>find('#toast').textContent.includes('已保存脱敏采样报告'),'native save with isolated capture path');
    check(!count(),'report causes no fan action');
    sensorGroup='temp';
    sensorSpan=60;
    check(!!act('nav','modes'),'shortcut destination');
    click('nav','modes');
    check(sample.ports.filter(p=>p.group==='gpu').length>=2,'multi-fan GPU');
    click('preset','full');
    click('cancel');
    check(!count(),'cancel leaves every output alone');
    await apply('preset','full',()=>count()===sample.ports.length && Object.values(state.active).every(a=>a.output===100));
    check(sample.ports.every(p=>p.value===100),'demo readback reflects applied commands');
    click('nav','curve');
    check(find('#fixed').value==='100','open the editor with the active group rule');
    click('nav','modes');
    click('scope','gpu');
    check(find('.gpuHint').textContent.includes('通道'),'explain exposed GPU channels');
    const speed=find('#groupSpeed');
    speed.value='72';
    speed.dispatchEvent(new Event('input',{bubbles:true}));
    check(Object.values(state.active).every(a=>a.output===100),'drag does not write');
    await apply('groupFixed',null,()=>sample.ports.every(p=>state.active[p.id]?.output===(p.group==='gpu'?72:100)));
    click('saveScene');
    const input=find('#sceneName');
    input.value='Test <game>';
    click('confirm');
    check(prefs.scenes.length===1 && !document.querySelector('game'),'save scene without HTML injection');
    click('preset','auto');
    await waitFor(()=>count()===sample.ports.filter(p=>p.group==='board').length && !quick.busy,'restore card only');
    await apply('loadScene','0',()=>count()===sample.ports.length && state.active.p3?.output===72);
    click('scope','gpu');
    await apply('preset','boost',()=>Object.keys(state.boostSeconds).length===2);
    click('endBoost');
    await waitFor(()=>state.active.p3?.output===72 && !quick.busy,'restore prior per-card rules');
    click('scope','all');
    click('preset','auto');
    await waitFor(()=>count()===0 && !quick.busy,'release all channels');
    click('deleteScene','0');
    click('confirm');
    check(!prefs.scenes.length,'delete saved scene');
    click('scope','custom');
    const checks=[...document.querySelectorAll('[data-channel]')];
    check(checks.length===sample.ports.length,'custom picker');
    for(const box of checks) if(box.checked)box.click();
    check(find('#confirm').disabled,'empty selection cannot be applied');
    for(const box of checks) if(box.checked!==(box.dataset.channel==='p1'))box.click();
    click('confirm');
    await apply('preset','均衡',()=>count()===1&&state.active.p1?.rule.profile==='均衡');
    click('preset','auto');
    await waitFor(()=>count()===0&&!quick.busy,'custom release');
    click('nav','curve');
    changePoint(2,'y',54);
    click('nav','modes');
    click('scope','all');
    await apply('preset','性能',()=>count()===sample.ports.length);
    click('nav','curve');
    check(draft.points[2].y===54,'keep an unsaved custom curve when changing modes');
    click('apply');
    await waitFor(()=>state.active[selected]?.rule.points[2]?.y===54,'individual editor still works');
    send('reset');
    await waitFor(()=>count()===0,'reset');
    for(const command of ['fans','modes','gpu','home','curve','settings']) {
      update({shortcut:command});
      check(page===(command==='gpu'?'modes':command),'desktop shortcut to '+command);
    }
    for(const command of ['full','boost']) {
      update({shortcut:command});
      check(document.querySelector('dialog').open && !count(),'desktop shortcut must wait for confirmation');
      click('cancel');
    }
    check(count()===0 && !quick.busy,'no writes from navigation');
    click('scope','board');
    await apply('preset','均衡',()=>count()===3);
    click('scope','gpu');
    click('setSpeed','75');
    await apply('groupFixed',null,()=>count()===5);
    click('saveScene');
    find('#sceneName').value='游戏散热';
    click('confirm');
    click('renameScene','0');
    find('#sceneName').value='游戏 · 显卡 75%';
    click('confirm');
    check(prefs.scenes[0].name==='游戏 · 显卡 75%','rename existing scene');
    click('scope','all');
    click('preset','auto');
    await waitFor(()=>count()===0&&!quick.busy,'final release');
    await apply('loadScene','0',()=>count()===5 && state.active.p0?.rule.profile==='均衡' && state.active.p3?.output===75);
    check(sample.ports.every(p=>p.value===state.active[p.id].output),'saved group demo feedback');
    quick.speed=75;
    quick.checked=[];
    quick.scope='all';
    clearTimeout(toastTimer);
    $('toast').textContent='';
    window.fanSmoke='PASS '+steps.length+' WebView2 assertions';
  } catch(error) {
    window.fanSmoke='FAIL '+error.message+' after '+steps.join(', ');
  }
})();
