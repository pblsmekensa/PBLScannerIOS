<script setup lang="ts">
const { gate, blocker, version, init, checkStatus, checkConnection } = useScanner();
// Khusus iPhone: user agent iPhone dan sisi layar terpendek selebar ponsel.
// window.screen dipakai karena nama `screen` sudah dipakai ref di bawah.
const MAX_PHONE_WIDTH = 500;
const shortSide = Math.min(window.screen.width, window.screen.height);
const allowed = import.meta.dev || (/iPhone/.test(navigator.userAgent) && shortSide <= MAX_PHONE_WIDTH);
const screen = ref<"splash" | "home" | "scanner">("splash");
const opening = ref(false);
const logo = ref("/api/configs/getHomeIcon");

// Tombol kembali HP/browser ikut berfungsi
const onPop = () => screen.value === "scanner" && (screen.value = "home");

async function openScanner() {
  opening.value = true;
  const online = await checkConnection();
  opening.value = false;
  if (!online) return;
  history.pushState({ scanner: true }, "");
  screen.value = "scanner";
}

// Home baru dirender setelah semua pemeriksaan lolos
watch(() => gate.known && !blocker.value, (ok) => {
  if (ok && screen.value === "splash") screen.value = "home";
});

const reload = () => location.reload();
const goBack = () => history.back();

onMounted(async () => {
  if (!allowed) return;
  window.addEventListener("popstate", onPop);
  await init();
});
</script>

<template>
  <StatusView v-if="!allowed" icon="apple-line" color="#F59E0B" title="Khusus iPhone"
    message="Web scanner ini hanya bisa dibuka di iPhone. Pengguna Android silakan memakai aplikasinya." />

  <div v-else-if="screen === 'splash'" class="screen center">
    <img src="/icon.png" alt="" class="splash-icon" />
    <div class="spinner" />
  </div>

  <div v-else-if="screen === 'home'" class="page">
    <div class="content">
      <img :src="logo" alt="" class="logo" @error="logo = '/logo.png'" />
      <h1>Scan Tiket</h1>
      <p class="muted">Pemindai tiket puncak Dies Natalis SMKN 1 Blitar</p>
      <div class="card">
        <p><i class="ri-qr-code-line" />Arahkan kamera ke kode QR pada tiket</p>
        <p><i class="ri-flashlight-line" />Hasil pemeriksaan muncul otomatis</p>
      </div>
      <button class="btn" :disabled="opening" @click="openScanner">
        <i class="ri-qr-scan-2-line" />{{ opening ? "Memeriksa koneksi..." : "Mulai Scan" }}
      </button>
    </div>
    <small class="version">v{{ version }}</small>
  </div>

  <ScannerScreen v-else @back="goBack" />

  <div v-if="blocker" class="gate">
    <StatusView v-if="blocker === 'blocked'" icon="forbid-line" color="#EF4444"
      :title="gate.reason.startsWith('Menunggu') ? 'Menunggu Persetujuan' : 'Perangkat Diblokir'"
      :code="gate.reason.match(/Kode perangkat: (\w+)/)?.[1]"
      :message="gate.reason.startsWith('Menunggu') ? 'Berikan kode di atas ke admin untuk disetujui.' : `Perangkat ini diblokir oleh admin dan tidak dapat memakai scanner.\n\nHubungi admin jika ini sebuah kesalahan.${gate.reason ? `\n\nAlasan: ${gate.reason}` : ''}`" />
    <StatusView v-else-if="blocker === 'offline'" icon="wifi-off-line" color="#EF4444"
      title="Tidak ada koneksi internet"
      message="Aplikasi membutuhkan internet untuk memeriksa tiket. Periksa koneksi Anda lalu coba lagi."
      action="Coba lagi" @action="checkConnection" />
    <StatusView v-else-if="blocker === 'update'" icon="download-cloud-line" color="#F59E0B" title="Update Diperlukan"
      :message="`Versi terbaru tersedia (v${gate.update?.latestVersion}).\n\n${gate.update?.description}`"
      action="Muat ulang" action-icon="download-2-line" @action="reload" />
    <StatusView v-else icon="qr-scan-2-line" color="#F59E0B" title="Scanner Tidak Aktif"
      :message="'Anda tidak dapat menggunakan scanner saat ini.\n\nAktifkan scanner pada dashboard lewat menu\nPengaturan > Akses Scanner\n\nTautan dashboard dapat ditemukan pada spreadsheet'"
      action="Cek lagi" :loading="gate.checking" @action="checkStatus" />
  </div>
</template>
