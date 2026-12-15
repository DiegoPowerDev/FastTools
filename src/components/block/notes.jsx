import NotesBoard from "./NotesBoard";

// Un solo componente para escritorio y móvil (antes eran dos casi duplicados)
export default function Notes({ notes, setNotes, theme, textTheme, moveNotes, noteFolders, setNoteFolders }) {
  return (
    <NotesBoard
      notes={notes}
      setNotes={setNotes}
      moveNotes={moveNotes}
      noteFolders={noteFolders}
      setNoteFolders={setNoteFolders}
      theme={theme}
      textTheme={textTheme}
    />
  );
}
