"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="wrap narrow">
      <h1>Something went wrong</h1>
      <p role="alert">The page could not be shown. Your saved records are safe. Try again, and check your internet connection if it keeps happening.</p>
      <button className="primary" onClick={reset}>Try again</button>
    </main>
  );
}
