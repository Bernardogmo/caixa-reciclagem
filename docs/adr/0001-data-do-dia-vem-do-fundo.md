# A data do dia é escolhida ao registrar o fundo de caixa

**Status:** aceito

Ao registrar o fundo de caixa, o gestor escolhe a **data do dia** — sugerida como a próxima data útil e ajustável para feriados e recessos — e o dia nasce vinculado a essa data. Antes, o aplicativo abria o dia sempre com a data de hoje e guardava o fundo do dia seguinte num campo solto do meta, sem data; abrir o dia numa segunda depois de fechar a segunda sobrescrevia o registro da segunda. A escolha é feita na abertura (e não no fechamento) porque só na abertura se sabe qual dia está começando, e datas ocupadas são recusadas para que nenhum registro existente seja alterado. O dia fechado fica imutável no banco; a última exceção é a **correção da data**, que move o dia inteiro (fundo, lançamentos e fechamento) para outra data sem reabri-lo.

## Consequências

- Não existe mais "fundo pendente" entre o fechamento e a abertura: o fundo e a data são definidos num ato só.
- Dias são identificados pela data escolhida, não pela data do relógio; dois dias com a mesma data são impossíveis.
- Corrigir a data de um dia move o documento no banco: assinaturas apontando para a data antiga param de receber o dia, e alterações feitas por outro aparelho na data antiga são recusadas.
