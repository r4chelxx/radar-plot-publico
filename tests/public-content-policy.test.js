const test=require('node:test');
const assert=require('node:assert/strict');
const {publicContentIssues}=require('../scripts/public-content-policy');

test('rejects review logs and copied navigation but permits other source languages',()=>{
  assert(publicContentIssues('datasets',{coverage:'Ficha de descoberta: página conferida nesta revisão e exportação não testada.',limitations:'Consulte a fonte para saber mais.'}).length);
  assert.deepEqual(publicContentIssues('tools',{desc:'The tool provides data and search information for your online investigation with free access. It lets reporters review records and export results.'}),[]);
  assert.deepEqual(publicContentIssues('tools',{desc:'Search fact-check results from the web about a person. Consulte a fonte original antes de publicar qualquer conclusão.'}),[]);
  assert.deepEqual(publicContentIssues('opportunities',{summary:'The fellowship supports journalists developing an independent reporting project. Applicants receive mentorship and a stipend during the program.'}),[]);
  assert(publicContentIssues('opportunities',{summary:'Back to all fundings. Create account and log in to apply for this program.'}).length);
  assert(publicContentIssues('opportunities',{summary:'Facebook X LinkedIn WhatsApp Telegram Share via Email Print A bolsa permite participar de uma conferência de jornalismo investigativo e de seus cursos.'}).length);
  assert(publicContentIssues('tools',{desc:'Procurando por SpiderFoot online? Acesse nossas ferramentas grátis agora e descubra novas informações em poucos segundos.'}).length);
});

test('accepts direct, concrete and user-oriented text in Portuguese',()=>{
  assert.deepEqual(publicContentIssues('tools',{desc:'Consulta registros DNS de domínios e permite copiar a resposta em JSON. Os resultados técnicos devem ser confirmados com outras fontes.'}),[]);
  assert.deepEqual(publicContentIssues('datasets',{coverage:'Reúne registros municipais de contratos, fornecedores, valores e datas de pagamento na Bahia.',limitations:'A fonte não informa licença de reutilização nem frequência de atualização.'}),[]);
});
