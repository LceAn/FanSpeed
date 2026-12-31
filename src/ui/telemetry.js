'use strict';

// A fixed-size timeline shared by the charts and the sensor review. Each slot
// is a second of the worker's monotonic clock, not one WebView message.
const Telemetry = (() => {
  class Timeline {
    samples=[];
    push(session, elapsed, sample, history=[]) {
      const sec=Math.floor(elapsed/1000);
      if(this.session!==session || this.second==null || sec<this.second) {
        this.samples=history.slice(-299);
        this.second=sec-1;
      }
      const steps=Math.min(300, sec-this.second);
      if(steps===0) this.samples.pop();
      else for(let i=1;i<steps;i++) this.samples.push(null);
      this.samples.push(sample);
      if(this.samples.length>300) this.samples.splice(0,this.samples.length-300);
      this.session=session;
      this.second=sec;
      return this.samples;
    }
  }

  function validValue(value,kind) {
    if(!Number.isFinite(value)) return false;
    if(kind==='temperatures') return value>=-273.15 && value<=500;
    return value>=0 && value<=(kind==='fans'?1000000:100);
  }

  // An identifier can be reused by a replacement device. Reordered readings
  // are matched by both device and sensor, and missing seconds stay missing.
  function summarize(frames,kind) {
    const current=frames.at(-1)[kind];
    const rows=current.map(item=>({
      group:['cpu','gpu','board'].includes(item.group)?item.group:'other',
      current:validValue(item.value,kind)?item.value:null,
      min:null, mean:null, max:null, valid:0
    }));
    const indices=new Map(current.map((s,i)=>[s.id,i]));
    for(const frame of frames) {
      if(!frame) continue;
      for(const {id,device,value} of frame[kind]) {
        const i=indices.get(id);
        if(i===undefined || device!==current[i].device || !validValue(value,kind)) continue;
        const row=rows[i];
        row.min=row.valid?Math.min(row.min,value):value;
        row.max=row.valid?Math.max(row.max,value):value;
        row.mean=(row.mean??0)+value;
        row.valid++;
      }
    }
    for(const row of rows) if(row.valid) row.mean=Math.max(row.min,Math.min(row.max,Math.round(row.mean*10/row.valid)/10));
    return rows;
  }

  function collect(samples,span,binding=()=>null) {
    const frames=samples.slice(-span);
    const last=frames.at(-1);
    const ports=summarize(frames,'ports');
    ports.forEach((port,i)=>{
      const pair=binding(last.ports[i]);
      const index=pair?.id ? last.fans.findIndex(f=>f.id===pair.id) : -1;
      port.tach=index<0?null:index+1;
      port.pairing=index<0 ? (pair?.id?'missing':'none') :
        ['manual','demo','auto'].includes(pair.via)?pair.via:'manual';
    });
    return {span,slots:frames.length,temperatures:summarize(frames,'temperatures'),
      fans:summarize(frames,'fans'),ports};
  }
  return {Timeline,collect};
})();
if(typeof module!=='undefined') module.exports=Telemetry;
