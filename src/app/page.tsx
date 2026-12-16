import { AppLoader } from "@/components/AppLoader";

export default function Page() {
  return (
    <main>
      <h1>Chord Finder</h1>
      <AppLoader />
      <noscript>Chord Finder needs JavaScript.</noscript>
    </main>
  );
}
