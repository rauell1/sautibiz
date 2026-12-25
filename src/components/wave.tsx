/** A voice drawn in raised dots. The shape follows the words, so every sentence looks a little different. */
export function Wave({ text }: { text: string }) {
  const columns = Math.min(26, Math.max(5, Math.round(text.length / 2.2)));
  const heights = Array.from({ length: columns }, (_, i) => {
    const swell = Math.sin((Math.PI * (i + 0.5)) / columns);
    const letter = text.charCodeAt(Math.floor((i / columns) * text.length)) || 97;
    return 1 + Math.round(swell * (2 + ((letter * 7) % 6)));
  });
  return (
    <svg className="wave" viewBox={`0 0 ${columns * 10} 80`} aria-hidden="true" fill="currentColor">
      {heights.map((height, column) =>
        Array.from({ length: height }, (_, row) => (
          <circle key={`${column}-${row}`} cx={column * 10 + 5} cy={40 + (row - (height - 1) / 2) * 10} r="3.6" />
        )),
      )}
    </svg>
  );
}
