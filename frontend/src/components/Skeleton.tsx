export function Skeleton({ 
  width, 
  height, 
  borderRadius = "var(--radius-sm)", 
  style = {} 
}: { 
  width?: string | number, 
  height?: string | number, 
  borderRadius?: string | number,
  style?: React.CSSProperties 
}) {
  return (
    <div 
      className="skeleton" 
      style={{ 
        width: width ?? "100%", 
        height: height ?? 20, 
        borderRadius,
        ...style 
      }} 
    />
  );
}
