import { useEffect, useRef, useState } from "react";
import { PROVIDERS } from "../../core/keys.ts";
import { forgetKey, saveKey, savedKey } from "./key.ts";

/** Where a visitor to the hosted version adds, changes or removes their own key. */
export function KeySettings({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = savedKey();
  const [draft, setDraft] = useState("");
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => dialog.current?.showModal(), []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setProblem("");
    try {
      await saveKey(draft);
      dialog.current?.close();
    } catch (error) {
      setProblem((error as Error).message);
      setChecking(false);
    }
  };

  return (
    <dialog ref={dialog} className="key-settings" onClose={onClose} aria-labelledby="key-title">
      <form onSubmit={save}>
        <h2 id="key-title">Your OpenRouter or OpenAI key</h2>
        <input
          type="password" aria-labelledby="key-title" autoComplete="off" spellCheck={false} autoFocus
          placeholder={saved ? `${PROVIDERS[saved.provider].title} key ending ${saved.key.slice(-4)}` : "sk-…"}
          value={draft} onChange={(e) => setDraft(e.target.value)}
        />
        {problem && <p className="problem" role="alert">{problem}</p>}
        <p className="promise">Stays in this tab and is forgotten when you close it. We never see it.</p>
        <div className="row">
          <button className="primary" disabled={checking || !draft.trim()}>{checking ? "Checking" : "Use this key"}</button>
          {saved && <button type="button" onClick={() => { forgetKey(); dialog.current?.close(); }}>Forget key</button>}
          <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
        <ul className="get-key">
          {Object.values(PROVIDERS).map((p) => (
            <li key={p.title}><a href={p.getKey} target="_blank" rel="noreferrer">Get an {p.title} key</a> about {p.perVisit} a visit</li>
          ))}
        </ul>
      </form>
    </dialog>
  );
}
