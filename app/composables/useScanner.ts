import { io, type Socket } from "socket.io-client";

export type ScanResult = {
  status: "valid" | "alreadyScanned" | "notFound" | "error";
  message: string;
  name?: string;
  kelas?: string;
  scannedAt?: Date;
  final?: boolean;
};
type Update = { latestVersion: string; description: string };

// State global (sama seperti service di React Native)
const gate = reactive({
  blocked: false,
  reason: "",
  online: true,
  update: null as Update | null,
  active: true,
  known: false,
  checking: false,
});
const blocker = computed(() =>
  !gate.online ? "offline" : gate.update ? "update" : gate.blocked ? "blocked" : !gate.active ? "inactive" : null,
);

let started = false;
let stats: Socket | undefined;
let poll: ReturnType<typeof setTimeout> | undefined;

// crypto.randomUUID tidak ada di http://IP-lokal, jadi pakai Math.random
// hwId jadi kunci persetujuan perangkat, jadi harus acak secara kriptografis
const randomId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
function hwId() {
  let id = localStorage.getItem("hwId");
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    id = `web-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
    localStorage.setItem("hwId", id);
  }
  return id;
}

export function useScanner() {
  const config = useRuntimeConfig().public;
  const version = String(config.appVersion);
  const scannerKey = String(config.scannerKey);
  const base = String(config.socketUrl || "").replace(/\/+$/, "");

  async function api(path: string, init: RequestInit = {}, timeout = 6000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      return await fetch(`/api/${path}`, {
        ...init,
        cache: "no-store",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Scanner-Key": scannerKey,
          "X-App-Version": version,
          "X-Device-Id": hwId(),
        },
      });
    } finally {
      clearTimeout(timer);
    }
  }

  function block(reason?: string | null) {
    gate.reason = reason ?? "";
    gate.blocked = true;
  }

  async function checkConnection() {
    if (!navigator.onLine) return (gate.online = false);
    for (let i = 0; i < 2; i++) {
      try {
        if ((await api("", {}, 4000)).status < 500) return (gate.online = true);
      } catch {}
    }
    return (gate.online = false);
  }

  async function checkStatus() {
    if (gate.checking) return;
    gate.checking = true;
    try {
      const res = await api("tickets/scannerStatus");
      if (res.status === 403) {
        const body = await res.json().catch(() => null);
        block(String(body?.message ?? "").replace(/^Perangkat ini diblokir(: | oleh admin)/, ""));
      }
      else if (res.ok) {
        const data = await res.json();
        gate.blocked = false;
        gate.online = true;
        gate.active = data?.result?.isScannerReady === true;
        gate.known = true;
      }
    } catch {
      await checkConnection();
    } finally {
      gate.checking = false;
    }
  }

  function applyVersion(data: any) {
    const latest = String(data?.latestVersion ?? "").trim();
    const newer = latest && latest.localeCompare(version, undefined, { numeric: true }) > 0;
    gate.update = newer ? { latestVersion: latest, description: String(data.description ?? "") } : null;
  }

  async function checkVersion() {
    try {
      const res = await api("app/version");
      if (!res.ok) return;
      const body = await res.json();
      applyVersion(body?.result ?? body);
    } catch {}
  }

  // Cadangan saat socket putus; diblokir = cek tiap 5 detik
  function startPolling() {
    clearTimeout(poll);
    poll = setTimeout(async () => {
      if (!stats?.connected) {
        await checkStatus();
        startPolling();
      }
    }, gate.blocked ? 5000 : 15000);
  }

  function connectStats() {
    if (stats || document.hidden || !gate.online) return;
    const s = (stats = io(`${base}/stats`, {
      transports: ["websocket"],
      auth: { scannerKey, appVersion: version, hwId: hwId() },
      reconnectionDelay: 2000,
      reconnectionDelayMax: 15000,
    }));
    s.on("connect", () => {
      clearTimeout(poll);
      gate.online = true;
    });
    s.on("disconnect", startPolling);
    s.on("connect_error", (e) => {
      console.warn("[stats]", e.message);
      startPolling();
      void checkConnection();
    });
    s.on("scanner:status", (p) => {
      gate.active = p?.active === true;
      gate.known = true;
    });
    s.on("app:version", applyVersion);
    s.on("blocked", (p) => {
      block(p?.reason);
      s.io.opts.reconnection = false;
      s.disconnect();
      startPolling();
    });
  }

  function disconnectStats() {
    stats?.removeAllListeners();
    stats?.disconnect();
    stats = undefined;
  }

  async function init() {
    if (started) return;
    started = true;
    const resume = () => {
      void checkConnection();
      void checkStatus();
      connectStats();
    };
    window.addEventListener("online", resume);
    window.addEventListener("offline", () => (gate.online = false));
    document.addEventListener("visibilitychange", () => (document.hidden ? disconnectStats() : resume()));
    setInterval(() => {
      if (!document.hidden && (!gate.online || !stats?.connected)) void checkConnection();
    }, 15000);
    watch(() => gate.online, (on) => (on ? connectStats() : disconnectStats()));
    watch(() => gate.blocked, (b) => {
      if (b) return;
      disconnectStats();
      connectStats();
    });
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // 1. koneksi internet
    while (!(await checkConnection())) await wait(3000);
    // 2. versi terbaru (jika usang, berhenti di layar update)
    await checkVersion();
    if (gate.update) return;
    // 3. blokir & 4. status scanner (satu request: 403 = diblokir)
    while (!gate.known) {
      await checkStatus();
      if (!gate.known) await wait(5000);
    }
    connectStats();
  }

  async function scan(code: string): Promise<ScanResult> {
    const fail = (message: string): ScanResult => ({ status: "error", message });
    try {
      const res = await api("tickets/scan", { method: "POST", body: JSON.stringify({ code }) }, 8000);
      const data = await res.json().catch(() => ({}));
      const message = [data.message].flat().filter(Boolean).join(", ");
      if (res.status === 401) return fail("Kunci scanner tidak valid");
      if (res.status === 426) return fail("Versi aplikasi sudah usang. Silakan update.");
      if (res.status === 403) {
        block(message);
        return fail("Perangkat ini diblokir oleh admin");
      }
      const r = data.result;
      if (!r) return fail(message || `Server bermasalah (${res.status})`);
      const at = new Date(r.scannedAt ?? NaN);
      return {
        status: r.valid === true ? "valid" : r.ticket ? "alreadyScanned" : "notFound",
        message,
        name: r.ticket?.name,
        kelas: r.ticket?.kelas,
        final: r.final,
        scannedAt: Number.isNaN(at.getTime()) ? undefined : at,
      };
    } catch (e) {
      void checkConnection();
      return fail(
        (e as Error).name === "AbortError"
          ? 'Server lambat merespons. Scan ulang; jika tiket tercatat "baru saja di-scan", berarti tiket tersebut sah.'
          : "Tidak dapat terhubung ke server.",
      );
    }
  }

  // Siaran kamera ke dashboard; frame hanya dikirim saat ada penonton
  function stream(video: () => HTMLVideoElement | undefined) {
    const viewers = new Set<string>();
    const canvas = document.createElement("canvas");
    let busy = false;
    const socket = io(`${base}/stream`, {
      transports: ["websocket"],
      auth: {
        scannerKey,
        appVersion: version,
        deviceId: `s${randomId()}`,
        label: /iPhone|iPad|Android/.exec(navigator.userAgent)?.[0] ?? "PWA-iOS",
        hwId: hwId(),
      },
    });
    socket.on("viewer-joined", (p) => viewers.add(p.viewerId));
    socket.on("viewer-left", (p) => viewers.delete(p.viewerId));
    socket.on("disconnect", () => viewers.clear());
    socket.on("connect_error", (e) => console.warn("[stream]", e.message));
    socket.on("blocked", (p) => {
      block(p?.reason);
      socket.io.opts.reconnection = false;
      socket.disconnect();
    });
    const timer = setInterval(() => {
      const v = video();
      if (!viewers.size || busy || !socket.connected || !v?.videoWidth) return;
      busy = true;
      canvas.width = 320;
      canvas.height = Math.round((v.videoHeight * 320) / v.videoWidth);
      canvas.getContext("2d")!.drawImage(v, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(async (blob) => {
        if (!blob) return (busy = false);
        socket.timeout(1000).emit("frame", await blob.arrayBuffer(), () => (busy = false));
      }, "image/jpeg", 0.4);
    }, 66);
    const stopWatch = watch(() => gate.blocked, (b) => {
      if (b || socket.connected) return;
      socket.io.opts.reconnection = true;
      socket.connect();
    });
    return () => {
      clearInterval(timer);
      stopWatch();
      socket.removeAllListeners();
      socket.disconnect();
    };
  }

  return { gate, blocker, version, init, scan, stream, checkStatus, checkConnection };
}
