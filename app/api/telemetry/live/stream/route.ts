import { NextRequest } from "next/server";
import { findFocusGrandPrix, GRAND_PRIX_LIST, getDynamicGrandPrixList } from "@/lib/grand-prix";
import { getSignalRLiveDelta, subscribeSignalRUpdates } from "@/lib/api/f1-signalr-live";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 25;

function resolveTargetGP(gpId?: string | null, roundParam?: number) {
  const list = getDynamicGrandPrixList();
  if (gpId || roundParam !== undefined) {
    const match =
      list.find((g) => (gpId && g.id === gpId) || (roundParam !== undefined && g.round === roundParam)) ||
      (gpId ? GRAND_PRIX_LIST.find((g) => g.id === gpId) : undefined);
    if (match) return match;
  }
  return findFocusGrandPrix(list);
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const gpId = sp.get("gpId");
  const roundRaw = sp.get("round");
  const roundParam = roundRaw ? Number(roundRaw) : undefined;
  const gp = resolveTargetGP(gpId, Number.isFinite(roundParam) ? roundParam : undefined);

  const encoder = new TextEncoder();
  let closed = false;
  let unsub: (() => void) | null = null;
  let smoothTimer: ReturnType<typeof setInterval> | null = null;
  let keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (unsub) {
          unsub();
          unsub = null;
        }
        if (smoothTimer) {
          clearInterval(smoothTimer);
          smoothTimer = null;
        }
        if (keepAliveTimer) {
          clearInterval(keepAliveTimer);
          keepAliveTimer = null;
        }
        try {
          controller.close();
        } catch {}
      };

      req.signal.addEventListener("abort", cleanup);

      let inFlight = false;
      const pushSnapshot = async () => {
        if (closed || inFlight) return;
        inFlight = true;
        try {
          const delta = await getSignalRLiveDelta(gp);
          if (closed) return;
          if (delta) {
            const payload = `data: ${JSON.stringify(delta)}\n\n`;
            controller.enqueue(encoder.encode(payload));
          }
        } catch {
          // Transient serialization or socket error; keep stream alive
        } finally {
          inFlight = false;
        }
      };

      await pushSnapshot();
      if (closed) return;

      unsub = subscribeSignalRUpdates(() => {
        void pushSnapshot();
      });

      // Gentle 900ms interpolation pulse keeps positions flowing smoothly on long straights
      smoothTimer = setInterval(() => {
        void pushSnapshot();
      }, 900);

      keepAliveTimer = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          cleanup();
        }
      }, 15000);
    },
    cancel() {
      closed = true;
      if (unsub) {
        unsub();
        unsub = null;
      }
      if (smoothTimer) {
        clearInterval(smoothTimer);
        smoothTimer = null;
      }
      if (keepAliveTimer) {
        clearInterval(keepAliveTimer);
        keepAliveTimer = null;
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
