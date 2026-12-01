import { useMemo } from "react";
import { useApp } from "../store";
import { findBlocks, type Block } from "./plantuml/blocks";
import { parseClassModel } from "./plantuml/classModel";
import { detectDiagramType, type DiagramType } from "./plantuml/detect";
import { parseSequenceModel } from "./plantuml/sequenceModel";
import type { VisualModel } from "./plantuml/svgMap";

export interface DiagramInfo {
  lines: string[];
  blocks: Block[];
  block: Block;
  blockIndex: number;
  type: DiagramType;
  model: VisualModel | null;
}

export function analyse(source: string, activeBlock: number): DiagramInfo {
  const lines = source.split("\n");
  const blocks = findBlocks(source);
  const blockIndex = Math.min(activeBlock, blocks.length - 1);
  const block = blocks[blockIndex];
  const type = detectDiagramType(block);
  let model: VisualModel | null = null;
  if (type === "class" || type === "object" || type === "deployment") model = parseClassModel(source, block, type);
  else if (type === "sequence") model = parseSequenceModel(source, block);
  return { lines, blocks, block, blockIndex, type, model };
}

export function useDiagram(): DiagramInfo {
  const source = useApp((s) => s.source);
  const activeBlock = useApp((s) => s.activeBlock);
  return useMemo(() => analyse(source, activeBlock), [source, activeBlock]);
}
