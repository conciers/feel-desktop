import type { InputHTMLAttributes, CSSProperties } from "react";
export function FlatRange({
  value,
  min = 0,
  max = 100,
  className = "",
  style,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const progress = Math.max(
    0,
    Math.min(
      100,
      ((Number(value) - Number(min)) / (Number(max) - Number(min) || 1)) * 100,
    ),
  );
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      className={`feel-range ${className}`}
      style={{ ...style, "--range-progress": `${progress}%` } as CSSProperties}
    />
  );
}
