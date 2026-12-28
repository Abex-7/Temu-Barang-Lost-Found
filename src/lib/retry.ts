/** Error sementara (sinyal putus, timeout, server sibuk) yang layak dicoba ulang. */
export class ErrorJaringan extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErrorJaringan";
  }
}

/**
 * Status 0/kosong = tidak ada respons (sinyal putus).
 * 408, 429, 5xx = gangguan sementara. Sisanya = permanen.
 */
export function statusBolehDiulang(status?: number): boolean {
  return !status || status === 408 || status === 429 || status >= 500;
}

export interface OpsiRetry {
  maksPercobaan?: number;
  jedaAwalMs?: number;
  timeoutMs?: number;
  onRetry?: (percobaanKe: number, maksPercobaan: number) => void;
}

const tunggu = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Membatasi waktu tunggu sebuah promise agar tidak menggantung tanpa batas. */
export function denganTimeout<T>(janji: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const batas = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new ErrorJaringan("Server tidak merespons (timeout).")),
      ms
    );
  });
  return Promise.race([janji, batas]).finally(() => clearTimeout(timer));
}

/**
 * Menjalankan operasi async dengan timeout per percobaan, exponential backoff (1s, 2s, 4s),
 * dan jitter acak. Hanya ErrorJaringan yang diulang; error permanen langsung diteruskan.
 */
export async function denganRetry<T>(
  operasi: () => Promise<T>,
  {
    maksPercobaan = 4,
    jedaAwalMs = 1000,
    timeoutMs = 15000,
    onRetry,
  }: OpsiRetry = {}
): Promise<T> {
  for (let ke = 1; ; ke++) {
    try {
      return await denganTimeout(operasi(), timeoutMs);
    } catch (err) {
      // Error permanen percuma diulang
      if (!(err instanceof ErrorJaringan) || ke >= maksPercobaan) throw err;

      // 1s, 2s, 4s + jitter
      const jeda = jedaAwalMs * 2 ** (ke - 1);
      await tunggu(jeda + Math.random() * jeda * 0.3);
      onRetry?.(ke + 1, maksPercobaan);
    }
  }
}
