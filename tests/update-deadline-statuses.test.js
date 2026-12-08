'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {updateStatuses,validDate}=require('../scripts/update-deadline-statuses');
test('closes an opportunity only after its deadline in Bahia, preserving all other data',()=>{
 const records=[{id:'a',status:'aberta',deadline:'2026-12-07',deadlineStatus:'Horário de Brasília',summary:'texto',rules:'https://example.org'},{id:'b',status:'encerrada',deadline:'2026-12-07'},{id:'c',status:'aberta',deadline:null}];
 assert.deepEqual(updateStatuses(records,new Date('2026-12-08T02:59:00Z')).changed,[]);
 const r=updateStatuses(records,new Date('2026-12-08T03:01:00Z'));assert.deepEqual(r.changed,['a']);assert.equal(r.records[0].status,'encerrada');assert.equal(r.records[0].summary,'texto');assert.equal(records[0].status,'aberta');
});
test('honors explicit Pacific deadline at the date boundary',()=>{
 const r=[{id:'p',status:'aberta',deadline:'2026-12-07',deadlineStatus:'23h59 do Pacífico'}];
 assert.deepEqual(updateStatuses(r,new Date('2026-12-08T04:00:00Z')).changed,[]);
 assert.deepEqual(updateStatuses(r,new Date('2026-12-08T08:01:00Z')).changed,['p']);
});
test('never guesses a date or reopens a closed opportunity',()=>{
 assert.equal(validDate('2026-02-30'),false);
 const r=[{id:'invalid',status:'aberta',deadline:'2026-02-30'},{id:'missing',status:'aberta'},{id:'closed',status:'encerrada',deadline:'2099-12-31'}];
 assert.deepEqual(updateStatuses(r,new Date('2026-12-08T12:00:00Z')).changed,[]);
});

test('unknown time zone remains open until the date has ended worldwide',()=>{const r=[{id:'global',status:'aberta',deadline:'2026-12-07'}];assert.deepEqual(updateStatuses(r,new Date('2026-12-08T11:59:00Z')).changed,[]);assert.deepEqual(updateStatuses(r,new Date('2026-12-08T12:01:00Z')).changed,['global']);});
