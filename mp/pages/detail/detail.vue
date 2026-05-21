<script setup>
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';

const courseId = ref('');
const course = ref(null);

onLoad((options) => {
  courseId.value = options?.id || '';
  // TODO: MP-W3 从 store 拉 course
});
</script>

<template>
  <view class="page">
    <view v-if="course">
      <!-- TODO: MP-W3 实现完整详情 -->
    </view>
    <view v-else class="empty">
      <view class="empty-title">课程详情页</view>
      <view class="empty-sub">课程 id: {{ courseId || '(无)' }}</view>
      <view class="empty-hint">MP-W3 阶段会接入：进度记录、状态切换、评分评语</view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page {
  padding: 32rpx;
}
.empty {
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius-lg;
  padding: 80rpx 32rpx;
  text-align: center;
}
.empty-title {
  font-size: 32rpx;
  font-weight: 700;
}
.empty-sub {
  font-size: 24rpx;
  color: $text-muted;
  margin-top: 12rpx;
}
.empty-hint {
  font-size: 22rpx;
  color: $text-faint;
  margin-top: 20rpx;
  line-height: 1.7;
}
</style>
