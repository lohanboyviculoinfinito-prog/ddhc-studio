# DDHC Studio 0.10

## Primeira abertura

Extraia a pasta inteira. Para trabalhar sem servidor, abra **DDHC_Studio_0.10.html** em um navegador atualizado. O editor, as galerias, os vídeos compatíveis, as regras locais e os backups funcionam sem instalar dependências.

**Se você usa a versão 0.8 ou 0.9, abra a 0.10 no mesmo endereço, navegador e perfil.** Ela usa o mesmo banco da 0.8. Antes da troca, faça um backup com mídias e feche a aba antiga para evitar edições simultâneas.

**Se você já usa a versão 0.7, comece pelo endereço em que trabalhava.** Guarde o arquivo anterior e exporte o JSON nele antes de mudar. Use o mesmo navegador, o mesmo perfil e a mesma origem. Se usava um HTML por duplo clique, abra o novo HTML no mesmo navegador. Se usava um site local, sirva o novo HTML no mesmo protocolo, nome de host e porta. O navegador pode isolar arquivos locais por caminho.

Na primeira abertura com acesso aos dados anteriores, o DDHC lê o projeto e cria uma cópia no banco da versão 0.10. A versão antiga e seus originais continuam intactos. Verifique a galeria e escolha **⋯ → Backup com mídias**. Guarde o arquivo .ddhc fora do navegador.

Para mudar de computador, perfil ou endereço, inclusive de um HTML para o servidor, escolha **Importar projeto** no destino e abra esse .ddhc. Se já houver um projeto, o comando **Recuperar projeto anterior** permite voltar uma troca.

Se o projeto antigo não aparecer, importe o JSON da versão 0.7. Ele contém texto, posições e referências. Os originais dependem do banco do navegador de origem. Se estiverem ausentes, abra a referência e use **Localizar arquivo**. O backup avisa quando faltam originais. Não apague os dados do navegador nem trabalhe em janela anônima se quiser manter o projeto.

## Gemini 3.1 Flash-Lite

**No Windows, com integração automática**. Instale o Node.js 20 ou superior, extraia o pacote e encerre servidores DDHC antigos. Em https://aistudio.google.com/apikey entre com sua conta Google e use uma chave de projeto marcado **Free Tier**, sem faturamento. Não vincule um cartão nem faça upgrade. Se aparecer apenas um projeto pago, não use essa chave. O nível de cobrança é definido no Google e o DDHC não consegue verificá-lo pela chave.

Abra **Iniciar_Gemini.bat**. Confirme o nível gratuito e informe a chave no terminal oculto. Os caracteres não aparecem enquanto você digita. Não cole a chave em conversas ou no HTML. O processo local mantém o segredo em memória enquanto roda. Para encerrar, use Ctrl+C no terminal. O login no AI Studio por si só não configura a chave no servidor.

O assistente Gemini é selecionado ao abrir pelo inicializador. Se necessário, vá a **⋯ → Preferências de IA → Gemini**. Em **Interpretar ideia**, escolha **Gemini · API** e clique em **Enviar ao Gemini**. Texto, imagens e amostras de vídeo são analisados antes da revisão das fichas. A ação **Usar exemplo** sempre roda localmente. Para testar o mesmo exemplo com IA, selecione o Gemini após carregar o exemplo e solicite a interpretação.

Se anexar somente um vídeo MP4, WebM, MOV ou MPEG de até 12 MiB, a caixa **Enviar vídeo original** permite incluir o som. Desmarcada, envia apenas quadros. A análise da galeria usa prévias. No nível gratuito, o Google pode usar o material enviado para melhorar os produtos. Evite conteúdo confidencial. Em caso de falha, o app identifica a análise local e não tenta usar outro provedor pago.

**Sem chave**. Em **Interpretar ideia → Gemini na guia**, use **Copiar pedido** e abra o Google AI Studio. Escolha um projeto gratuito e envie o texto. Para incluir imagens ou vídeos, anexe-os manualmente na mesma ordem. Cole a resposta JSON no DDHC e clique em **Revisar fichas**. Esse caminho não inclui uma chamada automática à API.

Detalhes do modelo e dos preços em https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite e https://ai.google.dev/gemini-api/docs/pricing.

## Da ideia ao fluxo

Abra **Interpretar ideia** na tela inicial ou no menu **⋯**. Também é possível partir de **Manuscrito → Ideia + mídias** ou da referência que está aberta em uma ficha. Na janela, escreva o trecho e anexe até quatro imagens ou vídeos. **Usar exemplo** mostra uma cena de demonstração. O rascunho dessa janela é temporário. Para guardar o texto completo, escreva no Manuscrito.

Selecione o mecanismo de análise. Clique em **Interpretar ideia** ou **Enviar e interpretar**. Confira as fichas, corrija tipos, descrições e datas em **Editar**, desmarque o que não quiser e escolha onde anexar os originais. **Adicionar ao fluxo** grava a seleção. Fichas existentes de mesmo nome e tipo são reutilizadas, sem substituir suas descrições.

O modo local funciona sem chave. Um classificador simples em português sugere tipos de trecho. A extração de nomes e locais usa padrões. A análise visual mede cores e diferenças entre amostras. Nomes, categorias e relações podem estar errados. Para interpretar o conteúdo de uma imagem ou sequência, use um modelo de visão pelo Gemini, OpenRouter ou Ollama. Por padrão, a análise de vídeo usa até seis quadros marcados com o tempo e não inclui áudio. Cenas rápidas podem passar despercebidas.

## Referências

- Escolha **Criar personagem**. Na **Galeria**, selecione **Retratos**, **Outfits** ou **Expressões** antes de soltar os arquivos para classificar o lote. O ícone de filtro mostra todas as categorias. Também é possível usar **Adicionar** ou colar uma imagem.
- Selecione a miniatura para mudar a categoria ou a legenda. A estrela escolhe a principal. As setas inferiores mudam a ordem. **Enquadrar** ajusta só a apresentação. Clique na imagem grande para abrir o original, ampliar, entrar em tela cheia ou baixar. Vídeos compatíveis têm controles na ficha.
- Use o botão direito na superfície para criar outros blocos. A roda amplia a superfície ou expande um bloco. Arraste com o botão central para navegar. Ligue blocos arrastando o ponto lateral até o destino. O menu **⋯ → Gestos e atalhos** mostra os demais comandos.

## Servidor opcional e OpenRouter

O servidor requer **Node.js 20 ou mais recente**, sem pacotes adicionais. No Windows, use **Iniciar_DDHC.bat**. No Linux ou macOS, dentro da pasta, execute `node servidor.mjs`. Abra **http://127.0.0.1:4178/** e mantenha o terminal aberto. Use sempre esse endereço para encontrar os mesmos dados. Encerre com Ctrl+C. O servidor escuta somente no próprio computador.

Para autorizar o OpenRouter pelo próprio DDHC, escolha **OpenRouter → Conectar OpenRouter → Autorizar no OpenRouter** na janela de ideias. O servidor precisa de acesso à internet. Confira a autorização na sua conta e volte ao DDHC. Ela cria uma chave no provedor. A chave fica na memória do servidor durante a sessão. Encerrar o servidor ou desconectar não revoga a chave na conta. Se preferir evitar a criação de novas chaves, use uma chave existente pelo inicializador com IA.

Como alternativa, obtenha uma chave em https://openrouter.ai/keys sem comprar créditos. Pare o servidor anterior. No Windows, abra **Iniciar_com_IA.bat** e informe a chave na solicitação oculta. No Bash, use as linhas abaixo.

```bash
read -rsp "Chave OpenRouter: " OPENROUTER_API_KEY
echo
OPENROUTER_API_KEY="$OPENROUTER_API_KEY" node servidor.mjs
unset OPENROUTER_API_KEY
```

Em **⋯ → Preferências de IA**, selecione **OpenRouter** e salve. A chave fica no processo local. Não a coloque no HTML, no JSON ou no chat. O servidor solicita exclusivamente `openrouter/free` com limite de preço zero. A disponibilidade e a cota dependem do provedor. Nenhum modelo pago é usado como alternativa.

Ao enviar uma pergunta, o coautor inclui trechos do manuscrito e dados narrativos. A organização do manuscrito e a análise de imagem pedem confirmação de envio. Com OpenRouter, a ação Enviar e interpretar envia o trecho e uma composição JPEG com as prévias, sem os originais, ao provedor escolhido. Na galeria, a leitura de uma imagem envia uma cópia JPEG de até 1.024 pixels no lado maior e as categorias da ficha. As sugestões precisam de aprovação. Sem serviço, o aplicativo recorre à análise local. A opção Ollama continua disponível para quem já usa um modelo local.

Documentação do provedor em https://openrouter.ai/docs/guides/routing/routers/free-router e https://openrouter.ai/docs/api/reference/limits.

## Arquivos do projeto

O HTML está pronto para uso. Os fontes estão em `src/`. Após editar os fontes, execute `node gerar.mjs` e reinicie o servidor. Para verificar o servidor sem consumir cota, use `node --test`.


