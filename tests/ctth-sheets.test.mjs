import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {validateData,validateArchive,generator,CONCEPTS,lookup} from '../tools/ctth-sheets/model.js';

/* Two kinds of test live here.
 *
 * The machinery tests run always, against the invented packs in fixtures/. They
 * check what the page owns: dice, ranges, lookups, the generator's plumbing and
 * the validators.
 *
 * The transcription tests check a real table pack against the printed books —
 * that every roll has exactly one row, that the awkward overlapping ranges were
 * read the way we decided, that the presets kept their stat blocks. They need
 * the private pack, which is never committed and never published, so they are
 * skipped wherever it isn't present. Point CORIOLIS_DATA at the directory
 * holding it, or keep a coriolis-rpg clone beside this one, and they run.
 */
const samplePack=JSON.parse(readFileSync(new URL('fixtures/ctth-sheets-tables.sample.json',import.meta.url)));
const samplePresets=JSON.parse(readFileSync(new URL('fixtures/ctth-sheets-presets.sample.json',import.meta.url)));
const data=validateData(samplePack);

const dataDirs=[process.env.CORIOLIS_DATA,new URL('../../coriolis-rpg/Tools Data',import.meta.url).pathname].filter(Boolean);
function privateFile(name){
  for(const d of dataDirs){const p=join(d,name);if(existsSync(p))return p;}
  return null;
}
const realPackPath=privateFile('ctth-sheets-tables.private.json');
const realPresetsPath=privateFile('ctth-sheets-presets.private.json');
const noPack={skip:'no private table pack: set CORIOLIS_DATA to the directory holding ctth-sheets-tables.private.json'};
const noPresets={skip:'no private presets file: set CORIOLIS_DATA to the directory holding ctth-sheets-presets.private.json'};
const realPack=realPackPath?validateData(JSON.parse(readFileSync(realPackPath))):null;
const realPresets=realPresetsPath?JSON.parse(readFileSync(realPresetsPath)):null;

function fixedRandom(value,fn){const old=Math.random;Math.random=()=>value;try{return fn();}finally{Math.random=old;}}

function coversEveryRoll(pack,label){
 for(const [id,t] of Object.entries(pack.tables)){
  const values=t.dice==='D66'?Array.from({length:36},(_,i)=>(Math.floor(i/6)+1)*10+i%6+1):Array.from({length:t.dice==='D6'?6:11},(_,i)=>i+(t.dice==='D6'?1:2));
  for(const v of values)assert.equal(t.rows.filter(r=>v>=r.lo&&v<=r.hi).length,1,`${label} ${id}: ${v}`);
  assert.ok(lookup(t,-999));assert.ok(lookup(t,999));
 }
}

/* ---------- machinery ---------- */

test('every roll maps to exactly one row, and rolls off the ends clamp',()=>{
 coversEveryRoll(samplePack,'sample');
});

test('all seven group concepts generate at both dice extremes',()=>{
 for(const c of Object.keys(CONCEPTS))for(const random of [0,.999])fixedRandom(random,()=>{
  const m=generator(data).mission(c);
  assert.ok(m.name);assert.ok(m.employer);assert.ok(m.information.includes(CONCEPTS[c]));
  assert.match(m.reward,/birr/);
  if(random===0)assert.equal(m.complications,'None');
  else{assert.equal(m.complications.split('\n').length,3);assert.equal(m.reward.split('\n').length,3);}
 });
});

test('each world kind generates its own fields at both dice extremes',()=>{
 for(const random of [0,.999])fixedRandom(random,()=>{
  const g=generator(data);
  const planet=g.world('Planet');
  for(const f of ['atmosphere','temperature','geosphere','population','spaceport'])assert.ok(planet[f],`planet ${f} at ${random}`);
  const gas=g.world('Gas giant');
  assert.ok(gas.population);assert.ok(gas.other);
  const belt=g.world('Asteroid belt');
  assert.ok(belt.population);assert.ok(!('atmosphere' in belt),'a belt has no atmosphere');
 });
});

test('the generator refuses an incomplete pack rather than inventing a row',()=>{
 const thin=structuredClone(samplePack);delete thin.tables['w.size'];
 assert.throws(()=>generator(validateData(thin)).world('Planet'),/Missing table: w\.size/);
});

test('invalid imports reject overlaps and unsafe keys before use',()=>{
 const bad=structuredClone(samplePack);bad.tables['w.size'].rows[1].lo=2;assert.throws(()=>validateData(bad),/Overlapping/);
 assert.throws(()=>validateData({format:samplePack.format,tables:{constructor:{rows:[{lo:1,hi:6,n:'test'}]}}}),/Invalid table ID/);
 assert.throws(()=>validateArchive({format:'coriolis-sheets-backup/1',sheets:[{type:'constructor'}]}),/invalid sheet/);
});

test('the fill-in template is a skeleton, not a table pack',()=>{
 const template=JSON.parse(readFileSync(new URL('../tools/ctth-data/ctth-data-template.json',import.meta.url)));
 // It has to declare a format the tools accept, or nobody could import it.
 assert.equal(template.format,'mission-board-data/1');
 assert.equal(Object.keys(template.tables).length,50);

 // Nothing has been typed in yet, so validateData keeps only mission.type: an
 // unfilled table is "not supplied", not a table of empty results. mission.type
 // survives because it is the generator's own arithmetic, shipped filled in —
 // and it has to survive, or no mission could ever be generated.
 assert.deepEqual(Object.keys(validateData(template).tables),['mission.type']);

 // It keeps its five machinery fields, and nothing else in the file has words.
 for(const row of template.tables['mission.type'].rows)assert.equal(row.d.split('|').length,5);
 for(const [id,t] of Object.entries(template.tables)){
  if(id==='mission.type')continue;
  assert.ok(t.rows.every(r=>r.n===''&&(r.d==null||r.d==='')),`${id} should be blank in the template`);
 }

 // w.factionCount keeps its counts, which are machinery, and is still unsupplied.
 assert.ok(template.tables['w.factionCount'].rows.every(r=>r.count!=null&&r.n===''));
});

test('filling in one table of the template supplies that table and no other',()=>{
 const template=JSON.parse(readFileSync(new URL('../tools/ctth-data/ctth-data-template.json',import.meta.url)));
 const filled=structuredClone(template);
 filled.tables['w.hook'].rows.forEach((r,i)=>{r.n=`Invented hook ${i+1}`;});
 const data=validateData(filled);
 assert.deepEqual(Object.keys(data.tables).sort(),['mission.type','w.hook']);
 assert.equal(data.tables['w.hook'].rows.length,template.tables['w.hook'].rows.length);
 // And the generator says which table is missing rather than rolling a blank.
 assert.throws(()=>generator(data).world('Planet'),/Missing table: w\./);
});

test('a presets file is accepted by shape, not by its contents',()=>{
 assert.equal(samplePresets.format,'coriolis-sheets-presets/1');
 for(const p of [...samplePresets.npcs,...samplePresets.ships]){assert.ok(p.label);assert.ok(p.values);}
 for(const s of samplePresets.ships)assert.ok(Array.isArray(s.tables.modules));
});

/* ---------- transcription, against the private pack ---------- */

test('the real pack has exactly one row for every possible unmodified roll',realPack?{}:noPack,()=>{
 coversEveryRoll(realPack,'real');
});

test('source interpretations remain unambiguous at overlapping printed ranges',realPack?{}:noPack,()=>{
 assert.equal(lookup(realPack.tables['location.explorers'],63).n,'Spaceship');
 assert.match(lookup(realPack.tables['location.explorers'],64).n,/wonders/);
 assert.equal(lookup(realPack.tables['reward.traders'],63).n,'Extra debt cancellation');
 assert.equal(lookup(realPack.tables['reward.traders'],64).n,'Artifact');
});

test('the real pack generates the printed reward figures at both extremes',realPack?{}:noPack,()=>{
 const g=()=>generator(realPack);
 fixedRandom(0,()=>assert.match(g().mission('agents').reward,/1000 birr/));
 fixedRandom(.999,()=>assert.match(g().mission('agents').reward,/34000 birr/));
});

test('the real pack applies the printed small-world, gas giant and belt rules',realPack?{}:noPack,()=>{
 fixedRandom(0,()=>{const w=generator(realPack).world('Planet');assert.match(w.atmosphere,/Toxic/);assert.match(w.population,/Uninhabited/);assert.match(w.spaceport,/Primitive/);});
 fixedRandom(.999,()=>{const w=generator(realPack).world('Planet');assert.match(w.temperature,/Burning/);assert.match(w.geosphere,/Earth-like/);});
 fixedRandom(.999,()=>{const w=generator(realPack).world('Gas giant');assert.match(w.other,/18 moons/);assert.match(w.population,/few thousand/);});
 fixedRandom(0,()=>{const w=generator(realPack).world('Asteroid belt');assert.match(w.population,/Uninhabited/);assert.ok(!('atmosphere' in w));});
});

test('NPC and ship presets retain their supplied baseline stats',realPresets?{}:noPresets,()=>{
 assert.equal(realPresets.npcs.length,11);assert.equal(realPresets.ships.length,17);
 const soldier=realPresets.npcs.find(x=>x.label==='Soldier').values;assert.equal(soldier.agility,5);assert.match(soldier.skills,/Ranged combat 3/);
 const scarab=realPresets.ships[0];assert.equal(scarab.values.hull,6);assert.equal(scarab.values.energy,5);assert.equal(scarab.tables.modules.length,10);
 const destroyer=realPresets.ships.find(x=>x.label==='Destroyer');assert.equal(destroyer.values.armour,8);assert.equal(destroyer.tables.modules.filter(x=>x.name==='Accelerator cannon').length,2);
});
