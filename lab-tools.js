/* Bounded signal history and scenario-library validation; no network access. */
(function(root){
 'use strict';const model=typeof module!=='undefined'&&module.exports?require('./engine.js'):root.IOLab;
 const SIGNALS=[...model.INPUTS.map(s=>({...s,direction:'input'})),...model.OUTPUTS.map(s=>({...s,direction:'output'}))];
 class TraceRecorder{
  constructor(){this.reset();}reset(){this.samples=[];}
  capture(cell){const bits=SIGNALS.map(s=>(s.direction==='input'?cell.inputs:cell.outputs)[s.key]?1:0),sample={time:cell.time,state:cell.state,bits};const last=this.samples.at(-1);if(last&&last.time===sample.time&&last.state===sample.state&&last.bits.every((b,i)=>b===bits[i]))return;this.samples.push(sample);while(this.samples.length>1200||this.samples.length>1&&this.samples[1].time<cell.time-60000)this.samples.shift();}
  window(end,seconds){const start=Math.max(0,end-seconds*1000),previous=[...this.samples].reverse().find(s=>s.time<=start);return {start,end,samples:[...(previous?[{...previous,time:start}]:[]),...this.samples.filter(s=>s.time>start&&s.time<=end)]};}
  at(time){return [...this.samples].reverse().find(s=>s.time<=time)||this.samples[0]||null;}
 }
 function validateLibrary(data){if(data?.app!=='Virtual I/O scenarios'||data.version!==1||!Array.isArray(data.scenarios)||data.scenarios.length>50)throw new Error('Choose a Virtual I/O scenario library (up to 50 scenarios).');const scenarios=data.scenarios.map(model.normalizeScenario);if(scenarios.some(s=>!s.id)||new Set(scenarios.map(s=>s.id)).size!==scenarios.length)throw new Error('Scenario IDs are missing or duplicated.');return scenarios;}
 function mergeScenarios(current,incoming){const ids=new Set(current.map(s=>s.id)),fresh=incoming.filter(s=>!ids.has(s.id));if(current.length+fresh.length>50)throw new Error('The combined library exceeds 50 scenarios.');return {scenarios:[...current,...fresh],added:fresh.length,skipped:incoming.length-fresh.length};}
 const api={TraceRecorder,SIGNALS,validateLibrary,mergeScenarios};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.IOLabTools=api;
})(typeof window!=='undefined'?window:globalThis);
