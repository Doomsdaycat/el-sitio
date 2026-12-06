// Indice d'armure : le chiffre dans un petit bouclier, partout pareil (armure, heaume, total).
// Le chiffre est dessiné dans le bouclier, au centre de sa partie large (pas du carré qui
// l'entoure, qui tomberait trop bas à cause de la pointe). Pas d'infobulle (choix d'Antoine) : l'aide sert aux lecteurs d'écran.

export function Bouclier(props: { indice: number; aide: string; eteint?: boolean }) {
  const { indice, aide, eteint = false } = props;
  return (
    <span className={eteint ? "bouclier eteint" : "bouclier"} role="img" aria-label={aide}>
      <svg viewBox="0 0 22 24" width="22" height="24" aria-hidden="true">
        <path d="M11 1.5 L20 4.5 V11 C20 16.5 16.2 20.6 11 22.5 C5.8 20.6 2 16.5 2 11 V4.5 Z" />
        <text x="11" y="11.5" textAnchor="middle" dominantBaseline="central">
          {indice}
        </text>
      </svg>
    </span>
  );
}
