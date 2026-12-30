'use strict';

// Pure selection and planning functions. The controller re-checks everything on a fresh sample.
const Modes = (() => {
  const profiles = {
    '静音':[30,32,40,56,76,100],
    '均衡':[32,38,50,66,85,100],
    '性能':[45,55,68,82,96,100]
  };
  const points = name => profiles[name].map((y,i) => ({ x:[25,40,55,65,75,85][i], y }));
  function select(ports, scope, gpu='', checked=[]) {
    return ports.filter(p => {
      switch(scope) {
        case 'all': return true;
        case 'gpu': return p.group==='gpu' && (!gpu || p.device===gpu);
        case 'board': return p.group==='board';
        case 'custom': return checked.includes(p.id);
        default: return false;
      }
    });
  }
  function tach(port,ports,fans) {
    if(port.group!=='gpu') return '';
    const sameCard = item => item.group==='gpu' && item.device===port.device;
    const readings = fans.filter(sameCard);
    return ports.filter(sameCard).length===1 && readings.length===1 ? readings[0].id : '';
  }
  function plan(ports, mode, percent) {
    const curve=Object.hasOwn(profiles,mode);
    if(!curve && !['auto','boost','full','fixed'].includes(mode)) throw new Error('未知模式');
    if(mode==='fixed' && (!Number.isInteger(percent)||percent<30||percent>100))
      throw new Error('请输入 30 到 100 之间的整数');
    return ports.map(({id,device,group}) => ({
      id, device,
      rule: mode==='auto' ? null : {
        mode:curve?'curve':'fixed', source:group==='gpu'?'device':'max',
        percent:curve?55:mode==='fixed'?percent:100,
        points:points(curve?mode:'均衡'), profile:curve?mode:'均衡', hysteresis:3
      }
    }));
  }
  function snapshot(ports,active) {
    return ports.map(({id,device}) => ({ id,device,rule:structuredClone(active[id]?.rule ?? null) }));
  }
  function canLoad(items,ports) {
    return Array.isArray(items) && !!items.length && items.every(item => item &&
      ports.some(p => p.id===item.id && p.device===item.device)) &&
      new Set(items.map(i=>i.id)).size===items.length;
  }
  function problem(ports,sample,pending) {
    if(!ports.length) return '未选择可用通道。';
    if(sample.blocked) return 'FanControl 正在运行。';
    if(pending) return '正在恢复硬件自动控制。';
    if(ports.some(p=>p.min<0||p.min>100||p.max!==100)) return '所选通道的调速范围不完整。';
    const valid=sample.temperatures.filter(t=>t.value>0&&t.value<=125);
    if(ports.some(p=>p.group==='board') && !valid.some(t=>t.group==='cpu'))
      return '缺少 CPU 温度，请以管理员身份启动或单选显卡。';
    if(ports.some(p=>p.group==='gpu' && !valid.some(t=>t.group==='gpu'&&t.device===p.device)))
      return '缺少对应显卡的温度，请排除该显卡后重试。';
    return '';
  }
  function current(ports,active,timers) {
    const modes=new Set(ports.map(p=>{
      if (timers[p.id]!=null) return 'boost';
      const r=active[p.id]?.rule;
      if (!r) return 'auto';
      if (r.mode==='fixed') return r.percent===100?'full':'fixed-'+r.percent;
      if (Object.hasOwn(profiles,r.profile) && r.hysteresis===3 &&
          r.source===(p.group==='gpu'?'device':'max') &&
          JSON.stringify(r.points)===JSON.stringify(points(r.profile))) return r.profile;
      return 'custom';
    }));
    return modes.size===1 ? [...modes][0] : 'mixed';
  }
  return { profiles, points, select, tach, plan, snapshot, canLoad, problem, current };
})();
if (typeof module !== 'undefined') module.exports=Modes;
