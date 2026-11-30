import { FileCode2, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { activateTab, closeTab, moveTab, tabTitle } from "../lib/documents";
import { useT } from "../lib/i18n";
import { isTabDirty, useApp } from "../store";
import { useSortable } from "./sortable";

/** VS Code-style document tabs: click to switch, middle-click to close, drag to reorder. */
export function TabBar() {
  const t = useT();
  const docs = useApp((s) => s.docs);
  const activeDocId = useApp((s) => s.activeDocId);
  const filePath = useApp((s) => s.filePath);
  // Subscribe to the live dirty state of the active tab.
  const liveDirty = useApp((s) => s.source !== s.savedSource);
  const state = useApp.getState();
  const stripRef = useRef<HTMLDivElement | null>(null);
  const sort = useSortable({ axis: "x", onMove: (from, to) => moveTab(docs[from].id, to) });

  // Keep the active tab visible.
  useEffect(() => {
    stripRef.current?.querySelector(".tab.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeDocId]);

  return (
    <div className="tabbar" role="tablist" aria-label={t("tabs.aria")}>
      <div
        className="tab-strip"
        ref={(el) => {
          stripRef.current = el;
          sort.container.current = el;
        }}
        onWheel={(e) => {
          if (stripRef.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) stripRef.current.scrollLeft += e.deltaY;
        }}
        onDoubleClick={(e) => {
          if (e.target === e.currentTarget) useApp.getState().setDialog("new");
        }}
      >
        {docs.map((d, i) => {
          const active = d.id === activeDocId;
          const dirty = active ? liveDirty : isTabDirty(state, d);
          const title = tabTitle(d, filePath, activeDocId);
          const path = active ? filePath : d.path;
          const item = sort.itemProps(i);
          return (
            <div key={d.id} className="tab-slot">
              {sort.markerBefore(i) && <div className="tab-marker" />}
              <div
                {...item}
                role="tab"
                aria-selected={active}
                className={`tab ${active ? "active" : ""} ${dirty ? "dirty" : ""} ${item.className}`}
                title={path ?? title}
                onClick={() => activateTab(d.id)}
                onAuxClick={(e) => {
                  if (e.button === 1) closeTab(d.id);
                }}
                onMouseDown={(e) => {
                  if (e.button === 1) e.preventDefault();
                }}
              >
                <FileCode2 size={14} className="tab-icon" />
                <span className="tab-title">{title}</span>
                <button
                  className="tab-close"
                  title={dirty ? t("tabs.closeDirty") : t("tabs.close")}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(d.id);
                  }}
                >
                  <span className="tab-dot" />
                  <X size={14} className="tab-x" />
                </button>
              </div>
            </div>
          );
        })}
        {sort.markerAtEnd(docs.length) && <div className="tab-marker" />}
      </div>
      <button className="tab-new" title={t("tabs.new")} onClick={() => useApp.getState().setDialog("new")}>
        <Plus size={15} />
      </button>
    </div>
  );
}
