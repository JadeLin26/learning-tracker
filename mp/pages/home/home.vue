<script setup>
import { ref, onMounted } from 'vue';
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app';

const stats = ref({
  today: '0h',
  total: '0h',
  learning: 0,
  wishlist: 0,
});

const courses = ref([]);
const loading = ref(false);

onMounted(() => {
  refresh();
});

onShow(() => {
  refresh();
});

onPullDownRefresh(() => {
  refresh().finally(() => uni.stopPullDownRefresh());
});

async function refresh() {
  loading.value = true;
  try {
    // TODO: MP-W2 接入 store.js 后填真实数据
    await new Promise(r => setTimeout(r, 200));
    stats.value = { today: '0h', total: '0h', learning: 0, wishlist: 0 };
    courses.value = [];
  } finally {
    loading.value = false;
  }
}

function goAdd() {
  uni.switchTab({ url: '/pages/add/add' });
}

function openDetail(id) {
  uni.navigateTo({ url: `/pages/detail/detail?id=${id}` });
}
</script>

<template>
  <view class="page">
    <view class="hero">
      <view class="brand-row">
        <view class="brand-mark">学!</view>
        <view class="brand-col">
          <view class="brand-title">学了吖</view>
          <view class="brand-sub">散落的网课，一统的学习</view>
        </view>
      </view>
    </view>

    <view class="stats-row">
      <view class="stat-card">
        <view class="stat-label">今日学习</view>
        <view class="stat-value">{{ stats.today }}</view>
        <view class="stat-sub">还没有学习记录</view>
      </view>
      <view class="stat-card">
        <view class="stat-label">累计观看</view>
        <view class="stat-value">{{ stats.total }}</view>
        <view class="stat-sub">0 个学习日</view>
      </view>
      <view class="stat-card">
        <view class="stat-label">学习中</view>
        <view class="stat-value">{{ stats.learning }}</view>
        <view class="stat-sub">个课程</view>
      </view>
      <view class="stat-card">
        <view class="stat-label">待看清单</view>
        <view class="stat-value">{{ stats.wishlist }}</view>
        <view class="stat-sub">个课程</view>
      </view>
    </view>

    <view class="filter-bar">
      <view class="filter-chip active">全部</view>
      <view class="filter-chip">学习中</view>
      <view class="filter-chip">待看</view>
      <view class="filter-chip">完成</view>
    </view>

    <view v-if="courses.length === 0 && !loading" class="empty">
      <view class="empty-icon">📺</view>
      <view class="empty-title">还没有收藏的网课</view>
      <view class="empty-hint">点底部「加课」标签 → 粘贴 B 站 / 油管 / 微博 / 小红书 链接</view>
      <button class="empty-btn" @tap="goAdd">去加第一门课</button>
    </view>

    <view v-else class="course-list">
      <view
        v-for="c in courses"
        :key="c.id"
        class="course-card"
        @tap="openDetail(c.id)"
      >
        <!-- TODO: MP-W3 接入真实 card 渲染 -->
        <view class="course-title">{{ c.title }}</view>
      </view>
    </view>

    <view class="footer-note">
      v0.1.0 · MP-W1 脚手架阶段，数据还没接上
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page {
  padding: 0 24rpx 120rpx;
}

.hero {
  padding: 24rpx 8rpx;
}
.brand-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.brand-mark {
  width: 72rpx;
  height: 72rpx;
  border-radius: 18rpx;
  background: linear-gradient(135deg, #111 0%, #1f2937 60%, $warm 130%);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 30rpx;
}
.brand-col {
  display: flex;
  flex-direction: column;
}
.brand-title {
  font-weight: 700;
  font-size: 34rpx;
  line-height: 1.2;
}
.brand-sub {
  font-size: 22rpx;
  color: $text-muted;
  margin-top: 4rpx;
}

.stats-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16rpx;
  margin-top: 16rpx;
}
.stat-card {
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius;
  padding: 24rpx 20rpx;
}
.stat-label {
  font-size: 22rpx;
  color: $text-muted;
  letter-spacing: 0.5rpx;
}
.stat-value {
  font-size: 48rpx;
  font-weight: 700;
  margin-top: 8rpx;
}
.stat-sub {
  font-size: 22rpx;
  color: $text-faint;
  margin-top: 4rpx;
}

.filter-bar {
  display: flex;
  gap: 12rpx;
  margin-top: 24rpx;
  padding: 4rpx 0;
  overflow-x: auto;
  white-space: nowrap;
}
.filter-chip {
  padding: 10rpx 24rpx;
  border-radius: 999rpx;
  background: $surface;
  border: 1rpx solid $border;
  font-size: 24rpx;
  color: $text-muted;
}
.filter-chip.active {
  background: $text;
  color: #fff;
  border-color: $text;
}

.empty {
  margin-top: 80rpx;
  padding: 60rpx 40rpx;
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius-lg;
  text-align: center;
}
.empty-icon {
  font-size: 80rpx;
  margin-bottom: 16rpx;
}
.empty-title {
  font-size: 30rpx;
  font-weight: 600;
}
.empty-hint {
  font-size: 24rpx;
  color: $text-muted;
  margin-top: 8rpx;
  line-height: 1.6;
}
.empty-btn {
  margin-top: 28rpx;
  background: $text;
  color: #fff;
  border-radius: 12rpx;
  padding: 16rpx 32rpx;
  font-size: 26rpx;
  display: inline-block;
}

.course-list {
  margin-top: 24rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.course-card {
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius;
  padding: 24rpx;
}
.course-title {
  font-size: 28rpx;
  font-weight: 600;
}

.footer-note {
  margin-top: 60rpx;
  text-align: center;
  font-size: 22rpx;
  color: $text-faint;
}
</style>
