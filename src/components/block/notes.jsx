import NotesBoard from "./NotesBoard";

// Un solo componente para escritorio y móvil (antes eran dos casi duplicados)
export default function Notes(props) {
  const { notes, setNotes, theme, textTheme, moveNotes, noteFolders, setNoteFolders, favoriteFolders, setFavoriteFolders, expanded, onToggleExpand } = props;
  return (
    <NotesBoard
      notes={notes}
      setNotes={setNotes}
      moveNotes={moveNotes}
      noteFolders={noteFolders}
      setNoteFolders={setNoteFolders}
      favoriteFolders={favoriteFolders}
      setFavoriteFolders={setFavoriteFolders}
      theme={theme}
      textTheme={textTheme}
      expanded={expanded}
      onToggleExpand={onToggleExpand}
    />
  );
}
