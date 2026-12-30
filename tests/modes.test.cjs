const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/ui/modes.js');

const ports = [
  { id:'board0', group:'board', device:'Motherboard', min:35, max:100 },
  { id:'board1', group:'board', device:'Motherboard', min:30, max:100 },
  { id:'fan0', group:'gpu', device:'GPU A', min:35, max:100 },
  { id:'fan1', group:'gpu', device:'GPU A', min:0, max:100 },
  { id:'fan2', group:'gpu', device:'GPU B', min:0, max:100 }
];
const temperatures = [
  { group:'cpu', value:50 }, {group:'gpu',device:'GPU A',value:43},
  {group:'gpu',device:'GPU B',value:62}
];
const sample = {ports, temperatures};
const ids = a => a.map(x => x.id);

test('select every exposed control, board only, all GPUs, or just one card', () => {
  assert.deepEqual(M.select(ports,'all'), ports);
  assert.deepEqual(ids(M.select(ports,'board')), ['board0','board1']);
  assert.deepEqual(ids(M.select(ports,'gpu')), ['fan0','fan1','fan2']);
  assert.deepEqual(ids(M.select(ports,'gpu','GPU A')), ['fan0','fan1']);
  assert.deepEqual(M.select(ports,'gpu','missing'), []);
  assert.deepEqual(M.select(ports,'unknown'), []);
});
test('custom selection can exclude a pump, duplicate or offline channel', () => {
  assert.deepEqual(ids(M.select(ports,'custom','',['fan1','board1','fan1','gone'])), ['board1','fan1']);
  assert.deepEqual(M.select(ports,'custom','',[]), []);
});
test('infer a tachometer only for one unambiguous GPU channel on that card', () => {
  const fans = [
    {id:'rpmA',group:'gpu',device:'GPU A'}, {id:'rpmB',group:'gpu',device:'GPU B'},
    {id:'rpmM',group:'board',device:'Motherboard'}
  ];
  assert.equal(M.tach(ports[4],ports,fans),'rpmB');
  assert.equal(M.tach(ports[2],ports,fans),'');
  assert.equal(M.tach(ports[4],ports,fans.concat({...fans[1],id:'rpmB2'})),'');
  assert.equal(M.tach(ports[0],[ports[0]],fans),'');
  assert.equal(M.tach(ports[4],ports,[]),'');
});
test('full speed and timed boost request 100%, automatic mode releases only targets', () => {
  for(const mode of ['full','boost']){
    const changes=M.plan(ports,mode);
    assert.equal(changes.length,5);
    assert.ok(changes.every(c => c.rule.percent===100 && c.rule.mode==='fixed'));
  }
  assert.ok(M.plan(ports,'auto').every(c => c.rule===null));
});
test('all three presets produce separate editable six-point curves with per-device guards', () => {
  for (const name of ['静音','均衡','性能']) {
    const rows=M.plan(ports,name);
    assert.equal(rows[0].rule.source,'max');
    assert.equal(rows[2].rule.source,'device');
    assert.equal(rows[0].rule.points.length,6);
    assert.equal(rows[0].rule.points.at(-1).y,100);
    rows[0].rule.points[0].y=99;
    assert.notEqual(rows[1].rule.points[0].y,99);
  }
});
test('fixed speed retains precise percentage and rejects invalid input', () => {
  assert.ok(M.plan(ports,'fixed',72).every(c => c.rule.percent===72));
  for(const value of [null,NaN,0,20,73.5,101]) assert.throws(()=>M.plan(ports,'fixed',value));
  assert.throws(()=>M.plan(ports,'unknown'));
});
test('mixed snapshot includes auto channels and survives later edits', () => {
  const active={board0:{rule:M.plan(ports,'均衡')[0].rule}, fan0:{rule:M.plan(ports,'fixed',75)[2].rule}};
  const draft=M.snapshot(ports,active);
  active.board0.rule.points[0].y=95;
  assert.notEqual(draft[0].rule.points[0].y,95);
  assert.equal(draft[1].rule,null);
  assert.equal(draft[2].rule.percent,75);
  assert.equal(M.canLoad(draft,ports),true);
  assert.equal(M.canLoad(draft,ports.slice(1)),false);
  assert.equal(M.canLoad(draft,[{...ports[0],device:'swapped'},...ports.slice(1)]),false);
  assert.equal(M.canLoad([],ports),false);
  assert.equal(M.canLoad([draft[0],draft[0]],ports),false);
});
test('disabled state respects missing local sensor, range, conflict and pending recovery', () => {
  assert.equal(M.problem(ports,sample,0),'');
  assert.match(M.problem([],sample,0),/通道/);
  assert.match(M.problem(ports,{...sample,blocked:true},0),/FanControl/);
  assert.match(M.problem(ports,sample,1),/恢复/);
  assert.match(M.problem([{...ports[0],max:90}],sample,0),/范围/);
  assert.match(M.problem(ports,{temperatures:temperatures.slice(1)},0),/CPU/);
  assert.match(M.problem(ports,{temperatures:temperatures.slice(0,2)},0),/显卡/);
  assert.equal(M.problem(ports.slice(2),{temperatures:temperatures.slice(1)},0),'');
});
test('report mixed states and avoid marking a custom curve as a built-in preset', () => {
  const state = Object.fromEntries(M.plan(ports,'均衡').map(x=>[x.id,{rule:x.rule}]));
  assert.equal(M.current(ports,state,{}),'均衡');
  state.fan1.rule.points[2].y++;
  assert.equal(M.current(ports,state,{}),'mixed');
  assert.equal(M.current(ports,{},{}),'auto');
  assert.equal(M.current(ports,{},{board0:45}),'mixed');
  assert.equal(M.current(ports.slice(0,1),{},{board0:45}),'boost');
});
