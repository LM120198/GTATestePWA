# NOVA AURORA — Game Bible & Plano de Projeto (v0.4.0)

> Projeto de software de longo prazo. Prioridade: **JOGABILIDADE > ESTABILIDADE > ARQUITETURA > PORTABILIDADE > DESEMPENHO > QUALIDADE VISUAL > ESCALA.**

## A. Nome e conceito
**Nova Aurora** — jogo 3D de mundo aberto em uma cidade litorânea brasileira fictícia. Exploração a pé e em veículos, missões narrativas, trabalhos, economia, polícia, ciclo dia/noite e clima. 100% original: nenhum personagem, mapa, marca ou asset de franquias existentes.

## B. Protagonista
**Cauã Duarte, 24** — veio do interior (Vale das Pedras) morar com a tia Marlene após a oficina do pai fechar. Quer trabalho honesto; a cidade tem outros planos. Atributos: vida 100, dinheiro inicial R$ 150, reputação 0. Personalização (roupas/cabelo) preparada via `Palette` — fase de expansão.

## C. Cidade
**Nova Aurora**, litoral sul fictício. 14 distritos planejados (ver `bible.ts → DISTRICTS`). Implementado no slice: **Vila Aurora** (centro histórico, malha 6×6 de quarteirões de 44 m com vias de 14 m) + **Cais do Sol** (armazéns, praia, pier). Escala: 1 unidade = 1 metro. Personagem 1,75 m; vias 14 m; pé-direito ~3 m.

## D. Primeiro bairro — Vila Aurora
- **Largo do Relógio** (marco central), **Praça das Figueiras** (parque)
- **Pastel da Marlene** (loja + interior), **Oficina Braga & Gás** (mecânico, venda da moto)
- **Quiosque VaiVem** (entregas/trabalho), **3ª Cia PM** (delegacia), **Hospital Santa Clara** (respawn)
- Armazéns do Cais, beco do Gordo, pier, praia e mar.

## E. Personagens
Dona **Marlene Duarte** (tia, comerciante), Seu **Osvaldo Braga** (mecânico), **Bia Rocha** (entregadora, dá trabalho), Cabo **Nara Ferreira** (policial), Waldomiro **"Gordo" Salles** (contrabandista, antagonista fora de cena no cap. 1), capangas genéricos.

## F. História — Capítulo 1 (5 missões conectadas)
1. **Bem-vindo à Vila Aurora** — tutorial: quiosque, Bia, dirigir o Aurora SX.
2. **Farinha do Cais** — buscar fardo no Cais; primeiro contato com os capangas do Gordo.
3. **A Kombi Sumida** — Osvaldo empresta a **Sentinela 9**; recuperar a Kombi no beco (combate).
4. **Corrida do Gás** — time trial pelos 4 cantos da vila.
5. **Fogos no Porto** — noite de chuva no pier: o Gordo usa a Kombi roubada para contrabandear fogos ilegais; armadilha, perseguição policial, fuga até o Pastel. Fim do Capítulo 1.

## G. Sistemas (implementados no slice)
Movimentação (andar/correr/pular), câmera 3ª pessoa com zoom e pointer lock, veículos arcade (entrar/sair, física simplificada), trânsito com rotas em grade e pooling, pedestres com rotina e fuga, combate (punhos + Sentinela 9 com munição/recarga/tracer), polícia com **procurado 0–4**, testemunhas, perseguição, prisão e decaimento, missões data-driven, trabalho de entrega repetível, economia R$, lojas (comida/munição/moto), ciclo dia/noite (sol, lua, estrelas, postes, janelas acesas), clima (limpo/nublado/chuva com áudio), HUD + minimapa, save/load (localStorage; chave versionada), PWA (manifest + SW + instalável), controles touch, qualidade LOW/MED/HIGH + debug F3, interiores (Pastel da Marlene).

## H. Arquitetura (camadas)
```
content/  bible.ts        ← CONTEÚDO puro (compartilhado com Roblox)
core/     store.ts        ← estado/HUD + save
engine/   textures.ts city.ts entities.ts systems.ts engine.ts   ← CAMADA WEB (Three.js)
ui/       HUD.tsx Screens.tsx TouchControls.tsx                  ← UI HTML/CSS
```
Regra: `bible.ts` nunca importa Three.js. Toda posição, texto, preço e missão vive em `bible.ts`.

## I. Nomenclatura & escala
`City_<Distrito>_<Bloco>`, `Building_Shop_01`, `Vehicle_Sedan_01`, `NPC_Civilian_01`, `Mission_Main_001`, `Prop_Bench_01`. Unidades em metros, eixo Y-up (mesma convenção do Roblox: Y-up — decisão deliberada de portabilidade).

## J. Pipeline de assets
`PLACEHOLDER → PROTÓTIPO → TEMPORÁRIO → FINAL`. Hoje: **PLACEHOLDER/PROTÓTIPO procedural** (geometria + texturas canvas geradas em runtime — zero assets binários externos, máxima portabilidade). Formatos-alvo futuros: **glTF/GLB** (Web) com fonte **FBX/blend** preservada; Roblox importa via ferramentas oficiais de glTF/FBX. Texturas finais em PNG 2K. Áudio atual: **sintetizado via WebAudio (placeholder)** — será substituído por OGG/WAV em `assets/audio/`.

## K. Matriz de portabilidade (inicial)
| Sistema | Web | Roblox | Portab. |
|---|---|---|---|
| Conteúdo (bible.ts) | TS | Luau (tabelas espelhadas) | **Alta** |
| Mapa (grade+POIs) | procedural/Three | Parts/Models via script | Alta |
| Player | controller próprio | Roblox Character + módulo | Alta |
| Veículos | física arcade TS | VehicleSeat + física Roblox | Média |
| Trânsito/NPCs | IA grade/FSM TS | PathfindingService + FSM Luau | Média |
| Missões | dados + runtime TS | mesmos dados + runtime Luau | Alta |
| Economia/Inventário | TS | Luau | Alta |
| Save | localStorage/IndexedDB | DataStore | Média |
| UI | HTML/CSS | Roblox UI nativa | Média |
| Áudio | WebAudio | SoundService | Média |
| PWA | Service Worker | n/a | Baixa |

**Decisões monitoradas (Web vs Roblox):**
- *Pointer lock / mouse look* → Web nativo; Roblox usa câmera padrão. **Alternativa portátil:** sensibilidade e FOV como dados de config (já feito).
- *Geometria procedural runtime* → excelente na Web; no Roblox o mesmo gerador roda como script de Studio que emite Parts uma única vez (mapa vira asset). **Recomendação mantida:** dados do mapa em `bible.ts`, geometria derivada por plataforma.

## L. Roadmap (versões)
v0.1 Fundação · v0.2 Primeiro Bairro · v0.3 Veículos/Trânsito · **v0.4 Vertical Slice (atual)** · v0.5 Sistemas de Mundo (rotinas ricas, propriedades, mais interiores) · v0.6 Expansão (distritos Orla do Sol e Alta Maré) · v0.7 Polimento (animações, áudio final, LOD avançado) · v0.8 Portabilidade Roblox (export de dados/mapa) · v0.9 Implementação Roblox · v1.0.

## M. Requisitos da próxima fase (v0.5)
Rotinas diárias de NPCs com horários; dano e reparo de veículos; garagem/propriedades (apartamento da tia como save-point físico); descoberta de locais no mapa; eventos aleatórios; gamepad.
