# DDHC Studio 0.10

## Verificação técnica

- Os 61 testes são compostos por 52 testes do aplicativo e 9 testes do Worker (`cd aplicativo; node --test`). Em 20/12/2026, 61/61 passaram.
- A compilação `node gerar.mjs` produziu `aplicativo/DDHC_Studio_0.10.html` com 2.276 KB.
- A interface local foi carregada no navegador sem erros no console após corrigir o escopo compartilhado entre `editor.js` e `inicio.js`.
- O Worker `ddhc-studio` foi publicado em 20/12/2026, versão `5192aec6-fcc1-4055-9c63-4023ebcb5af9`; `/health` responde com `configured=true`.
- Uma auditoria ficcional autenticada recebeu HTTP 401 após rotação do `ACCESS_TOKEN`; não houve evidências do Gemini. Anti-Trope continua não validado operacionalmente.
- A sincronização automática atual carrega metadados/IDs de mídia, não os bytes dos arquivos entre sessões. Para mover imagens, use o backup `.ddhc` com mídia; transferência automática não foi confirmada.
- O GitHub Pages existente respondeu HTTP 200, mas a alteração local não foi publicada por este checkout: não existe remote Git `origin`.
