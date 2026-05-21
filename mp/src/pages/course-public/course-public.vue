<script setup>
import { ref } from 'vue';
import { onLoad, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';

const id = ref('');
const course = ref(null);

onLoad((options) => {
  id.value = options?.id || '';
  // TODO: MP-W5 拉 public_courses + course_ratings
});

onShareAppMessage(() => ({
  title: course.value?.title || '学了吖 · 这门课怎么样？',
  path: `/pages/course-public/course-public?id=${id.value}`,
  imageUrl: course.value?.cover_url || '',
}));

onShareTimeline(() => ({
  title: course.value?.title || '学了吖',
  query: `id=${id.value}`,
  imageUrl: course.value?.cover_url || '',
}));
</script>

<template>
  <view class="page">
    <view class="empty">
      <view class="empty-title">公开课程页</view>
      <view class="empty-sub">这是别人分享给你的课程</view>
      <view class="empty-sub">课程 id: {{ id || '(无)' }}</view>
      <view class="empty-hint">MP-W5 阶段会接入：课程信息 + 评分聚合 + 评语</view>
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
