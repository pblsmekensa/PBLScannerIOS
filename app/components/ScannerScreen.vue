<script setup lang="ts">
import QrScanner from "qr-scanner";
import type { ScanResult } from "~/composables/useScanner";

const emit = defineEmits<{ back: [] }>();
const { gate, blocker, scan, stream, checkStatus } = useScanner();

const accepted = ref(false);
const video = ref<HTMLVideoElement>();
const error = ref("");
const loading = ref(false);
const result = ref<ScanResult | null>(null);
const torch = ref(false);
const hasTorch = ref(false);
const zoom = ref(0);
const range = ref<{ min: number; max: number }>();
const open = computed(() => !blocker.value && gate.known);

let scanner: QrScanner | undefined;
let stopStream: (() => void) | undefined;
let wake: { release(): Promise<void> } | undefined;
let lastCode = "";
let lastAt = 0;

const track = () => (video.value?.srcObject as MediaStream | null)?.getVideoTracks()[0];

async function keepAwake() {
  if (!document.hidden) wake = await (navigator as any).wakeLock?.request("screen").catch(() => undefined);
}

async function accept() {
  accepted.value = true;
}

// Elemen video baru ada setelah gate terbuka dan pemberitahuan disetujui
watch(video, async (el) => {
  if (!el || scanner) return;
  scanner = new QrScanner(el, onCode, {
    preferredCamera: "environment",
    maxScansPerSecond: 7,
    returnDetailedScanResult: true,
    // Pindai seluruh frame, bukan hanya kotak tengah
    calculateScanRegion: (v) => {
      const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
      return { x: 0, y: 0, width: v.videoWidth, height: v.videoHeight, downScaledWidth: Math.round(v.videoWidth * k), downScaledHeight: Math.round(v.videoHeight * k) };
    },
  });
  try {
    await scanner.start();
  } catch (e) {
    error.value = String(e);
    scanner.destroy();
    scanner = undefined;
    return;
  }
  hasTorch.value = await scanner.hasFlash();
  const caps = (track()?.getCapabilities?.() ?? {}) as { zoom?: { min: number; max: number } };
  if (caps.zoom) range.value = { min: caps.zoom.min, max: Math.min(caps.zoom.max, 8) };
  stopStream ??= stream(() => video.value);
  void keepAwake();
}, { flush: "post" });

// Saat gate menutup, elemen video tetap dipertahankan agar kamera tidak mati
const mounted = ref(false);
watch([open, accepted], ([o, a]) => {
  if (o && a) mounted.value = true;
}, { immediate: true });

async function toggleTorch() {
  await scanner?.toggleFlash();
  torch.value = !!scanner?.isFlashOn();
}

function setZoom() {
  const r = range.value;
  if (r) void track()?.applyConstraints({ advanced: [{ zoom: r.min + zoom.value * (r.max - r.min) } as any] });
}

async function onCode({ data }: QrScanner.ScanResult) {
  const code = data.trim();
  if (!code || loading.value || result.value || !open.value) return;
  if (code === lastCode && Date.now() - lastAt < 1500) return;
  lastCode = code;
  lastAt = Date.now();
  loading.value = true;
  const r = await scan(code);
  void checkStatus();
  loading.value = false;
  navigator.vibrate?.(r.status === "valid" ? 40 : r.status === "alreadyScanned" ? 90 : [120, 60, 120]);
  result.value = r;
}

function dismiss() {
  result.value = null;
  lastAt = Date.now();
}

const LOOK = {
  valid: ["#22C55E", "checkbox-circle-fill"],
  alreadyScanned: ["#F59E0B", "alert-line"],
  notFound: ["#EF4444", "close-circle-line"],
  error: ["#94A3B8", "cloud-off-line"],
} as const;

onMounted(() => {
  void checkStatus();
  document.addEventListener("visibilitychange", keepAwake);
});
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", keepAwake);
  stopStream?.();
  scanner?.destroy();
  void wake?.release();
});
</script>

<template>
  <div v-if="!mounted && !open" class="scanner center">
    <button class="icon-btn back" aria-label="Kembali" @click="emit('back')"><i class="ri-arrow-left-s-line"></i></button>
    <div v-if="gate.checking" class="spinner" />
    <button v-else class="link" @click="checkStatus"><i class="ri-refresh-line" />Coba lagi</button>
    <p class="muted">Memeriksa status scanner...</p>
  </div>

  <div v-else-if="!accepted" class="screen">
    <button class="icon-btn back" aria-label="Kembali" @click="emit('back')"><i class="ri-arrow-left-s-line"></i></button>
    <StatusView icon="camera-line" color="#F59E0B" title="Kamera Akan Dipantau"
      message="Selama layar scanner terbuka, tampilan kamera perangkat ini akan disiarkan langsung (streaming) ke dashboard web untuk keperluan pemantauan."
      action="Mengerti, Mulai Scan" action-icon="check-line" @action="accept" />
  </div>

  <div v-else class="scanner">
    <video ref="video" playsinline muted />

    <StatusView v-if="error" class="over" icon="camera-off-line" color="#F59E0B" title="Izin Kamera Diperlukan"
      :message="`Izinkan akses kamera di browser, lalu muat ulang.\n\n${error}`" action="Kembali" action-icon="arrow-left-line" @action="emit('back')" />

    <template v-else>
      <div class="window" :class="{ busy: loading }"><i /><i /><i /><i /></div>
      <p class="hint">Arahkan kamera ke kode QR tiket</p>
    </template>

    <header>
      <button class="icon-btn" aria-label="Kembali" @click="emit('back')"><i class="ri-arrow-left-s-line"></i></button>
      <div><b>SMKN 1 Blitar</b><small>Aplikasi Pemindai Tiket</small></div>
      <button class="icon-btn" aria-label="Senter" :disabled="!hasTorch" :style="{ color: torch ? '#FACC15' : '#fff' }" @click="toggleTorch">
        <i :class="`ri-${torch ? 'flashlight-fill' : 'flashlight-line'}`" />
      </button>
    </header>

    <div v-if="range && !error" class="zoom">
      <i class="ri-zoom-out-line" />
      <input v-model.number="zoom" type="range" min="0" max="1" step="0.01" aria-label="Zoom" @input="setZoom" />
      <i class="ri-zoom-in-line" />
    </div>

    <div v-if="loading" class="backdrop middle">
      <div class="loading"><div class="spinner" /><b>Memeriksa tiket...</b></div>
    </div>

    <Transition name="sheet">
      <div v-if="result" class="backdrop" @click.self="dismiss">
        <section class="sheet" aria-live="assertive">
          <span class="handle" />
          <div class="result-icon" :style="{ color: LOOK[result.status][0], background: LOOK[result.status][0] + '24' }">
            <i :class="`ri-${LOOK[result.status][1]}`" />
          </div>
          <h3 :style="{ color: LOOK[result.status][0] }">{{ result.message }}</h3>
          <template v-if="result.name">
            <h2>{{ result.name }}</h2>
            <span v-if="result.kelas" class="chip">{{ result.kelas }}</span>
          </template>
          <p v-if="result.status === 'alreadyScanned' && result.scannedAt" class="muted">
            Di-scan pada {{ result.scannedAt.toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }) }}
          </p>
          <div v-if="result.final === false" class="info">
            <i class="ri-information-line" />
            <div>
              <b>Tiket belum difinalkan</b>
              <p>Scan ini hanya pratinjau dan tidak tersimpan. Finalkan tiket lewat dashboard sebelum acara dimulai.</p>
            </div>
          </div>
          <button class="btn" @click="dismiss">Scan lagi</button>
        </section>
      </div>
    </Transition>
  </div>
</template>
