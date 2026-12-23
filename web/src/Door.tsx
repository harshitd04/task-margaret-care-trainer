/** Front-door style bedroom door with a memory box, as many dementia care homes use. */
export function Door({ open }: { open: boolean }) {
  return (
    <svg className={`door ${open ? "is-open" : ""}`} viewBox="0 0 640 760" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <rect x="196" y="40" width="400" height="720" fill="#f4f5f0" />
      <rect x="222" y="66" width="348" height="694" fill="#12302d" />
      <g className="leaf">
        <rect x="222" y="66" width="348" height="694" fill="#dca03a" />
        <g fill="none" stroke="#b87f22" strokeWidth="6">
          <rect x="258" y="318" width="124" height="190" /><rect x="410" y="318" width="124" height="190" />
          <rect x="258" y="560" width="124" height="158" /><rect x="410" y="560" width="124" height="158" />
        </g>
        <path d="M258 268v-60c0-60 56-104 138-104s138 44 138 104v60z" fill="#dfeceb" stroke="#b87f22" strokeWidth="6" />
        <path d="M396 104v164M296 138l100 130 100-130" stroke="#b87f22" strokeWidth="6" fill="none" />
        <g className="knocker"><circle cx="396" cy="352" r="11" fill="#5f4433" /><path d="M396 352c-26 12-26 54 0 58 26-4 26-46 0-58z" fill="none" stroke="#5f4433" strokeWidth="9" /></g>
        <rect x="350" y="524" width="92" height="20" rx="3" fill="#5f4433" />
        <circle cx="546" cy="430" r="13" fill="#5f4433" />
        <text x="396" y="304" textAnchor="middle" className="door-number">14</text>
      </g>
      {/* Memory box */}
      <g>
        <rect x="18" y="214" width="146" height="190" fill="#7b5b43" /><rect x="30" y="226" width="122" height="166" fill="#fbfbf8" />
        <rect x="42" y="240" width="98" height="52" rx="8" fill="#a63f3a" /><path d="M50 250h20v16H50zM76 250h20v16H76zM102 250h28v16h-28z" fill="#dfeceb" />
        <path d="M42 274h98" stroke="#f3f2ec" strokeWidth="4" /><circle cx="62" cy="294" r="9" fill="#16302f" /><circle cx="120" cy="294" r="9" fill="#16302f" />
        <g stroke="#7b5b43" strokeWidth="3"><path d="M36 306h110" /></g>
        <g><rect x="46" y="330" width="26" height="42" rx="3" fill="#3b7a86" /><path d="M42 326h34v7H42zM42 369h34v7H42z" fill="#b98c5c" /><path d="M46 340h26M46 348h26M46 356h26" stroke="#2c606b" strokeWidth="2" /></g>
        {[[98, 366, "#dca03a"], [120, 362, "#a63f3a"], [109, 344, "#5c7f52"], [133, 374, "#4b5a73"]].map(([x, y, c]) => (
          <g key={String(x)}><circle cx={x} cy={y} r="9" fill={String(c)} /><circle cx={Number(x) - 2.6} cy={y} r="1.5" fill="#16302f" /><circle cx={Number(x) + 2.6} cy={y} r="1.5" fill="#16302f" /></g>
        ))}
        <rect x="18" y="420" width="146" height="46" rx="3" fill="#fbfbf8" />
        <text x="91" y="450" textAnchor="middle" className="door-name">Margaret Hale</text>
      </g>
    </svg>
  );
}
