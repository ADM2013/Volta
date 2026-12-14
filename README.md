# Volta: treino com cronômetro inteligente

![Telas do Volta: início, revisão, exercício e descanso](docs/telas.png)

Cole um treino escrito do jeito que você recebeu (de um professor, de um treinador ou do ChatGPT) e o Volta transforma o texto em uma sessão guiada, com cronômetro, repetições, voltas e descansos automáticos.

- **PWA instalável** no Android, funciona offline depois da primeira visita.
- **Nada sai do aparelho.** O texto é interpretado localmente. Treinos, histórico e ajustes ficam no `localStorage`.
- **Sem dependências em produção.** HTML, CSS e JavaScript (ES modules), sem etapa de compilação obrigatória.

## Como usar

1. Na tela inicial, cole o treino no campo grande (ou toque em **Usar treino de exemplo**).
2. Toque em **Interpretar treino**.
3. Revise: escolha o dia da semana e a intensidade (se o treino tiver agenda), edite, adicione, exclua ou reordene exercícios e blocos, e ajuste os descansos.
4. Toque em **COMEÇAR TREINO**.

Durante o treino:

- **Contagem inicial:** ao tocar em COMEÇAR TREINO, aparece "Prepare-se" com 3, 2, 1 (com som) antes do primeiro exercício, que já aparece animado na tela. "Começar já" pula a contagem.

- **Exercício por tempo:** contagem regressiva grande com anel de progresso. Nos **3 últimos segundos de cada exercício** toca uma contagem sonora (3, 2, 1, com o tom subindo) e o número pulsa; descansos e trocas de lado ficam em silêncio. Ao chegar a zero, toca um sinal discreto, aparece "Exercício concluído" e o descanso começa sozinho. No fim do descanso, o próximo exercício começa.
- **Demonstração do exercício:** cada exercício reconhecido mostra um boneco animado executando o movimento da forma correta, com uma dica curta de execução. São 48 animações, uma diferente para cada exercício (nenhuma é reaproveitada para outro). No segundo lado de exercícios unilaterais, o desenho é espelhado. Se o nome não for reconhecido com segurança (ex.: "Supino reto", "Flexão diamante"), o app não mostra animação, para não ensinar um movimento errado. A animação roda sozinha, sem precisar tocar nela (você está se exercitando), só para quando o treino é pausado e pode ser desligada em Ajustes.
- **Exercício por repetição:** o app mostra o número em destaque e **não inventa duração**. Você toca em **Concluir exercício** e o descanso começa.
- **Por lado:** "20 segundos por lado" vira dois cronômetros (primeiro e segundo lado) com uma pausa configurável para trocar. "12 (6 por lado)" aparece como "6 por lado".
- Controles grandes: **Voltar** (exercício anterior), **Pausar/Continuar**, **Pular** (ou **Pular descanso**), **+15 s** no descanso e **Encerrar**.
- Atalhos de teclado: espaço pausa ou continua, setas avançam ou voltam, Enter conclui o exercício por repetição.

## O que o interpretador entende

| Formato | Exemplo |
|---|---|
| Tabelas Markdown (qualquer ordem de colunas) | `\| Prancha \| 30 segundos \|`, colunas Séries/Repetições/Descanso |
| Listas, numeradas ou não, com negrito e emojis | `1. **Flexão** – 3x12` |
| Texto simples | `Prancha — 30 segundos` |
| Títulos e blocos | `### 2. Abdômen — 3 voltas`, `Circuito (3x)`, `**Treino A**` |
| Tempo | `30 s`, `30 seg`, `45"`, `1 min`, `1:30`, `1 min 30 s`, `30–45 segundos` |
| Repetições e séries | `15`, `15 repetições`, `8–10`, `3x12`, `3 séries de 12`, `4x10-12` |
| Por lado | `12 (6 por lado)`, `10 por perna`, `20 segundos por lado` |
| Voltas | `Faça 3 voltas.`, `2 a 3 voltas`, `Repita o circuito 4 vezes`, `três voltas` |
| Descanso | `Descanse 1 min entre exercícios e 2 min entre as voltas`, `Descanso: 20 s` (depois do exercício anterior), `Remada 3x12 (descanso 60s)` |
| Formato de intervalos | `40 segundos de exercício / 20 segundos de descanso` |
| Aquecimento e alongamento | detectados pelo nome do bloco ou do exercício |
| Agenda semanal | `Segunda: normal.`, `Terça: leve.`, `Sábado: descanso ou atividade divertida.` |
| Observações | frases como "Mantenha o core firme" viram notas, não exercícios |

Regras importantes:

- **Nada é inventado.** Se o texto não diz o descanso, valem os padrões configuráveis: **30 s entre exercícios** e **60 s entre voltas** (e entre blocos). Um exercício sem quantidade fica sem quantidade, e você marca quando terminar.
- **Ambiguidades geram avisos** na tela de revisão: faixas como "2 a 3 voltas" ou "8–10 repetições", séries dentro de blocos com várias voltas, valores fora do limite, exercícios sem quantidade.
- **Intensidade:** "normal" e "leve" na agenda são instruções, não exercícios. No dia **normal** o app usa o maior valor de cada faixa; no dia **leve**, o menor. Opcionalmente, o dia leve pode reduzir tempos e repetições em 10 a 50% (desligado por padrão).
- **Dias de descanso** não geram etapas: o botão de começar fica desativado até você escolher outro dia.
- Todos os números são validados e limitados (tempo até 3 h, repetições até 1000, voltas e séries até 50, descanso até 30 min).

## Confiabilidade do cronômetro

- O tempo **não depende de `setInterval`**. A sessão guarda timestamps reais (`runningSince`, tempo já decorrido na etapa, pausas) e o tempo restante é sempre recalculado a partir de `Date.now()`. O intervalo de 200 ms só redesenha a tela.
- Ao **minimizar e voltar**, o app recalcula na hora: se um descanso terminou enquanto você estava fora, ele já está no próximo exercício, com o tempo certo.
- A sessão é salva a cada mudança e a cada 5 segundos. Se o app for **fechado sem querer**, ao abrir de novo ele volta direto para o treino.
  - Fora por até 15 minutos: o cronômetro segue o que os timestamps dizem.
  - Fora por mais tempo: o treino volta **pausado** no ponto em que foi visto pela última vez, para não pular exercícios que você não fez.
- **Um temporizador por vez:** o laço de atualização é único e protegido contra duplicação; começar um treino novo com outro em andamento pede confirmação; se o app for aberto em outra aba, só uma delas conduz o cronômetro.
- O cronômetro nunca fica negativo; etapas por repetição nunca terminam sozinhas.

### O que o navegador permite (e o que não promete)

- **Tela ligada:** com a opção ativada (padrão), o app usa a Wake Lock API para o Android não apagar a tela durante o treino. É a forma mais confiável de manter sons e avisos no momento certo.
- **Segundo plano:** com a tela bloqueada ou o app em segundo plano, o Android pode pausar o navegador. Sons e notificações podem atrasar ou não acontecer. O Volta **não promete execução em segundo plano**. O que ele garante é que, ao voltar, o tempo está correto.
- **Notificações** (opcionais, em Ajustes) avisam o fim de cada etapa quando o app está em segundo plano e o navegador ainda o mantém ativo.
- **Som e vibração** respeitam as permissões do navegador; o áudio é liberado no primeiro toque em "Começar treino".

## Executar localmente

Requisitos: Node.js 20 ou mais recente.

```bash
npm start
```

Abra http://localhost:5173. Não há nada para instalar para rodar o app: o servidor de desenvolvimento usa só o Node.

Para testar no celular na mesma rede Wi-Fi, use o IP do computador (por exemplo `http://192.168.0.10:5173`). O service worker e a instalação exigem HTTPS fora do `localhost`, então para testar a instalação use a versão publicada (abaixo).

## Testes

```bash
npm test
```

Roda 81 testes unitários do interpretador, do plano de etapas, do motor do cronômetro, do armazenamento, das estatísticas e das demonstrações (`node:test`, sem dependências). Os testes das demonstrações garantem que os 19 exercícios do treino de exemplo têm animações diferentes entre si, que nenhuma animação da biblioteca repete outra, que o boneco nunca atravessa o chão e que nomes desconhecidos ficam sem animação.

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

Roda 20 testes de ponta a ponta no Chromium, com relógio simulado: interpretação do treino de teste, edição manual, contagem inicial de 3 segundos, contagem regressiva, contagem sonora só nos exercícios, demonstrações animadas (espelhadas no segundo lado, ausentes para nomes desconhecidos, desligáveis), descanso automático, repetições sem duração, pausa e retomada, pular e voltar, temporizador único, fim do treino e histórico, recuperação após fechar o app, ausência longa, troca de aba, funcionamento offline e critérios de instalação do Chrome (`Page.getInstallabilityErrors` sem erros).

`npm run test:all` atualiza o service worker e roda tudo.

Cobertura dos testes obrigatórios:

| Teste pedido | Onde |
|---|---|
| 1. Tabelas Markdown | `tests/unit/parser.test.js` (treino de teste), e2e "treino de exemplo" |
| 2. Exercícios por tempo | parser, plan, e2e "contagem regressiva" |
| 3. Exercícios por repetição | parser, engine, e2e "repetições não têm duração inventada" |
| 4. Repetições por lado | parser e plan ("12 (6 por lado)", "20 segundos por lado") |
| 5. Múltiplas voltas | parser e plan ("3 voltas", "2 a 3 voltas", "Faça 3 voltas") |
| 6. Descanso automático | plan (padrões e prioridades), engine, e2e |
| 7. Pausa e retomada | engine, e2e "pausa e retomada" |
| 8. Recuperação após fechar | engine (`restore`), e2e "recupera o cronômetro", "ausência longa" |
| 9. Funcionamento offline | e2e "funciona offline" (service worker, rede desligada) |
| 10. Instalação no Android | e2e "manifesto e critérios de instalação" |
| 11. Temporizadores duplicados | engine, e2e "um único temporizador", "outra aba" |
| 12. Edição manual | e2e "edição manual" |

## Publicar gratuitamente na Vercel

O projeto já vem com `vercel.json` (pasta publicada `public/`, cabeçalhos de cache e de segurança). O comando de build (`npm run build`) só atualiza a lista de arquivos e a versão do cache offline em `public/sw.js`.

**Opção 1: pelo GitHub (recomendado)**

1. Crie um repositório no GitHub e envie esta pasta.
2. Em https://vercel.com/new, entre com sua conta (o plano Hobby é gratuito), importe o repositório e clique em **Deploy**. Não precisa mudar nenhuma configuração.
3. Cada `git push` publica uma nova versão. Quem já tem o app instalado vê o aviso "Nova versão disponível".

**Opção 2: pela linha de comando**

```bash
npx vercel
```

Na primeira vez, o comando pede login e algumas confirmações (aceite os padrões). Para publicar em produção:

```bash
npx vercel --prod
```

A Vercel entrega HTTPS automaticamente, que é obrigatório para o service worker e para a instalação.

## Instalar no Android

1. Abra o endereço publicado no Chrome.
2. Toque no menu (⋮) e em **Instalar app** (ou **Adicionar à tela inicial**).
3. O Volta abre em tela cheia, com ícone próprio, e funciona sem internet.

## Estrutura do projeto

```
public/                 o que é publicado
  index.html
  styles.css            tema escuro e claro, layout mobile-first
  manifest.webmanifest
  sw.js                 cache offline (lista e versão geradas por scripts/stamp-sw.mjs)
  fonts/                Archivo variável (licença OFL), servida localmente
  icons/
  src/
    app.js              estado, rotas, temporizador único, persistência da sessão
    theme-boot.js       aplica o tema antes da primeira pintura
    core/               lógica pura, testada sem navegador
      parser.js         texto → treino estruturado
      plan.js           treino → sequência de etapas (voltas, séries, lados, descansos)
      engine.js         máquina de estados do treino, baseada em timestamps
      storage.js        localStorage versionado e validado
      stats.js          frequência semanal, calendário, totais
      text.js           formatação
      sample.js         treino de exemplo
      figure.js         boneco articulado: poses-chave, interpolação e cinemática inversa
      moves.js          biblioteca de demonstrações (uma animação e uma dica por exercício)
    ui/                 telas (início, revisão, execução, fim, histórico, ajustes)
      demo.js           desenha a demonstração animada em SVG, sem arquivos externos
scripts/
  serve.mjs             servidor estático de desenvolvimento
  stamp-sw.mjs          atualiza o service worker antes de publicar
tests/
  unit/                 node:test
  e2e/                  Playwright
```

## Privacidade

Sem contas, sem analytics, sem chamadas a servidores externos. A política de segurança de conteúdo (`Content-Security-Policy` no `vercel.json`) bloqueia qualquer conexão fora do próprio site. Em **Ajustes** você pode exportar um backup em JSON, importar em outro aparelho ou apagar tudo.
