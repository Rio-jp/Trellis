import { useEffect, useRef } from "react";
import { configureEditor, createEditor } from "../lib/editorBridge";
import { useApp } from "../store";

export function CodeEditor() {
  const ref = useRef<HTMLDivElement>(null);
  const wordWrap = useApp((s) => s.settings.wordWrap);
  const fontSize = useApp((s) => s.settings.fontSize);

  useEffect(() => {
    if (ref.current) createEditor(ref.current);
  }, []);

  useEffect(() => configureEditor({ wordWrap, fontSize }), [wordWrap, fontSize]);

  return <div className="code-editor" ref={ref} />;
}
