const test=require('node:test');
const assert=require('node:assert/strict');
const {publicContentIssues}=require('../scripts/public-content-policy');

test('rejects review logs, copied navigation and English editorial copy',()=>{
  assert(publicContentIssues('datasets',{coverage:'Ficha de descoberta: página conferida nesta revisão e exportação não testada.',limitations:'Consulte a fonte para saber mais.'}).length);
  assert(publicContentIssues('tools',{desc:'The tool provides data and search information for your online investigation with free access.'}).length);
  assert(publicContentIssues('tools',{desc:'Search fact-check results from the web about a person. Consulte a fonte original antes de publicar qualquer conclusão.'}).length);
  assert(publicContentIssues('opportunities',{summary:'Back to all fundings. Create account and log in to apply for this program.'}).length);
});

test('accepts direct, concrete and user-oriented text in Portuguese',()=>{
  assert.deepEqual(publicContentIssues('tools',{desc:'Consulta registros DNS de domínios e permite copiar a resposta em JSON. Os resultados técnicos devem ser confirmados com outras fontes.'}),[]);
  assert.deepEqual(publicContentIssues('datasets',{coverage:'Reúne registros municipais de contratos, fornecedores, valores e datas de pagamento na Bahia.',limitations:'A fonte não informa licença de reutilização nem frequência de atualização.'}),[]);
});
