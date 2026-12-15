import NotesBoard from "./NotesBoard";

// Un solo componente para escritorio y móvil (antes eran dos casi duplicados)
export default function Notes({ notes, setNotes, theme, textTheme, moveNotes }) {
  return <NotesBoard notes={notes} setNotes={setNotes} moveNotes={moveNotes} theme={theme} textTheme={textTheme} />;
}
