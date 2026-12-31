'use strict';

// RPM sensors are the primary objects. A PWM control with a similar name or
// number does not establish a physical connection to a tachometer.
const FanModel = (() => {
  const roles = ['cpu','gpu','case','board','other'];
  const key = reading => JSON.stringify([reading.device, reading.id]);
  const speed = value => Number.isFinite(value) && value>=0 && value<=1000000 ? Math.round(value) : null;

  function detect(sensor,control) {
    if(sensor.group==='gpu')return 'gpu';
    const name=[sensor.name,control?.name].join(' ').replace(/[_#-]/g,' ');
    if(/pump|水泵|泵速/i.test(name))return 'other';
    if(sensor.group==='cpu'||/\b(cpu|processor)\s*\d*\s*(fan|opt|cooler|风扇|散热)|处理器/i.test(name))return 'cpu';
    if(/\b(gpu|vga)\s*\d*\s*(fan|cooler|风扇)|显卡风扇/i.test(name))return 'gpu';
    if(/\b(sys(?:tem)?|cha(?:ssis)?)\s*\d*\s*fan|\b(case|chassis)\b|机箱|机壳|系统风扇/i.test(name)) return 'case';
    return 'board';
  }

  // Retain the identity, never the previous RPM, across a transient dropout.
  // A new device on the same identifier replaces the old one. A scan clears this list.
  function track(previous,current) {
    const next=new Map(current.map(f=>[f.id,f]));
    const result=previous.map(f=>{
      const fresh=next.get(f.id);
      next.delete(f.id);
      return fresh || {...f,value:null,offline:true};
    });
    return result.concat([...next.values()]);
  }

  function makeCard(source, links, labels, tach) {
    const control=links.length===1?links[0]:null;
    const note=labels[key(source)] || {};
    const automatic=detect(source,control);
    const role=source.group==='gpu'||!roles.includes(note.role)?automatic:note.role;
    const rpm=tach&&!source.offline?speed(source.value):null;
    const status=source.offline?'offline':!tach?'unpaired':rpm===null?'unknown':rpm>0?'running':'zero';
    const alias=typeof note.name==='string'?note.name.trim().slice(0,40):'';
    return {source,role,automatic,title:alias||source.name,control,links,tach,rpm,status};
  }

  function inventory(sample,labels,match) {
    const linked=new Map(sample.fans.map(f=>[key(f),[]]));
    const devices=new Set(sample.fans.map(f=>f.device));
    const unpaired=[], controls=[];
    for(const port of sample.ports){
      const fan=match(port), targets=fan&&linked.get(key(fan));
      if(targets)targets.push(port);
      else if(devices.has(port.device))unpaired.push(port);
      else controls.push(makeCard(port,[port],labels,false));
    }
    const cards=sample.fans.map(f=>makeCard(f,linked.get(key(f)),labels,true)).concat(controls);
    cards.sort((a,b)=>roles.indexOf(a.role)-roles.indexOf(b.role));
    return {cards,unpaired};
  }

  function summary(cards) {
    const result={running:0,zero:0,missing:0};
    for(const card of cards) {
      if(card.status==='running')result.running++;
      else if(card.status==='zero')result.zero++;
      else result.missing++;
    }
    return result;
  }

  function series(history,source,span=60) {
    return history.slice(-span).map(s=>{
      const found=s?.fans.find(f=>f.id===source.id && f.device===source.device);
      return speed(found?.value);
    });
  }

  // A line needs adjacent samples. Use discrete bars when most observations
  // would otherwise be single dots, preserving empty time slots.
  function sparse(values) {
    let valid=0,adjacent=0;
    values.forEach((v,i)=>{
      if(v==null)return;
      valid++;
      if(i && values[i-1]!=null)adjacent++;
    });
    return valid>=3 && adjacent*2<valid;
  }

  function temperatures(sensors) {
    const readings=[];
    for(const group of ['cpu','gpu']){
      const entries = sensors.filter(s=>s.group===group);
      const devices=[...new Set(entries.map(s=>s.device))];
      const pattern = group==='cpu'?/package|core max|tctl/i:/gpu core|gpu temperature/i;
      devices.forEach((device,index)=>{
        const candidates = entries.filter(t=>t.device===device && t.value>0 && t.value<=125 && Number.isFinite(t.value));
        const preferred = candidates.filter(t=>pattern.test(t.name));
        const values = preferred.length ? preferred : candidates;
        readings.push({device,group,label:group.toUpperCase()+(devices.length>1?' '+(index+1):''),
          value:values.length?Math.round(Math.max(...values.map(t=>t.value))):null});
      });
    }
    return readings;
  }

  return {key,speed,detect,track,inventory,summary,series,sparse,temperatures};
})();
if (typeof module!=='undefined') module.exports=FanModel;
