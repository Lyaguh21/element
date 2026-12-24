import { Box } from "@mantine/core";
import { useEffect, useRef } from "react";
import renderMathInElement from "katex/contrib/auto-render";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";
import styles from "./formula-text.module.css";

export function FormulaText({
  value,
  inline = false,
}: {
  value: string;
  inline?: boolean;
}) {
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    target.textContent = value;
    if (!value.includes("$") && !value.includes("\\")) return;
    renderMathInElement(target, {
      preProcess: (math) =>
        math.replace(/(\\(?:text|mathrm)\{(?:[A-Z][a-z]?)+\})\\_(?=\d|\{\d+\})/gu, "$1_"),
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false },
        { left: "$", right: "$", display: false },
      ],
      trust: false,
      throwOnError: false,
      strict: "ignore",
      maxExpand: 100,
      maxSize: 12,
    });
  }, [value]);

  return (
    <Box
      component="span"
      ref={element}
      className={styles.content}
      display={inline ? "inline" : "block"}
    />
  );
}
