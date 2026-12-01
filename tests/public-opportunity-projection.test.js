const test=require('node:test'),assert=require('node:assert/strict');
const {projectPublicOpportunities}=require('../scripts/public-opportunity-projection');
test('projects only changed opportunities and strips private profile fields',()=>{
 const source=[
  {id:'existing',title:'Corrected name',org:'Official organizer',fit:5,eligibility:'parcial',summary:'Public summary'},
  {id:'new',title:'New approved call',org:'Official organization',fit:2,eligibility:'elegível'}
 ];
 const current=[{id:'existing',title:'Old name',org:'Wrong name',fit:1,eligibility:'restrita'},{id:'remove-me',title:'Duplicate alias'}];
 const result=projectPublicOpportunities(source,current,['existing','new'],['remove-me']);
 assert.deepEqual(result,[
  {id:'existing',title:'Corrected name',org:'Official organizer',summary:'Public summary'},
  {id:'new',title:'New approved call',org:'Official organization'}
 ]);
 assert.equal(Object.hasOwn(result[0],'fit'),false);
 assert.equal(Object.hasOwn(result[0],'eligibility'),false);
});
test('rejects a changed record missing from the internal source catalog',()=>{
 assert.throws(()=>projectPublicOpportunities([],[],['missing']),/missing from source catalog/);
});
