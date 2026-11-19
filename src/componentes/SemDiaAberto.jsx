// Funcionário sem dia aberto: só o gestor abre o dia, então a tela só orienta.
export default function SemDiaAberto() {
  return (
    <>
      <h1 className="tela-titulo">Sem dia aberto</h1>
      <p className="vazio">Comunique o admin para abrir o dia.</p>
    </>
  );
}
