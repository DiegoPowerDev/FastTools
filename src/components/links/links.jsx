import LinksBoard from "./LinksBoard";

// Un solo componente para escritorio y móvil (antes eran dos casi duplicados)
export default function Links({ links, setLinks, theme, textTheme, setDisplayLinks, displayLinks, moveLink }) {
  return (
    <LinksBoard
      links={links}
      setLinks={setLinks}
      moveLink={moveLink}
      theme={theme}
      textTheme={textTheme}
      displayLinks={displayLinks}
      setDisplayLinks={setDisplayLinks}
    />
  );
}
