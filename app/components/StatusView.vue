<script setup lang="ts">
defineProps<{ icon: string; color: string; title: string; message: string; code?: string; action?: string; actionIcon?: string; loading?: boolean }>();
defineEmits<{ action: [] }>();
const { version } = useScanner();
</script>

<template>
  <div class="page">
    <div class="content">
      <div class="status-icon" :style="{ color, background: color + '20', borderColor: color + '5a' }">
        <i :class="`ri-${icon}`" />
      </div>
      <h2>{{ title }}</h2>
      <p v-if="code" class="code">{{ code.split("").join(" ") }}</p>
      <p class="muted pre">{{ message }}</p>
      <button v-if="action" class="btn" :style="{ background: color, color: '#000' }" :disabled="loading"
        @click="$emit('action')">
        <i :class="`ri-${actionIcon ?? 'refresh-line'}`" />{{ loading ? "Memeriksa..." : action }}
      </button>
    </div>
    <small class="version">v{{ version }}</small>
  </div>
</template>
