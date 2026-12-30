// Iconos de las herramientas: una sola familia (Phosphor, estilo duotono)
// para que todos tengan el mismo trazo y se reconozcan de un vistazo.
// Los usan las dos barras (visitante y cuenta).
import {
  NotepadIcon,
  CalculatorIcon,
  EyedropperIcon,
  ImagesSquareIcon,
  LinkSimpleIcon,
  PaletteIcon,
  CropIcon,
  QrCodeIcon,
  PlugsConnectedIcon,
  KeyIcon,
  FilmSlateIcon,
  BinocularsIcon,
  FilePdfIcon,
  LayoutIcon,
  PuzzlePieceIcon,
  VaultIcon,
  CurrencyCircleDollarIcon,
  GradientIcon,
  SelectionBackgroundIcon,
  WebcamIcon,
  MicrophoneIcon,
  BracketsCurlyIcon,
  AddressBookIcon,
  WebhooksLogoIcon,
  TimerIcon,
  GaugeIcon,
} from "@phosphor-icons/react";

const ICONS = {
  header: LayoutIcon,
  notes: NotepadIcon,
  calculator: CalculatorIcon,
  colorpicker: EyedropperIcon,
  conversor: ImagesSquareIcon,
  links: LinkSimpleIcon,
  colors: PaletteIcon,
  editor: CropIcon,
  qr: QrCodeIcon,
  apiTester: PlugsConnectedIcon,
  jwt: KeyIcon,
  videoTrimmer: FilmSlateIcon,
  webanalyzer: BinocularsIcon,
  pdf: FilePdfIcon,
  vault: VaultIcon,
  currency: CurrencyCircleDollarIcon,
  gradients: GradientIcon,
  bgremove: SelectionBackgroundIcon,
  studio: WebcamIcon,
  voice: MicrophoneIcon,
  datos: BracketsCurlyIcon,
  contacts: AddressBookIcon,
  webhooks: WebhooksLogoIcon,
  timer: TimerIcon,
  speed: GaugeIcon,
};

// Etiqueta corta bajo el icono (el nombre completo sigue en el tooltip)
export const TOOL_SHORT = {
  notes: "Notas",
  calculator: "Calc",
  colorpicker: "Gotero",
  conversor: "Convertir",
  links: "Enlaces",
  colors: "Colores",
  editor: "Recortar",
  qr: "QR",
  apiTester: "API",
  jwt: "JWT",
  videoTrimmer: "Video",
  webanalyzer: "Web",
  pdf: "PDF",
  vault: "Baúl",
  currency: "Divisas",
  gradients: "Degradado",
  bgremove: "Sin fondo",
  studio: "Estudio",
  voice: "Voz",
  datos: "JSON",
  contacts: "Contactos",
  webhooks: "Webhooks",
  timer: "Tiempo",
  speed: "Velocidad",
};

export function ToolIcon({ label, size = 28 }) {
  const Icon = ICONS[label] ?? PuzzlePieceIcon;
  return <Icon size={size} weight="duotone" aria-hidden />;
}

// Contenido del botón de herramienta: icono + etiqueta corta
export function ToolGlyph({ label }) {
  return (
    <span className="flex flex-col items-center justify-center gap-0.5 leading-none">
      <ToolIcon label={label} size={28} />
      <span className="max-w-[52px] truncate font-mono text-[8px] font-bold uppercase tracking-wider opacity-80">
        {TOOL_SHORT[label] ?? label}
      </span>
    </span>
  );
}
