// Configurações unificadas do DDHC: aparência (tema, idioma), projeto (backup, importar, recuperar),
// IA, guia e administrador. Exportar/importar ficam aqui, fora da navegação principal.
const Config=(()=>{
 const adm={site:'lohan',senha:'ddhc-lohan'};
 const adminSalvo=()=>{const a=m&&m.admin;return a&&a.liberado===true&&(!Number(a.ate)||Date.now()<Number(a.ate))};
 function abrir(secao='inicio'){
  closeContext();
  const tema=typeof temaAtual==='function'?temaAtual():'classico';
  const admOK=adminSalvo();
  const tempoAte=m.admin&&m.admin.ate?new Date(Number(m.admin.ate)).toLocaleString('pt-BR'):'sem prazo';
  modal('Configurações','Ajustes do estúdio, do projeto e da inteligência artificial ficam reunidos aqui.',`
   <div class="cfg">
    <div class="cfg-row"><div><b>Aparência</b><small>Tema e idioma do estúdio.</small></div><div class="cfg-opts">
      <button class="softbtn" data-cfg-tema="classico">Clássico</button>
      <button class="softbtn" data-cfg-tema="premium" ${admOK?'':'disabled title="Disponível apenas para administrador"'} id="cfgPremium">Premium ${admOK?'':'🔒'}</button>
      <button class="softbtn" data-cfg-lang="pt">Português</button><button class="softbtn" data-cfg-lang="es">Español</button></div></div>
    <div class="cfg-row"><div><b>Compartilhar história</b><small>Duas pessoas escrevendo no mesmo universo, com sincronização automática e criptografada.</small></div><div class="cfg-opts">
      <button class="softbtn" data-cfg="sync">Compartilhar história</button></div></div>
    <div class="cfg-row"><div><b>Projeto</b><small>Backup, importação e troca de projeto.</small></div><div class="cfg-opts">
      <button class="softbtn" data-cfg="pack">Backup com mídias (.ddhc)</button><button class="softbtn" data-cfg="backup">Exportar JSON</button>
      <button class="softbtn" data-cfg="restore">Importar projeto</button>${hasPrevious?'<button class="softbtn" data-cfg="previous">Recuperar anterior</button>':''}
      <button class="softbtn" data-cfg="reset">Nova história</button></div></div>
    <div class="cfg-row"><div><b>Inteligência artificial</b><small>Modo local, Gemini, OpenRouter ou Ollama.</small></div><div class="cfg-opts"><button class="softbtn" data-cfg="settings">Preferências de IA</button><button class="softbtn" data-cfg="idea">Interpretar ideia</button></div></div>
    <div class="cfg-row"><div><b>Uso do estúdio</b><small>Gestos e atalhos; apresentação inicial.</small></div><div class="cfg-opts"><button class="softbtn" data-cfg="help">Gestos e atalhos</button><button class="softbtn" data-cfg="intro">Rever como usar</button></div></div>
    <div class="cfg-row"><div><b>Administrador</b><small>${admOK?'Liberado · até '+tempoAte+'.':'O tema Premium e recursos restritos ficam liberados por um período.'}</small></div><div class="cfg-opts">${admOK?'<button class="softbtn" data-cfg="adm-sair">Sair do administrador</button>':'<button class="softbtn" data-cfg="adm-abrir">Entrar</button>'}</div></div>
   </div>`,[{text:'Fechar'}]);
  qa('[data-cfg-tema]').forEach(b=>b.onclick=()=>{
   const t=b.dataset.cfgTema;
   if(t==='premium'&&!adminSalvo()){toast('O tema Premium é exclusivo para administrador.');return}
   aplicarTema(t);if(t==='premium'&&!adminSalvo())aplicarTema('classico');toast(t==='premium'?'Tema Premium ativado.':'Tema clássico ativado.');abrir();
  });
  qa('[data-cfg-lang]').forEach(b=>b.onclick=()=>{aplicarIdioma(b.dataset.cfgLang);toast(b.dataset.cfgLang==='es'?'Idioma: Español':'Idioma: Português');abrir()});
  qa('[data-cfg]').forEach(b=>b.onclick=()=>{const a=b.dataset.cfg;if(a==='sync'){closeModal();if(typeof Sync!=='undefined')Sync.abrir();else toast('Compartilhamento indisponível nesta versão.')}else if(a==='pack')exportPack();else if(a==='backup')exportProject();else if(a==='restore'){closeModal();$('importFile').click()}else if(a==='previous')restorePrevious();else if(a==='reset'){closeModal();menuReset()}else if(a==='settings'){closeModal();settingsModal()}else if(a==='idea'){closeModal();openIdea()}else if(a==='help'){closeModal();helpModal()}else if(a==='intro'){closeModal();if(typeof reverIntro==='function')reverIntro();else if(typeof window.__ddhcComoUsar==='function')window.__ddhcComoUsar()}else if(a==='adm-abrir'){admForm()}else if(a==='adm-sair'){delete m.admin;aplicarTema('classico');schedule();toast('Administrador encerrado. Tema clássico ativo.');abrir()}});
 }
 function admForm(){
  closeContext();
  modal('Administrador','Acesso restrito do proprietário. O tema Premium e recursos em preparação ficam habilitados por um período.',`<label class="f-label" for="cfgAdmSite">Usuário</label><input id="cfgAdmSite" class="f-input" autocomplete="off"><label class="f-label" for="cfgAdmSenha" style="margin-top:10px">Senha</label><input id="cfgAdmSenha" class="f-input" type="password" autocomplete="off"><label class="f-label" for="cfgAdmDias" style="margin-top:10px">Liberar por (dias)</label><input id="cfgAdmDias" class="f-input" type="number" min="1" max="3650" value="30">
  `,[{text:'Cancelar'},{text:'Entrar',primary:true,fn:()=>{
   const site=$('cfgAdmSite')?.value?.trim().toLowerCase(),senha=$('cfgAdmSenha')?.value||'',dias=Math.max(1,Math.min(3650,+$('cfgAdmDias')?.value||30));
   if(site!==adm.site||senha!==adm.senha){toast('Acesso não reconhecido.');return}
   m.admin={liberado:true,ate:Date.now()+dias*86400000};schedule();aplicarTema('premium');toast('Administrador liberado por '+dias+' dias. Tema Premium ativo.');abrir();
  }}]);
 }
 function menuReset(){promptModal('Criar nova história','O projeto atual ficará disponível em “Recuperar projeto anterior”. Digite o nome do novo universo (opcional):','',val=>{if(switching||pendingUploads)return;if(typeof switchProject!=='function')return;const n=normalize({nodes:[],edges:[],project:String(val||'').trim(),manuscript:''});switchProject(n)})}
 return {abrir,admForm,adminSalvo};
})();
Object.defineProperty(window,'Config',{value:Config,configurable:true});
