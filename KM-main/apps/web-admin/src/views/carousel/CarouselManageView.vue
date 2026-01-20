<template>
  <div class="carousel-manage">
    <div class="page-header">
      <h2>轮播图管理</h2>
      <el-button type="primary" icon="Plus" @click="showDialog()">添加轮播图</el-button>
    </div>

    <el-card>
      <el-table :data="items" v-loading="loading">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column label="图片" width="150">
          <template #default="{ row }">
            <el-image :src="row.image_url" style="width: 120px; height: 60px;" fit="cover" />
          </template>
        </el-table-column>
        <el-table-column prop="title" label="标题" />
        <el-table-column prop="link_url" label="链接" />
        <el-table-column prop="sort_order" label="排序" width="80" />
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <el-tag :type="row.is_active ? 'success' : 'info'">{{ row.is_active ? '启用' : '禁用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button type="primary" link @click="showDialog(row)">编辑</el-button>
            <el-button type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="editingItem ? '编辑轮播图' : '添加轮播图'" width="500">
      <el-form :model="form" label-width="80px">
        <el-form-item label="标题"><el-input v-model="form.title" /></el-form-item>
        <el-form-item label="图片URL"><el-input v-model="form.image_url" /></el-form-item>
        <el-form-item label="链接URL"><el-input v-model="form.link_url" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="form.sort_order" :min="0" /></el-form-item>
        <el-form-item label="启用"><el-switch v-model="form.is_active" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getCarouselItems, createCarouselItem, updateCarouselItem, deleteCarouselItem, type CarouselItem } from '@/api/carousel'

const loading = ref(false)
const items = ref<CarouselItem[]>([])
const dialogVisible = ref(false)
const editingItem = ref<CarouselItem | null>(null)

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
  ElMessage.success('保存成功')
  dialogVisible.value = false
  loadItems()
}

const handleDelete = async (item: CarouselItem) => {
  await ElMessageBox.confirm('确定删除该轮播图吗？')
  await deleteCarouselItem(item.id)
  ElMessage.success('删除成功')
  loadItems()
}

onMounted(loadItems)
</script>

<style scoped>
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.page-header h2 { margin: 0; }
</style>
