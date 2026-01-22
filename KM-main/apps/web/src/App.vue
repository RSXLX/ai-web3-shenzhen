<template>
  <div class="app">
    <Header>
      <router-view />
    </Header>
  </div>
</template>

<script setup lang="ts">
import Header from './components/common/header.vue';
</script>

<style scoped>
.app {
  width: 100%;
  height: 100vh;
  background-color: var(--bg-app);
  color: var(--text-primary);
  font-family: 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  margin: 0;
  padding: 0;
}
</style>