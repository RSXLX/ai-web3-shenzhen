<template>
  <div class="carousel-manage">
    <div class="page-header">
      <h2>{{ $t('carousel.title') }}</h2>
      <el-button type="primary" icon="Plus" @click="showDialog()">{{ $t('carousel.add') }}</el-button>
    </div>

    <el-card>
      <el-table :data="items" v-loading="loading">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column :label="$t('carousel.table.image')" width="150">
          <template #default="{ row }">
            <el-image :src="row.image_url" style="width: 120px; height: 60px;" fit="cover" />
          </template>
        </el-table-column>
        <el-table-column prop="title" :label="$t('carousel.table.title')" />
        <el-table-column prop="link_url" :label="$t('carousel.table.link')" />
        <el-table-column prop="sort_order" :label="$t('carousel.table.sort')" width="80" />
        <el-table-column :label="$t('carousel.table.status')" width="80">
          <template #default="{ row }">
            <el-tag :type="row.is_active ? 'success' : 'info'">{{ row.is_active ? $t('carousel.table.active') : $t('carousel.table.disabled') }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="$t('carousel.table.action')" width="150">
          <template #default="{ row }">
            <el-button type="primary" link @click="showDialog(row)">{{ $t('carousel.table.edit') }}</el-button>
            <el-button type="danger" link @click="handleDelete(row)">{{ $t('carousel.table.delete') }}</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="editingItem ? $t('carousel.dialog.edit_title') : $t('carousel.dialog.add_title')" width="500">
      <el-form :model="form" label-width="80px">
        <el-form-item :label="$t('carousel.dialog.title')"><el-input v-model="form.title" /></el-form-item>
        <el-form-item :label="$t('carousel.dialog.image_url')"><el-input v-model="form.image_url" /></el-form-item>
        <el-form-item :label="$t('carousel.dialog.link_url')"><el-input v-model="form.link_url" /></el-form-item>
        <el-form-item :label="$t('carousel.dialog.sort')"><el-input-number v-model="form.sort_order" :min="0" /></el-form-item>
        <el-form-item :label="$t('carousel.dialog.enable')"><el-switch v-model="form.is_active" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ $t('carousel.dialog.cancel') }}</el-button>
        <el-button type="primary" @click="handleSubmit">{{ $t('carousel.dialog.confirm') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getCarouselItems, createCarouselItem, updateCarouselItem, deleteCarouselItem, type CarouselItem } from '@/api/carousel'

const loading = ref(false)
const items = ref<CarouselItem[]>([])
const dialogVisible = ref(false)
const editingItem = ref<CarouselItem | null>(null)
const { t } = useI18n()

const form = reactive({ title: '', image_url: '', link_url: '', sort_order: 0, is_active: true })

const loadItems = async () => {
  loading.value = true
  try {
    const res = await getCarouselItems()
    if (res.data) items.value = res.data.items
  } finally { loading.value = false }
}

const showDialog = (item?: CarouselItem) => {
  editingItem.value = item || null
  if (item) Object.assign(form, item)
  else Object.assign(form, { title: '', image_url: '', link_url: '', sort_order: 0, is_active: true })
  dialogVisible.value = true
}

const handleSubmit = async () => {
  if (editingItem.value) await updateCarouselItem(editingItem.value.id, form)
  else await createCarouselItem(form)
  ElMessage.success(t('carousel.messages.save_success'))
  dialogVisible.value = false
  loadItems()
}

const handleDelete = async (item: CarouselItem) => {
  await ElMessageBox.confirm(t('carousel.messages.confirm_delete'))
  await deleteCarouselItem(item.id)
  ElMessage.success(t('carousel.messages.delete_success'))
  loadItems()
}

onMounted(loadItems)
</script>

<style scoped>
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.page-header h2 { margin: 0; }
</style>
