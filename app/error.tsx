"use client";

export default function Error({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  function clearAndReset() {
    localStorage.removeItem("gamja-grow-state-v2");
    localStorage.removeItem("gamja-grow-state-v1");
    reset();
  }

  return (
    <main className="safe-bottom mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center px-5 py-8 text-center">
      <section className="w-full rounded-[2rem] bg-white/82 p-6 shadow-soft">
        <img
          src="/gamja/states/default.png"
          alt="감자"
          className="mx-auto aspect-[198/222] w-full max-w-[280px] rounded-[1.5rem] object-cover"
        />
        <h1 className="mt-5 text-2xl font-black">감자가 잠깐 헷갈렸습니다.</h1>
        <p className="mt-4 text-base font-bold leading-7 text-[#6e4b40]">
          저장된 상태를 안전하게 정리하고 다시 시작할 수 있어요.
        </p>
        <button
          onClick={clearAndReset}
          className="mt-6 w-full rounded-2xl bg-[#8f5d43] px-5 py-4 text-sm font-black text-white shadow-soft active:scale-95"
        >
          감자 상태 복구
        </button>
      </section>
    </main>
  );
}
