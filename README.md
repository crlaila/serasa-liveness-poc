# Serasa Liveness POC

Prova de conceito em **Angular 21** para integração de **liveness facial** com o SDK **AllowMe** (ambiente de **staging**), no fluxo típico da Serasa Experian: inicialização do SDK, configuração da biometria e captura com retorno de imagens e *fingerprint* do evento.

Este repositório é voltado a **desenvolvimento e testes**; não substitui documentação oficial nem contratos de API dos fornecedores.

## Visão geral

- **Frontend:** Angular 21 (componentes standalone, Signals, SCSS).
- **SDK de liveness:** carregamento dinâmico do script AllowMe em staging (`stage-sdk-js.allowme.com.br`), expondo o global `window.Alwm`.
- **Página base:** `index.html` inclui também o script **Serasa Experian IDF** (UAT), alinhado a integrações que esperam `alwmAsyncInit` na carga da página. O fluxo principal da POC no componente Angular usa o SDK AllowMe injetado em runtime.

## Pré-requisitos

- [Node.js](https://nodejs.org/) (versão compatível com Angular 21).
- [pnpm](https://pnpm.io/) **10.17.1** (definido em `package.json` como `packageManager`).

## Instalação

```bash
pnpm install
```

## Executando localmente

O servidor de desenvolvimento está configurado com **HTTPS** (`angular.json` → `serve.options.ssl: true`).

```bash
pnpm dev
# ou: pnpm start / ng serve
```

Abra o endereço indicado pelo CLI (em geral `https://localhost:4200/`). O host `localhost:4200` costuma estar na *whitelist* do AllowMe staging para testes locais — confirme com a documentação ou suporte da AllowMe/Serasa se algo falhar por origem.

## Fluxo na interface

1. **Inicializar SDK** — informe a **API Key** do AllowMe (staging) e confirme; o app injeta o script, aguarda `Alwm` e chama `init({ apiKey })`.
2. **Configurar biometria** — chama `setupLiveness` (ou `setup`, se for o exposto pela versão do SDK), com opções visuais de *wizard* e FaceTec.
3. **Iniciar liveness** — `startLiveness()`; em sucesso, exibe prévia da imagem (base64) e o campo **event / fingerprint**; erros conhecidos são mapeados para mensagens legíveis no log.

Um painel de **log** na própria tela espelha saídas relevantes do console (útil para depurar o SDK).

## Scripts npm/pnpm

| Comando   | Descrição                          |
| --------- | ---------------------------------- |
| `pnpm dev` / `pnpm start` | Servidor de desenvolvimento (HTTPS) |
| `pnpm build`              | Build de produção (`dist/`)        |
| `pnpm watch`              | Build em modo desenvolvimento com watch |
| `pnpm test`               | Testes unitários (Angular CLI)     |

## Build de produção

```bash
pnpm build
```

Artefatos em `dist/` (configuração padrão do projeto Angular).

## Estrutura relevante

```
src/
├── app/
│   ├── serasa-liveness/     # Componente principal da POC
│   ├── app.ts               # Raiz: renderiza o liveness
│   └── app.config.ts
├── index.html               # Scripts globais (IDF UAT + alwmAsyncInit)
├── main.ts
└── styles.scss
```

## Segurança e boas práticas

- **Não commite API Keys** nem dados biométricos reais.
- Em produção, use variáveis de ambiente ou um backend para entregar credenciais; esta POC aceita a chave via campo na UI apenas para facilitar testes.
- Liveness e câmera exigem **HTTPS** em ambientes reais; o dev server já usa SSL localmente.

## Solução de problemas

- **Timeout na inicialização:** o código registra aviso após ~20s; inspecione a aba **Network** do navegador para falhas em chamadas do SDK.
- **Câmera / permissões:** mensagens como `300-12` indicam câmera não habilitada; verifique permissões do navegador e se não há bloqueio por política ou iframe.
- **Chaves / dispositivo:** códigos do SDK (ex.: `200-5`, `200-8`) estão mapeados no componente para descrições em português no log.

## Licença e terceiros

O uso do SDK AllowMe e dos serviços Serasa Experian está sujeito aos **termos e licenças** dos respectivos fornecedores. Este repositório é uma POC educacional e de laboratório.
