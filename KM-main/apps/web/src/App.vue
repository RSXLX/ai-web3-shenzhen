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
  background-color: #000000;
  color: #e2e8f0;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  margin: 0;
  padding: 0;
}
</style>