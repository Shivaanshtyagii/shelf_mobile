import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

const eyes = [23, 49];

/** The web app's Study Buddy, used where there is nothing else to show. */
export function Owl({ mood = "curious", size = 104, blinking = false }: { mood?: "curious" | "sleep" | "happy" | "alert"; size?: number; blinking?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" fill="#1b5242" accessible={false}>
      <Ellipse cx="36" cy="66" rx="28" ry="3" fill="#d5e7dd" />
      <Rect x="10" y="26" width="52" height="38" rx="19" />
      <Path d="M36 17Q33 3 20 4Q22 15 36 17M36 17Q36 1 51 2Q49 14 36 17" fill="#589d70" />
      <Path d="M9 31L8 10L23 16Q36 10 49 16L64 10L63 31Q66 54 36 55Q6 54 9 31" fill="#2f6f5b" />
      <Path d="M36 24C9 5 0 49 36 51C72 49 63 5 36 24" fill="#e8f2ec" />
      <Path d="M32 38L36 44L40 38" fill="#e9a747" />
      <Path d="M32 31H40" stroke="#163e33" strokeWidth="2" />
      {eyes.map(x => (
        <G key={x} transform={`translate(${x} 31)`}>
          <Circle r="10.6" fill="#f7faf8" stroke="#163e33" strokeWidth="2.4" />
          {mood === "sleep" || blinking
            ? <Path d="M-5 0Q0 6 5 0" fill="none" stroke="#163e33" strokeWidth="2.5" strokeLinecap="round" />
            : mood === "happy" ? <Path d="M-5 2Q0 -5 5 2" fill="none" stroke="#163e33" strokeWidth="2.5" strokeLinecap="round" />
            : <><Circle r={mood === "alert" ? 7.4 : 6} /><Circle cx="-1.5" cy="-1.5" r="1.6" fill="white" /></>}
        </G>
      ))}
      <Path d="M12 46Q24 43 36 50Q48 43 60 46V62Q48 60 36 66Q24 60 12 62Z" fill="#f7faf8" stroke="#1b5242" strokeWidth="2" />
      <Path d="M36 50V65M17 52L30 54M17 56L27 58M42 54L55 52" stroke="#94b9a5" strokeWidth="1.6" />
      <Path d="M48 46V58L51 55L54 58V45" fill="#e9a747" />
    </Svg>
  );
}
