// Testes de desenvolvimento, opcionais. Não são necessários para abrir o site.
// Execute com Node.js: node tests/sprint2.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { webcrypto } = require('node:crypto');

function ambiente() {
  const elementos = new Map();
  function elemento() {
    return {
      value: '', textContent: '', hidden: false, checked: false, dataset: {},
      children: [], handlers: {}, attributes: {},
      classList: { add() {}, remove() {}, toggle() {} },
      setAttribute(chave, valor) { this.attributes[chave] = valor; },
      removeAttribute(chave) { delete this.attributes[chave]; },
      addEventListener(tipo, acao) { this.handlers[tipo] = acao; },
      append(...filhos) { this.children.push(...filhos); },
      replaceChildren() { this.children = []; },
      focus() {}, reset() {}, close() {}, showModal() {}
    };
  }
  function obter(id) {
    if (!elementos.has(id)) elementos.set(id, elemento());
    return elementos.get(id);
  }
  const contexto = vm.createContext({
    document: { querySelector: obter, querySelectorAll: () => [], getElementById: id => obter('#' + id), createElement: elemento, addEventListener() {} },
    window: { addEventListener() {}, scrollTo() {} },
    location: { hash: '#inicio' }, crypto: webcrypto, setTimeout: () => 1, clearTimeout() {}
  });
  for (const arquivo of ['js/main.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8'), contexto);
  }
  function executar(codigo) { return vm.runInContext(codigo, contexto); }
  function acionar(id, tipo = 'submit') {
    const alvo = obter('#' + id);
    alvo.handlers[tipo].call(alvo, { preventDefault() {} });
  }
  executar(`usuarios.unshift(
    {nome:'Cliente Um',email:'um@example.com',cpf:'52998224725',telefone:'11987654321',nascimento:'1990-01-01',senha:'Inicial!1'},
    {nome:'Cliente Dois',email:'dois@example.com',cpf:'11144477735',telefone:'11987654322',nascimento:'1991-01-01',senha:'Inicial!2'}
  );`);
  return { obter, executar, acionar, contexto };
}

test('conta demonstrativa permite login e volta aos dados iniciais ao reabrir', () => {
  const a = ambiente();
  a.obter('#login-email').value = 'clienteteste@gmail.com';
  a.obter('#login-password').value = 'Teste12@';
  a.acionar('login-form');
  assert.equal(a.executar('usuarioLogado.email'), 'clienteteste@gmail.com');
  a.executar("usuarioLogado.senha = 'Alterada!1';");
  const b = ambiente();
  b.obter('#login-email').value = 'clienteteste@gmail.com';
  b.obter('#login-password').value = 'Teste12@';
  b.acionar('login-form');
  assert.equal(b.executar('usuarioLogado.nome'), 'Cliente Teste');
});

test('recuperação rejeita código incorreto/expirado, limita tentativas e altera só a conta verificada', () => {
  const a = ambiente();
  a.obter('#recovery-email').value = 'ausente@example.com';
  a.acionar('recovery-email-form');
  assert.equal(a.executar('recuperacao'), null);
  a.obter('#recovery-email').value = 'UM@example.com';
  a.acionar('recovery-email-form');
  const codigo = a.executar('recuperacao.codigo');
  a.obter('#recovery-code').value = codigo === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) a.acionar('recovery-code-form');
  a.obter('#recovery-code').value = codigo;
  a.acionar('recovery-code-form');
  assert.equal(a.executar('recuperacao.verificado'), false);
  a.acionar('resend-code', 'click');
  a.executar('recuperacao.validade = Date.now() - 1');
  a.obter('#recovery-code').value = a.executar('recuperacao.codigo');
  a.acionar('recovery-code-form');
  assert.equal(a.executar('recuperacao.verificado'), false);
  a.acionar('resend-code', 'click');
  a.obter('#recovery-code').value = a.executar('recuperacao.codigo');
  a.acionar('recovery-code-form');
  assert.equal(a.executar('recuperacao.verificado'), true);
  a.obter('#recovery-password').value = 'NovaSenha!1';
  a.obter('#recovery-confirm').value = 'Diferente!1';
  a.acionar('recovery-password-form');
  assert.equal(a.executar('usuarios[0].senha'), 'Inicial!1');
  a.obter('#recovery-confirm').value = 'NovaSenha!1';
  a.acionar('recovery-password-form');
  assert.equal(a.executar('usuarios[0].senha'), 'NovaSenha!1');
  assert.equal(a.executar('usuarios[1].senha'), 'Inicial!2');
  assert.equal(a.executar('recuperacao'), null);
  a.obter('#recovery-password').value = 'OutraSenha!1';
  a.obter('#recovery-confirm').value = 'OutraSenha!1';
  a.acionar('recovery-password-form');
  assert.equal(a.executar('usuarios[0].senha'), 'NovaSenha!1');
});

test('perfil preserva CPF/e-mail, valida idade e exige senha atual para alterá-la', () => {
  const a = ambiente();
  a.executar('usuarioLogado = usuarios[0]; preencherPerfil();');
  a.obter('#profile-name').value = 'Nome Atualizado';
  a.obter('#profile-phone').value = '(11) 98888-7777';
  a.obter('#profile-email').value = 'adulterado@example.com';
  a.obter('#profile-cpf').value = '11144477735';
  a.obter('#profile-birth').value = '2020-01-01';
  a.acionar('profile-form');
  assert.equal(a.executar('usuarioLogado.nome'), 'Cliente Um');
  a.obter('#profile-birth').value = '1990-01-01';
  a.acionar('profile-form');
  assert.equal(a.executar('usuarioLogado.nome'), 'Nome Atualizado');
  assert.equal(a.executar('usuarioLogado.email'), 'um@example.com');
  assert.equal(a.executar('usuarioLogado.cpf'), '52998224725');
  a.obter('#profile-current-password').value = 'Errada!';
  a.obter('#profile-new-password').value = 'NovaSenha!1';
  a.obter('#profile-confirm-password').value = 'NovaSenha!1';
  a.acionar('profile-password-form');
  assert.equal(a.executar('usuarioLogado.senha'), 'Inicial!1');
  a.obter('#profile-current-password').value = 'Inicial!1';
  a.acionar('profile-password-form');
  assert.equal(a.executar('usuarioLogado.senha'), 'NovaSenha!1');
});

test('agenda conta dias inclusivos e rejeita datas inválidas, passadas, invertidas e sobrepostas', () => {
  const a = ambiente();
  assert.equal(a.executar("quantidadeDias('2026-12-31','2027-01-02')"), 3);
  assert.equal(a.executar("quantidadeDias('2028-02-29','2028-02-29')"), 1);
  assert.equal(a.executar("lerData('2026-02-30')"), null);
  assert.ok(a.executar("erroPeriodo('2000-01-01','2000-01-02')"));
  assert.ok(a.executar("erroPeriodo('2099-01-01','2099-01-02')"));
  assert.ok(a.executar("erroPeriodo('2028-01-03','2028-01-02')"));
  assert.ok(a.executar('erroPeriodo(diasExemplo[0],diasExemplo[1])'));
  const cruzado = a.executar(`(() => {
    const inicio = lerData(diasExemplo[0]); inicio.setDate(inicio.getDate() - 1);
    const fim = lerData(diasExemplo[1]); fim.setDate(fim.getDate() + 1);
    return erroPeriodo(dataISO(inicio),dataISO(fim));
  })()`);
  assert.ok(cruzado);
});

test('pedido nasce pendente, não duplica, isola clientes e libera datas ao cancelar', () => {
  const a = ambiente();
  a.executar(`usuarioLogado = usuarios[0];
    const diaTeste = new Date(hojeAgenda); diaTeste.setDate(diaTeste.getDate()+1);
    while (diaOcupado(dataISO(diaTeste))) diaTeste.setDate(diaTeste.getDate()+1);
    rascunhoAluguel = {inicio:dataISO(diaTeste),fim:dataISO(diaTeste),preco:calcularPreco(dataISO(diaTeste),dataISO(diaTeste)),detalhes:{
      nome:usuarioLogado.nome,email:usuarioLogado.email,telefone:usuarioLogado.telefone,
      pessoas:10,tipo:'Encontro em família',observacoes:'Teste'
    }};`);
  a.obter('#rental-acknowledgement').checked = true;
  a.acionar('review-form');
  a.acionar('review-form');
  assert.equal(a.executar('alugueis.length'), 1);
  assert.equal(a.executar('alugueis[0].status'), 'pendente');
  a.executar('configuracaoAluguel.diariaCentavos = 70000;');
  assert.equal(a.executar('alugueis[0].preco.diariaCentavos'), 50000);
  assert.equal(a.executar('alugueis[0].preco.totalCentavos'), 50000);
  assert.ok(a.executar('erroPeriodo(alugueis[0].inicio,alugueis[0].fim)'));
  a.executar('usuarioLogado = usuarios[1];');
  assert.equal(a.executar('meusAlugueis().length'), 0);
  assert.equal(a.executar("meuAluguel('RS-0001')"), undefined);
  a.executar("cancelamentoSelecionado = 'RS-0001';");
  a.acionar('confirm-cancellation', 'click');
  assert.equal(a.executar('alugueis[0].status'), 'pendente');
  a.executar("usuarioLogado = usuarios[0]; cancelamentoSelecionado = 'RS-0001';");
  a.acionar('confirm-cancellation', 'click');
  assert.equal(a.executar('alugueis[0].status'), 'cancelada');
  assert.equal(a.executar('erroPeriodo(alugueis[0].inicio,alugueis[0].fim)'), '');
});

test('preço aparece antes do envio e calcula o total incluindo os dois dias limites', () => {
  const a = ambiente();
  assert.equal(a.executar("calcularPreco('2026-12-31','2027-01-02').totalCentavos"), 150000);
  const hoje = a.executar('dataISO(hojeAgenda)');
  a.obter('#rental-start').value = hoje;
  a.obter('#rental-end').value = hoje;
  a.executar('atualizarSelecao();');
  assert.match(a.obter('#dates-price').textContent, /Total:/);
  a.acionar('dates-form');
  assert.equal(a.executar('rascunhoAluguel.preco.totalCentavos'), 50000);
  a.executar('configuracaoAluguel.diariaCentavos = 60000;');
  assert.equal(a.executar('rascunhoAluguel.preco.totalCentavos'), 50000);
  assert.equal(a.executar("calcularPreco('2026-12-31','2027-01-02').totalCentavos"), 180000);
});

test('rotas privadas exigem login e revisão exige seleção prévia', () => {
  const a = ambiente();
  a.executar("location.hash = '#perfil'; mostrarTela();");
  assert.equal(a.contexto.location.hash, '#login');
  a.executar("usuarioLogado=usuarios[0]; location.hash='#aluguel-revisao'; mostrarTela();");
  assert.equal(a.contexto.location.hash, '#disponibilidade');
  for (const tamanho of [7,8,30,31]) {
    assert.equal(a.executar("senhaValida('Aa!' + 'x'.repeat(" + (tamanho - 3) + "))"), tamanho >= 8 && tamanho <= 30);
  }
});

test('aluguéis são uma aba privada do perfil e links antigos continuam funcionando', () => {
  const a = ambiente();
  a.executar("location.hash = '#perfil/alugueis'; mostrarTela();");
  assert.equal(a.contexto.location.hash, '#login');
  assert.equal(a.executar('retornoLogin'), 'perfil/alugueis');
  a.executar("usuarioLogado = usuarios[0]; location.hash = '#perfil/alugueis'; mostrarTela();");
  assert.equal(a.obter('#profile-data').hidden, true);
  assert.equal(a.obter('#profile-rentals').hidden, false);
  assert.equal(a.obter('#profile-rentals-link').attributes['aria-current'], 'page');
  a.executar("location.hash = '#perfil'; mostrarTela();");
  assert.equal(a.obter('#profile-data').hidden, false);
  assert.equal(a.obter('#profile-rentals').hidden, true);
  assert.equal(a.obter('#profile-data-link').attributes['aria-current'], 'page');
  a.executar("location.hash = '#historico'; mostrarTela();");
  assert.equal(a.contexto.location.hash, '#perfil/alugueis');
});

test('admin restringe acesso e aprova ou recusa preservando preço e notificando só o titular', () => {
  const a = ambiente();
  a.executar("location.hash = '#admin'; mostrarTela();");
  assert.equal(a.contexto.location.hash, '#login');
  a.executar("usuarioLogado=usuarios[0]; location.hash='#admin-pedidos'; mostrarTela();");
  assert.equal(a.contexto.location.hash, '#perfil');
  a.executar(`const testeDia = dataISO(hojeAgenda);
    alugueis.push({id:'TESTE',inicio:testeDia,fim:testeDia,status:'pendente',preco:calcularPreco(testeDia,testeDia),
    detalhes:{nome:usuarios[0].nome,email:usuarios[0].email,telefone:usuarios[0].telefone,pessoas:5,tipo:'Família',observacoes:''}});`);
  assert.ok(a.executar("decidirPedido('TESTE','aprovada','')"));
  assert.ok(a.executar("adicionarBloqueio(dataISO(hojeAgenda),dataISO(hojeAgenda),'Fechado')"));
  a.executar("usuarioLogado=usuarios.find(u=>u.papel==='admin');");
  assert.ok(a.executar("decidirPedido('TESTE','recusada','   ')"));
  assert.equal(a.executar("decidirPedido('TESTE','aprovada','Bem-vindo!')"), '');
  assert.equal(a.executar('alugueis[0].status'), 'aprovada');
  assert.equal(a.executar('notificacoes.length'), 1);
  assert.equal(a.executar('notificacoes[0].email'), 'um@example.com');
  assert.ok(a.executar("decidirPedido('TESTE','recusada','Outro motivo')"));
  a.obter('#admin-daily-price').value='650.25';
  a.acionar('admin-price-form');
  assert.equal(a.executar('configuracaoAluguel.diariaCentavos'),65025);
  assert.equal(a.executar('alugueis[0].preco.totalCentavos'),50000);
  a.executar('usuarioLogado=usuarios[1]; renderizarNotificacoes();');
  assert.equal(a.obter('#notifications-list').children.length,1);
  assert.equal(a.obter('#notifications-list').children[0].textContent,'Você ainda não tem notificações.');
  a.executar("usuarioLogado=usuarios.find(u=>u.papel==='admin'); alugueis[0].status='pendente';");
  assert.equal(a.executar("decidirPedido('TESTE','recusada','Capacidade insuficiente')"),'');
  assert.equal(a.executar('diaOcupado(dataISO(hojeAgenda))'),false);
});

test('agenda administrativa valida bloqueios e diária e não sobrepõe pedidos', () => {
  const a=ambiente();
  a.executar("usuarioLogado=usuarios.find(u=>u.papel==='admin');");
  for (const valor of ['0','-1','abc','1.234','1000001']) {
    a.obter('#admin-daily-price').value=valor;
    a.acionar('admin-price-form');
    assert.equal(a.executar('configuracaoAluguel.diariaCentavos'),50000);
  }
  assert.equal(a.executar("adicionarBloqueio(dataISO(hojeAgenda),dataISO(hojeAgenda),'Manutenção')"),'');
  assert.equal(a.executar('diaOcupado(dataISO(hojeAgenda))'),true);
  assert.ok(a.executar("adicionarBloqueio(dataISO(hojeAgenda),dataISO(hojeAgenda),'Duplicado')"));
  a.executar('renderizarAgendaAdmin();');
  a.obter('#admin-blocks').children[0].children[1].handlers.click();
  assert.equal(a.executar('diaOcupado(dataISO(hojeAgenda))'),false);
  a.executar(`alugueis.push({id:'CONFLITO',inicio:dataISO(hojeAgenda),fim:dataISO(hojeAgenda),status:'pendente'});`);
  assert.ok(a.executar("adicionarBloqueio(dataISO(hojeAgenda),dataISO(hojeAgenda),'Manutenção')"));
  a.executar("bloqueiosAgenda.push({inicio:dataISO(hojeAgenda),fim:dataISO(hojeAgenda),motivo:'Conflito'});");
  assert.ok(a.executar("decidirPedido('CONFLITO','aprovada','')"));
  a.executar('usuarioLogado=usuarios[0];');
  a.obter('#admin-daily-price').value='700';
  a.acionar('admin-price-form');
  assert.equal(a.executar('configuracaoAluguel.diariaCentavos'),50000);
});

test('limpeza bloqueia um dia antes/depois, permite dia compartilhado e acompanha cancelamento', () => {
  const a = ambiente();
  a.executar(`diasExemplo.length=0;
    const inicioLimpeza=dataISO(new Date(hojeAgenda.getFullYear(),hojeAgenda.getMonth()+1,1,12));
    alugueis.push({id:'A',inicio:inicioLimpeza,fim:deslocarDia(inicioLimpeza,2),status:'pendente'});`);
  assert.equal(a.executar("motivoOcupacao(deslocarDia(inicioLimpeza,-1))"),'Limpeza');
  assert.equal(a.executar("motivoOcupacao(deslocarDia(inicioLimpeza,3))"),'Limpeza');
  assert.ok(a.executar("erroPeriodo(deslocarDia(inicioLimpeza,-1),deslocarDia(inicioLimpeza,-1))"));
  assert.ok(a.executar("erroPeriodo(deslocarDia(inicioLimpeza,3),deslocarDia(inicioLimpeza,3))"));
  assert.equal(a.executar("erroPeriodo(deslocarDia(inicioLimpeza,4),deslocarDia(inicioLimpeza,4))"),'');
  a.executar("alugueis.push({id:'B',inicio:deslocarDia(inicioLimpeza,4),fim:deslocarDia(inicioLimpeza,4),status:'aprovada'}); alugueis[0].status='cancelada';");
  assert.equal(a.executar("motivoOcupacao(deslocarDia(inicioLimpeza,3))"),'Limpeza');
  assert.equal(a.executar("diaOcupado(deslocarDia(inicioLimpeza,-1))"),false);
  a.executar("alugueis[1].status='recusada';");
  assert.equal(a.executar("diaOcupado(deslocarDia(inicioLimpeza,3))"),false);
  assert.equal(a.executar("deslocarDia('2027-01-01',-1)"),'2026-12-31');
  assert.equal(a.executar("deslocarDia('2028-03-01',-1)"),'2028-02-29');
});

test('aprovação rejeita conflito com limpeza de outro pedido e ignora a própria limpeza', () => {
  const a=ambiente();
  a.executar(`usuarioLogado=usuarios.find(u=>u.papel==='admin'); diasExemplo.length=0;
    const primeiro=dataISO(new Date(hojeAgenda.getFullYear(),hojeAgenda.getMonth()+1,5,12));
    alugueis.push({id:'A',inicio:primeiro,fim:primeiro,status:'aprovada'},
      {id:'B',inicio:deslocarDia(primeiro,1),fim:deslocarDia(primeiro,1),status:'pendente',detalhes:{email:'um@example.com'}});`);
  assert.ok(a.executar("decidirPedido('B','aprovada','')"));
  a.executar("alugueis[1].inicio=deslocarDia(primeiro,2); alugueis[1].fim=deslocarDia(primeiro,2);");
  assert.equal(a.executar("decidirPedido('B','aprovada','')"),'');
});

test('preços respeitam data específica > feriado > fim de semana > padrão e somam por dia', () => {
  const a=ambiente();
  a.executar('configuracaoAluguel.fimSemanaCentavos=70000; configuracaoAluguel.feriadoCentavos=90000;');
  assert.equal(a.executar("precoDoDia('2026-11-13').centavos"),50000);
  assert.equal(a.executar("precoDoDia('2026-11-14').centavos"),70000);
  assert.equal(a.executar("precoDoDia('2026-11-15').centavos"),90000);
  assert.equal(a.executar("calcularPreco('2026-11-13','2026-11-15').totalCentavos"),210000);
  assert.equal(a.executar("calcularPreco('2026-11-13','2026-11-15').diariaCentavos"),null);
  a.executar("configuracaoAluguel.datas['2026-11-15']=100001; const cotacaoSalva=calcularPreco('2026-11-13','2026-11-15');");
  assert.equal(a.executar('cotacaoSalva.totalCentavos'),220001);
  assert.equal(a.executar('cotacaoSalva.dias.length'),3);
  a.executar("configuracaoAluguel.datas['2026-11-15']=80000; configuracaoAluguel.diariaCentavos=10000;");
  assert.equal(a.executar('cotacaoSalva.totalCentavos'),220001);
  assert.equal(a.executar('cotacaoSalva.dias[2].centavos'),100001);
  a.executar("delete configuracaoAluguel.datas['2026-11-15']; configuracaoAluguel.feriadoCentavos=null;");
  assert.equal(a.executar("precoDoDia('2026-11-15').centavos"),70000);
  for (const dia of ['2026-01-01','2026-04-03','2026-04-21','2026-05-01','2026-09-07','2026-10-12','2026-11-02','2026-11-15','2026-11-20','2026-12-25','2027-03-26','2028-04-14']) {
    assert.ok(a.executar(`nomeFeriado('${dia}')`),dia);
  }
  for (const dia of ['2026-02-17','2026-06-04','2026-12-24']) assert.equal(a.executar(`nomeFeriado('${dia}')`),'');
});

test('admin edita e remove exceções, valida preços e impede alterações de clientes', () => {
  const a=ambiente();
  a.executar('const dataTarifa=dataISO(hojeAgenda); usuarioLogado=usuarios[0];');
  assert.ok(a.executar("definirPrecoEspecifico(dataTarifa,dataTarifa,'850')"));
  a.executar("usuarioLogado=usuarios.find(u=>u.papel==='admin');");
  assert.ok(a.executar("definirPrecoEspecifico('2026-02-30',dataTarifa,'850')"));
  assert.ok(a.executar("definirPrecoEspecifico(dataTarifa,dataTarifa,'-1')"));
  assert.equal(a.executar("definirPrecoEspecifico(dataTarifa,deslocarDia(dataTarifa,1),'850.25')"),'');
  assert.equal(a.executar('precoDoDia(dataTarifa).centavos'),85025);
  assert.equal(a.executar("definirPrecoEspecifico(dataTarifa,dataTarifa,'950')"),'');
  a.executar('renderizarPrecosEspecificos();');
  a.obter('#admin-special-prices').children[0].children[1].children[1].handlers.click();
  assert.equal(a.executar('Object.keys(configuracaoAluguel.datas).length'),1);
  a.obter('#admin-daily-price').value='600';
  a.obter('#admin-weekend-price').value='700';
  a.obter('#admin-holiday-price').value='0';
  a.acionar('admin-price-form');
  assert.equal(a.executar('configuracaoAluguel.diariaCentavos'),50000);
  a.obter('#admin-holiday-price').value='900';
  a.acionar('admin-price-form');
  assert.equal(a.executar('configuracaoAluguel.fimSemanaCentavos'),70000);
  assert.equal(a.executar('configuracaoAluguel.feriadoCentavos'),90000);
});


test('adicionais começam na 16ª pessoa e limpeza é única mesmo com várias diárias', () => {
  const a = ambiente();
  a.executar('configuracaoAluguel.pessoaCentavos = 2500; configuracaoAluguel.limpezaCentavos = 15000;');
  assert.equal(a.executar("calcularPreco('2027-03-01', '2027-03-02', 15).totalCentavos"), 100000);
  assert.equal(a.executar("calcularPreco('2027-03-01', '2027-03-02', 16).totalCentavos"), 102500);
  assert.equal(a.executar("calcularPreco('2027-03-01', '2027-03-02', 20, true).totalCentavos"), 127500);
  assert.equal(a.executar("calcularPreco('2027-03-01', '2027-03-02', 20, false).limpezaCentavos"), 0);
});

test('configuração de adicionais exige administrador e valida ambos antes de salvar', () => {
  const a = ambiente();
  a.obter('#admin-person-price').value = '25';
  a.obter('#admin-cleaning-price').value = '150';
  a.acionar('admin-fees-form');
  assert.equal(a.executar('configuracaoAluguel.pessoaCentavos'), 0);
  a.executar("usuarioLogado = usuarios.find(u => u.papel === 'admin')");
  a.acionar('admin-fees-form');
  assert.equal(a.executar('configuracaoAluguel.pessoaCentavos'), 2500);
  a.obter('#admin-person-price').value = '40';
  a.obter('#admin-cleaning-price').value = '-1';
  a.acionar('admin-fees-form');
  assert.equal(a.executar('configuracaoAluguel.pessoaCentavos'), 2500);
  a.obter('#admin-person-price').value = '0';
  a.obter('#admin-cleaning-price').value = '0';
  a.acionar('admin-fees-form');
  assert.equal(a.executar('configuracaoAluguel.limpezaCentavos'), 0);
});

test('pagamento exige titular e aprovação, permite repetir falha e impede pagamento duplicado', () => {
  const a = ambiente();
  a.executar(`
    usuarioLogado = usuarios[0];
    alugueis.push({
      id: 'RS-PAG', inicio: '2027-03-01', fim: '2027-03-01', status: 'pendente',
      detalhes: {email: usuarioLogado.email, nome: usuarioLogado.nome, pessoas: 16},
      preco: calcularPreco('2027-03-01', '2027-03-01', 16)
    });
    location.hash = '#pagamento/RS-PAG';
  `);
  a.obter('#payment-method').value = 'pix';
  a.acionar('payment-form');
  assert.equal(a.executar('alugueis[0].pagamento'), undefined);
  a.executar("alugueis[0].status = 'aprovada'; usuarioLogado = usuarios[1]");
  assert.equal(a.executar("prepararTela('pagamento')"), false);
  a.executar("usuarioLogado = usuarios[0]; location.hash = '#pagamento/RS-PAG'");
  assert.equal(a.executar("prepararTela('pagamento')"), true);
  a.acionar('payment-failure', 'click');
  assert.equal(a.executar('alugueis[0].pagamento'), undefined);
  a.acionar('payment-form');
  assert.equal(a.executar('alugueis[0].pagamento.metodo'), 'Pix');
  a.obter('#payment-method').value = 'cartao';
  a.acionar('payment-form');
  assert.equal(a.executar('alugueis[0].pagamento.metodo'), 'Pix');
  assert.equal(a.executar('notificacoes.length'), 1);
  assert.equal(a.executar("prepararTela('pagamento-resultado')"), true);
});
