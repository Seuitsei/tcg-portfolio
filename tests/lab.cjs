const assert=require('node:assert/strict');
const fs=require('node:fs');
const s=fs.readFileSync(require.resolve('../scanner/lab.js'),'utf8');
const score=Function(s.slice(s.indexOf('function score('),s.indexOf('function line('))+';return score')();
for(const [mode,kind,ids,key] of [
 [0,'reject',[],'ok'],[0,'strong',['A'],'wrong'],[0,'candidates',['A'],'uncertain'],
 [1,'strong',['A'],'ok'],[1,'candidates',['A'],'ok'],[1,'reject',[],'miss'],
 [2,'strong',['B'],'wrong'],[3,'candidates',['B','A'],'miss'],[4,'strong',[],'wrong']
])assert.equal(score(mode,'A',{kind,candidates:ids.map(id=>({id}))})[0],key);
console.log('Lab verdicts OK');
