const assert=require('node:assert/strict');
const {decodeReferencePack}=require('../scanner/reference-packs.js');
function pack(ids,n=350){
 const header=Buffer.from([84,67,71,82,1,0,ids.length&255,ids.length>>8]);
 return Buffer.concat([header,...ids.map((id,i)=>{
  const name=Buffer.from(id);
  const bytes=Buffer.alloc(3+name.length+36*n,i%256);
  bytes[0]=name.length;bytes.writeUInt16LE(n,1);name.copy(bytes,3);
  for(let j=0;j<n;j++){
   bytes.writeUInt16LE(i+j,3+name.length+j*4);
   bytes.writeUInt16LE(2*i+j,5+name.length+j*4);
  }
  return bytes;
 })]);
}
const ids=Array.from({length:110},(_,i)=>'S12a-'+i);
const data=pack(ids);
const rows=decodeReferencePack(data);
assert.deepEqual(Object.keys(rows),ids);
for(const i of [109,0,51]){
 const id=ids[i];
 assert.equal(typeof Object.getOwnPropertyDescriptor(rows,id).get,'function');
 const ref=rows[id];
 assert.equal(ref,rows[id]);
 assert.equal(ref.bytes.length,350*32);
 assert(ref.bytes.every(x=>x===i));
 for(let j=0;j<350;j++)assert.deepEqual(ref.points[j],{x:(i+j)/16,y:(2*i+j)/16});
}
assert.equal(typeof Object.getOwnPropertyDescriptor(rows,ids[2]).get,'function');
for(const invalid of [data.subarray(0,-1),Buffer.concat([data,Buffer.alloc(1)]),pack(['x','x']),pack(['__proto__']),pack(['']),Buffer.alloc(9)])assert.throws(()=>decodeReferencePack(invalid));
console.log('Reference pack integrity, deferred rows and 1050 point pairs OK');
