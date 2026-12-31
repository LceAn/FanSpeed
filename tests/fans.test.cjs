const {test} = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/ui/fan-model.js');

const board = 'Board · /board/0', gpu = 'Graphics · /gpu/0';
const reading = (id,name,value,device=board,group='board') => ({id,name,value,device,group});
const f1=reading('t0','Fan #1',1602), f2=reading('t1','Fan #2',0);
const gfx=reading('t2','GPU Fan',1347,gpu,'gpu');
const p1=reading('c0','Fan #1',100), p2=reading('c1','Fan #2',60);
const vga=reading('c2','GPU Fan',75,gpu,'gpu');
const device={fans:[f1,f2,gfx],ports:[p1,p2,vga]};
const byId=(inventory,id)=>inventory.cards.find(c=>c.source.id===id);

test('only explicit hardware labels identify CPU, GPU, chassis and auxiliary devices',()=>{
  const expected = {
    'CPU_FAN1':'cpu', 'CPU OPT':'cpu', 'Processor Fan':'cpu', 'CPU 2 风扇':'cpu',
    'GPU_FAN2':'gpu', '显卡风扇 1':'gpu', 'VGAPUMP':'other',
    '机箱前置':'case', 'System Fan #3':'case', 'CHA_FAN2':'case', 'SYS FAN':'case',
    'Case Rear':'case', 'CHASSIS_FAN':'case','CPU PUMP':'other','水泵':'other',
    'Fan #1':'board','Fan #2':'board','AUXFAN':'board','Other':'board'
  };
  for(const [name,role] of Object.entries(expected)) assert.equal(F.detect({...f1,name}),role,name);
  assert.equal(F.detect({...gfx,name:'Fan #1'}),'gpu');
  assert.equal(F.detect({...f1,group:'cpu'}),'cpu');
  assert.equal(F.detect(f1,p2),'board');
  assert.equal(F.detect(f1,{...p2,name:'CPU_FAN'}),'cpu');
});
test('one card per tachometer, no auto-pairing by index, unmatched outputs stay visible separately',()=>{
  const v=F.inventory(device,{},p=>p===vga?gfx:null);
  assert.equal(v.cards.length,3);
  assert.deepEqual(v.unpaired.map(p=>p.id),['c0','c1']);
  assert.equal(byId(v,'t0').title,'Fan #1');
  assert.equal(byId(v,'t1').role,'board');
  assert.equal(byId(v,'t0').control,null);
  assert.equal(byId(v,'t2').control.id,'c2');
  assert.deepEqual(F.summary(v.cards),{running:2,zero:1,missing:0});
});
test('swapped ports use explicit assignments, shared tachometers never duplicate a fan',()=>{
  const crossed=F.inventory(device,{},p=>p===p1?f2:p===p2?f1:gfx);
  assert.equal(byId(crossed,'t0').control.value,60);
  const shared=F.inventory(device,{},p=>p===vga?gfx:f1);
  assert.equal(shared.cards.length,3);
  assert.equal(byId(shared,'t0').links.length,2);
  assert.equal(byId(shared,'t0').control,null);
  assert.equal(byId(shared,'t1').status,'zero');
});
test('unknown, invalid, zero, stopped and running readings are not interchangeable',()=>{
  for(const value of [undefined,null,'0',NaN,-1,Infinity,1000001]) assert.equal(F.speed(value),null);
  assert.equal(F.speed(0),0);
  assert.equal(F.speed(1200.6),1201);
  const state=F.inventory({fans:[{...f1,value:null},f2],ports:[]},{},()=>null);
  assert.deepEqual(F.summary(state.cards),{running:0,zero:1,missing:1});
  assert.equal(byId(state,'t0').status,'unknown');
  assert.equal(byId(state,'t1').rpm,0);
});
test('a device without tachometers still has a control card, never a manufactured RPM',()=>{
  const state=F.inventory({fans:[gfx],ports:[p1,vga]},{},p=>p===vga?gfx:null);
  assert.equal(byId(state,'c0').rpm,null);
  assert.equal(byId(state,'c0').status,'unpaired');
  assert.equal(byId(state,'c0').control,p1);
  assert.equal(state.unpaired.length,0);
  assert.deepEqual(F.inventory({fans:[],ports:[]},{},()=>null),{cards:[],unpaired:[]});
});
test('display preferences are identity-bound and never rename or reassign hardware',()=>{
  const info={[F.key(f1)]:{name:'前置 1',role:'case'},[F.key(f2)]:{role:'cpu'},[F.key(gfx)]:{role:'cpu'}};
  const v=F.inventory(device,info,()=>null);
  assert.equal(byId(v,'t0').title,'前置 1');
  assert.equal(byId(v,'t0').role,'case');
  assert.equal(byId(v,'t1').title,'Fan #2');
  assert.equal(byId(v,'t1').role,'cpu');
  assert.equal(byId(v,'t2').role,'gpu');
  assert.equal(f1.name,'Fan #1');
  const swapped={fans:[{...f1,device:'replacement'}],ports:[]};
  assert.equal(byId(F.inventory(swapped,info,()=>null),'t0').role,'board');
  assert.equal(byId(F.inventory(swapped,info,()=>null),'t0').title,'Fan #1');
  assert.equal(byId(F.inventory(device,{[F.key(f1)]:{role:'bad',name:123}},()=>null),'t0').title,'Fan #1');
});
test('a missing sensor stays offline until it reappears or is replaced',()=>{
  const missing=F.track([f1,f2],[f2]);
  assert.equal(missing.length,2);
  const card=byId(F.inventory({fans:missing,ports:[]},{},()=>null),'t0');
  assert.equal(card.status,'offline');
  assert.equal(card.rpm,null);
  assert.equal(F.track(missing,[f1,f2]).filter(x=>x.offline).length,0);
  assert.equal(F.track(missing,[{...f1,device:'new board'},f2]).length,2);
  assert.equal(F.track([],[]).length,0);
});
test('individual RPM history has gaps, never carries readings across devices and respects the window',()=>{
  const samples=[[f1,f2],[f2],[{...f1,device:'other'}],[{...f1,value:0}],[{...f1,value:1001.1}]].map(fans=>({fans}));
  assert.deepEqual(F.series([samples[0],null,null,samples[4]],f1),[1602,null,null,1001]);
  assert.deepEqual(F.series(samples,f1),[1602,null,null,0,1001]);
  assert.deepEqual(F.series(samples,f1,3),[null,0,1001]);
  assert.deepEqual(F.series(samples,f2),[0,0,null,null,null]);
});
test('sparse hardware samples switch to bars while isolated gaps leave the line style intact',()=>{
  assert.equal(F.sparse([1100]),false);
  assert.equal(F.sparse([0,null,0,null,0,null,0]),true);
  assert.equal(F.sparse([null,null,null]),false);
  assert.equal(F.sparse([1400,1398,1392,null,null,1432,1408]),false);
  assert.equal(F.sparse([1200,null,1290,null,null,1210,1203,null,1204]),true);
});
test('separate temperatures for two CPUs and multiple graphics cards prefer package and core sensors',()=>{
  const temp=(id,name,value,device,group='cpu')=>reading(id,name,value,device,group);
  const temps=[temp('1','CPU Package',55,'Xeon · /0'),temp('2','Core #1',68,'Xeon · /0'),
    temp('3','CPU Package',51,'Xeon · /1'),temp('4','GPU Core',61,gpu,'gpu'),temp('5','GPU Hot Spot',75,gpu,'gpu'),
    temp('6','GPU Temperature',null,'GPU B','gpu'),temp('7','Package',120,'other','board')];
  assert.deepEqual(F.temperatures(temps).map(t=>[t.label,t.value]),[['CPU 1',55],['CPU 2',51],['GPU 1',61],['GPU 2',null]]);
  assert.deepEqual(F.temperatures([]),[]);
});
