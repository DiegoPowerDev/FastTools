import ColorsBoard from "./ColorsBoard";

// Un solo componente para escritorio y móvil (antes eran dos casi duplicados)
export default function Colors({ colors, setColors, theme, textTheme, setTheme, setTextTheme, moveColor, displayColors, setDisplayColors, expanded, onToggleExpand }) {
  return (
    <ColorsBoard
      colors={colors}
      setColors={setColors}
      moveColor={moveColor}
      theme={theme}
      textTheme={textTheme}
      setTheme={setTheme}
      setTextTheme={setTextTheme}
      displayColors={displayColors}
      setDisplayColors={setDisplayColors}
      expanded={expanded}
      onToggleExpand={onToggleExpand}
    />
  );
}
