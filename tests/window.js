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
    check(page==='modes','open directly in quick modes');
    const initial = state;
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
    for(const command of ['modes','gpu','home','curve','settings']) {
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
