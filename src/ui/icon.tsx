import Svg, { Path } from "react-native-svg";
import { colors } from "./theme";

// One 24px stroke set for both platforms. The heart and download shapes are the web app's.
const paths = {
  heart: "M12 21 3.7 12.6C-2 6.5 6.4-.8 12 5.5 17.6-.8 26 6.5 20.3 12.6Z",
  bookmark: "M6 3.5h12V21l-6-4.5L6 21Z",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20.5 20.5",
  filters: "M3.5 7h9m5 0h3M3.5 17h3m5 0h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  close: "M6 6l12 12M18 6 6 18",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  share: "M12 15V3.5m-4 4 4-4 4 4M5 12v8.5h14V12",
  chevron: "M6 9.5l6 6 6-6",
  forward: "M9.5 6l6 6-6 6",
  back: "M14.5 6l-6 6 6 6",
  turn: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9.5M20 4.500v5h-5",
  camera: "M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4ZM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Z",
  photo: "M4 5h16v14H4ZM4 16l4.500-4.500 3.500 3.500 3-3L20 17M15.500 9.500h.01",
  print: "M7 9V3.500h10V9M7 17H4V9h16v8h-3M7 14h10v6.500H7Z",
  flag: "M5.500 21V4h12l-2.500 4.500 2.500 4.500h-12",
  pin: "M12 21s-6.500-5.800-6.500-11a6.500 6.500 0 0 1 13 0c0 5.200-6.500 11-6.500 11ZM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z",
  send: "M12 20V4.5m-6.5 6.5L12 4.5l6.5 6.5",
  message: "M4 5h16v11.500h-8.500L7 20.500v-4H4Z",
  book: "M12 6.500C10 5 7 4.500 3.500 4.500v14c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2v-14C17 4.500 14 5 12 6.500ZM12 6.500v14",
  campus: "M12 4.500 2.500 9.500 12 14.500l9.500-5ZM6.500 12v4.500c3 2.700 8 2.700 11 0V12M21.500 9.500V15",
  tag: "M3.500 11.500v-8h8l9 9-8 8ZM8 8h.01",
  attach: "M19 11.5 12 18.500a4.500 4.500 0 0 1-6.400-6.400l7.500-7.500a3 3 0 0 1 4.300 4.300l-7.400 7.400a1.500 1.500 0 0 1-2.200-2.200l6.700-6.600",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  star: "M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.400 9.800l6-.8Z",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 22, color = colors.ink, filled = false }: {
  name: IconName; size?: number; color?: string; filled?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : "none"} stroke={color}
      strokeWidth={name === "more" ? 2.8 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d={paths[name]} />
    </Svg>
  );
}
