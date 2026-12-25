/** A sound wave drawn in the raised dots of tactile paving. */
const WAVE = [1, 3, 5, 3, 1];

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#ffc61a" />
      {WAVE.flatMap((dots, column) =>
        Array.from({ length: dots }, (_, row) => (
          <circle key={`${column}-${row}`} cx={32 + (column - 2) * 10.6} cy={32 + (row - (dots - 1) / 2) * 10.6} r="4.4" fill="#10161d" />
        )),
      )}
    </svg>
  );
}
