import { ResultScreen } from "@/components/result/ResultScreen";

export const metadata = { title: "Hasil | TTS LALA" };

export default async function SelesaiPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4 py-8">
      <ResultScreen sessionId={sessionId} />
    </main>
  );
}
