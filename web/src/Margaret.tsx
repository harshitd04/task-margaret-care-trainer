import { useEffect, useRef } from "react";
import type { Mood } from "../../core/types.ts";
import type { Player } from "./player.ts";

const MOUTH: Record<Mood, string> = {
  withdrawn: "M778 327 Q800 317 822 328",
  guarded: "M777 324 Q800 322 823 323",
  settled: "M775 321 Q800 331 825 320",
  warm: "M770 317 Q800 340 830 316",
};

const DESCRIPTION: Record<Mood, string> = {
  withdrawn: "Margaret has turned away towards the window. Her mouth is set.",
  guarded: "Margaret is watching you carefully, not smiling.",
  settled: "Margaret is facing you and looks more at ease.",
  warm: "Margaret is smiling at you.",
};

/** Margaret in her room. Her face and posture are the only sign of how the visit is going. */
export function MargaretInRoom({ mood, player }: { mood: Mood; player: Player }) {
  const mouth = useRef<SVGEllipseElement>(null);
  const lips = useRef<SVGPathElement>(null);

  useEffect(() => {
    let frame = 0;
    let open = 0;
    const tick = () => {
      open += (player.loudness() - open) * 0.45;
      const el = mouth.current;
      if (el) {
        el.setAttribute("ry", String(open * 8.5));
        el.setAttribute("rx", String(12 + open * 3));
        el.style.opacity = open > 0.06 ? "1" : "0";
        if (lips.current) lips.current.style.opacity = open > 0.12 ? "0" : "1";
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [player]);

  return (
    <svg className={`room mood-${mood}`} viewBox="0 0 1600 700" preserveAspectRatio="xMidYMid slice" role="img" aria-label={DESCRIPTION[mood]}>
      <defs>
        <clipPath id="pane"><rect x="196" y="92" width="308" height="336" /></clipPath>
        <clipPath id="eyeL"><ellipse cx="770" cy="262" rx="13" ry="9.5" /></clipPath>
        <clipPath id="eyeR"><ellipse cx="830" cy="262" rx="13" ry="9.5" /></clipPath>
        <pattern id="paper" width="64" height="64" patternUnits="userSpaceOnUse">
          <path d="M16 38V18M16 30c-7 0-9-5-9-9 6 0 9 4 9 9zM16 25c6 0 8-4 8-8-5 0-8 3-8 8zM48 70V50M48 62c-7 0-9-5-9-9 6 0 9 4 9 9zM48 57c6 0 8-4 8-8-5 0-8 3-8 8z" fill="none" stroke="#a9bfb6" strokeWidth="1.5" />
        </pattern>
      </defs>

      {/* Wall */}
      <rect width="1600" height="700" fill="#bccdc5" />
      <rect width="1600" height="470" fill="url(#paper)" />
      <rect y="470" width="1600" height="230" fill="#8ea9a0" />
      <rect y="464" width="1600" height="13" fill="#eef0ea" />

      {/* Window and bird table */}
      <rect x="176" y="72" width="348" height="376" fill="#f4f5f0" />
      <g clipPath="url(#pane)">
        <rect x="196" y="92" width="308" height="336" fill="#dcebee" />
        <path d="M196 330q70-44 150-20t158-26v150H196z" fill="#9dbb8d" />
        <path d="M196 372q120-34 308-8v70H196z" fill="#7fa275" />
        <g fill="#6f8f68"><circle cx="232" cy="292" r="36" /><circle cx="268" cy="306" r="26" /></g>
        <g fill="#7b5b43">
          <rect x="396" y="292" width="9" height="140" />
          <rect x="352" y="284" width="97" height="9" />
          <path d="M350 236 400 206l51 30z" />
          <rect x="360" y="236" width="5" height="50" /><rect x="436" y="236" width="5" height="50" />
        </g>
        <g className="robin">
          <path d="M386 284c-9-2-13-10-9-18 4-8 15-10 21-3l12 13-13 7z" fill="#6e5a49" />
          <path d="M378 268c-3 8 2 15 10 15 5 0 7-6 5-11s-10-9-15-4z" fill="#cf5a34" />
          <circle cx="386" cy="264" r="1.7" fill="#16302f" /><path d="m377 265-6 1 6 2z" fill="#16302f" />
        </g>
      </g>
      <g fill="#f4f5f0"><rect x="344" y="92" width="11" height="336" /><rect x="196" y="238" width="308" height="9" /></g>
      <rect x="160" y="444" width="380" height="17" fill="#fbfbf8" />
      <path d="M128 52h92c4 130-10 270-46 396h-46z" fill="#d98f52" />
      <path d="M574 52h-92c-4 130 10 270 46 396h46z" fill="#d98f52" />
      <g stroke="#bf7740" strokeWidth="3" fill="none"><path d="M152 60c2 140 0 260-6 384M182 60c4 130-4 260-22 380M550 60c-2 140 0 260 6 384M520 60c-4 130 4 260 22 380" /></g>
      <rect x="108" y="42" width="486" height="11" rx="5" fill="#7b5b43" />

      {/* Ron, and the clock */}
      <g>
        <rect x="1122" y="120" width="132" height="158" fill="#7b5b43" /><rect x="1133" y="131" width="110" height="136" fill="#e9e2cf" />
        <path d="M1150 267c0-34 16-50 38-50s38 16 38 50z" fill="#3b5568" /><circle cx="1188" cy="190" r="24" fill="#d9ab8a" />
        <path d="M1160 180c2-20 14-27 28-27s26 7 28 27c-18-5-38-5-56 0z" fill="#2b3f4e" /><path d="M1158 183c18-7 42-7 60 0-18 3-42 3-60 0z" fill="#16302f" />
        <path d="M1179 201q9 6 18 0" stroke="#7a4a35" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
      <g>
        <circle cx="1398" cy="164" r="50" fill="#16302f" /><circle cx="1398" cy="164" r="43" fill="#fbfbf8" />
        <g stroke="#16302f" strokeLinecap="round"><path d="M1398 164 1378 146" strokeWidth="6" /><path d="M1398 164l28 15" strokeWidth="4" /><path d="M1398 127v7M1398 194v7M1361 164h7M1428 164h7" strokeWidth="3" /></g>
      </g>

      {/* Side table: lamp, tea, and the button jar from Pollard's */}
      <g>
        <path d="M1104 292h112l26 104h-164z" fill="#efd9a0" /><rect x="1152" y="396" width="15" height="118" fill="#7b5b43" /><ellipse cx="1160" cy="516" rx="42" ry="9" fill="#5f4433" />
        <rect x="1056" y="518" width="384" height="19" rx="3" fill="#8a6549" /><rect x="1084" y="537" width="16" height="170" fill="#6f4f39" /><rect x="1396" y="537" width="16" height="170" fill="#6f4f39" />
        <path d="M1226 474h62v26c0 12-10 20-22 20h-18c-12 0-22-8-22-20z" fill="#fbfbf8" /><path d="M1288 482c18-3 20 22-2 24" fill="none" stroke="#fbfbf8" strokeWidth="6" /><ellipse cx="1257" cy="474" rx="31" ry="6" fill="#a8683c" />
        <path d="M1226 488h62" stroke="#3b7a86" strokeWidth="4" />
        <rect x="1330" y="430" width="74" height="90" rx="12" fill="#dfeceb" /><rect x="1336" y="416" width="62" height="17" rx="4" fill="#a63f3a" />
        {BUTTONS.map(([x, y, colour]) => (
          <g key={`${x}-${y}`}><circle cx={x} cy={y} r="8.5" fill={colour} /><circle cx={x - 2.4} cy={y} r="1.3" fill="#16302f" /><circle cx={x + 2.4} cy={y} r="1.3" fill="#16302f" /></g>
        ))}
      </g>

      {/* Armchair */}
      <path d="M582 700V318c0-120 78-208 218-208s218 88 218 208v382z" fill="#1f5650" />
      <path d="M628 700V330c0-96 62-172 172-172s172 76 172 172v370z" fill="#2a6a62" />
      <g fill="#1a4641"><circle cx="690" cy="318" r="5" /><circle cx="910" cy="318" r="5" /></g>

      <g className="body">
        {/* Skirt, blouse, cardigan */}
        <path d="M640 700c4-50 40-76 160-76s156 26 160 76z" fill="#4b5a73" />
        <path d="M752 380h96l26 270H726z" fill="#f3f2ec" />
        <path d="M770 326h60v74c0 18-13 30-30 30s-30-12-30-30z" fill="#dba888" />
        <path d="M762 384c10 24 22 38 38 46-14 8-26 8-38 0-10-14-10-32 0-46zM838 384c-10 24-22 38-38 46 14 8 26 8 38 0 10-14 10-32 0-46z" fill="#fff" />
        <path d="M764 388c-56 12-104 28-120 70-16 44-24 138-22 206h136c14-96 14-196 6-276z" fill="#dca03a" />
        <path d="M836 388c56 12 104 28 120 70 16 44 24 138 22 206H842c-14-96-14-196-6-276z" fill="#dca03a" />
        <path d="M764 388c8 80 8 180-6 276M836 388c-8 80-8 180 6 276" stroke="#b87f22" strokeWidth="5" fill="none" />
        <g fill="#a63f3a"><circle cx="771" cy="478" r="6" /><circle cx="771" cy="532" r="6" /><circle cx="768" cy="586" r="6" /></g>
        <path d="M676 520c-6 44-4 82 8 112M924 520c6 44 4 82-8 112" stroke="#b87f22" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* Hands, one over the other */}
        <path d="M700 622c30-10 64-6 98 8 18 8 22 24 6 30-34 8-72 6-104-2z" fill="#e6b899" />
        <path d="M902 616c-32-10-70-6-104 10-16 8-18 26 0 32 36 8 74 6 104-4z" fill="#edc3a6" />
        <path d="M806 634c14-6 28-9 42-10M804 646c14-4 28-6 42-6" stroke="#c98f6e" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <rect x="826" y="621" width="8" height="19" rx="3" transform="rotate(14 830 630)" fill="#e8c04c" />
        <path d="M640 600c-6 40 10 66 62 66l10-52zM960 600c6 40-10 66-62 66l-8-54z" fill="#dca03a" />
      </g>

      {/* Chair arms, in front of her sleeves */}
      <g>
        <path d="M560 700V566c0-30 18-48 44-48s46 18 46 48v134z" fill="#1f5650" /><path d="M950 700V566c0-30 20-48 46-48s44 18 44 48v134z" fill="#1f5650" />
        <path d="M578 700V570c0-20 10-32 27-32s28 12 28 32v130M967 700V570c0-20 11-32 28-32s27 12 27 32v130" fill="none" stroke="#2a6a62" strokeWidth="4" />
      </g>

      <g className="head">
        {/* Set hair */}
        <g fill="#dfe0dc">{CURLS_BACK.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}</g>
        <ellipse cx="724" cy="272" rx="11" ry="17" fill="#dba888" /><ellipse cx="876" cy="272" rx="11" ry="17" fill="#dba888" />
        <circle cx="723" cy="293" r="5" fill="#fbfbf8" /><circle cx="877" cy="293" r="5" fill="#fbfbf8" />
        <path d="M726 250c0-52 30-82 74-82s74 30 74 82c0 62-26 112-74 112s-74-50-74-112z" fill="#edc3a6" />
        <g fill="#eff0ec">{CURLS_FRONT.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}</g>
        <g stroke="#cfd1cb" strokeWidth="2.6" fill="none" strokeLinecap="round"><path d="M744 196q12-14 28-8M790 180q16-10 28 2M836 190q16 0 20 14" /></g>

        <g className="face">
          <g className="cheeks" fill="#e39a80"><ellipse cx="752" cy="298" rx="15" ry="9" /><ellipse cx="848" cy="298" rx="15" ry="9" /></g>
          <g stroke="#cf9a7a" strokeWidth="2.4" fill="none" strokeLinecap="round">
            <path d="M778 222q22-5 44 0M784 213q16-3 32 0" />
            <path d="M740 262l-8-4M740 268l-9 1M860 262l8-4M860 268l9 1" />
            <path d="M772 304q-8 9-9 19M828 304q8 9 9 19" />
            <path d="M760 281q10 5 20 1M820 282q10 4 20-1" />
          </g>
          <Eye side="L" x={770} /><Eye side="R" x={830} />
          <g stroke="#7d5a3e" strokeWidth="3.4" fill="none">
            <rect x="748" y="243" width="44" height="38" rx="15" /><rect x="808" y="243" width="44" height="38" rx="15" /><path d="M792 259q8-6 16 0M748 257l-20-4M852 257l20-4" />
          </g>
          <g stroke="#b9b5ab" strokeWidth="5.5" strokeLinecap="round" fill="none">
            <path className="brow brow-l" d="M751 235q17-9 36-2" /><path className="brow brow-r" d="M813 233q19-7 36 2" />
          </g>
          <path d="M799 266c-2 14-8 22-9 29 0 7 16 8 21 2" stroke="#c4866a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path ref={lips} className="lips" d={MOUTH[mood]} style={{ d: `path("${MOUTH[mood]}")` } as React.CSSProperties} stroke="#a9554b" strokeWidth="5" fill="none" strokeLinecap="round" />
          <ellipse ref={mouth} cx="800" cy="326" rx="13" ry="0" fill="#7a2f2d" stroke="#a9554b" strokeWidth="3.5" style={{ opacity: 0 }} />
        </g>
      </g>
    </svg>
  );
}

function Eye({ side, x }: { side: "L" | "R"; x: number }) {
  return (
    <g clipPath={`url(#eye${side})`}>
      <ellipse cx={x} cy="262" rx="13" ry="9.5" fill="#fdfcf8" />
      <g className="gaze"><circle cx={x} cy="262" r="6.6" fill="#5f7f8c" /><circle cx={x} cy="262" r="3.3" fill="#16302f" /><circle cx={x + 2.2} cy="259.6" r="1.4" fill="#fff" /></g>
      <g className="lid"><g className="blink"><rect x={x - 16} y="232" width="32" height="22" fill="#e0ae8f" /></g></g>
    </g>
  );
}

const CURLS_BACK = [
  [730, 236, 30], [724, 206, 28], [742, 178, 30], [772, 158, 32], [806, 152, 34], [838, 162, 31],
  [864, 184, 29], [878, 212, 27], [872, 240, 29],
] as const;
const CURLS_FRONT = [
  [742, 208, 20], [760, 190, 21], [784, 178, 21], [810, 176, 21], [836, 186, 20], [856, 206, 19], [734, 230, 13], [866, 230, 13],
] as const;
const BUTTONS = [
  [1344, 508, "#dca03a"], [1362, 509, "#a63f3a"], [1381, 507, "#3b7a86"], [1392, 494, "#f3f2ec"], [1352, 492, "#5c7f52"],
  [1372, 491, "#dca03a"], [1343, 476, "#3b7a86"], [1362, 474, "#f3f2ec"], [1384, 477, "#a63f3a"],
] as const;
