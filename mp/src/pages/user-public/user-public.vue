<script setup>
import { ref } from 'vue';
import { onLoad, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';

const uid = ref('');

onLoad((options) => {
  uid.value = options?.uid || '';
  // TODO: MP-W5 拉 user_profiles + 当月学习记录
});

onShareAppMessage(() => ({
  title: '我在学了吖的学习足迹',
  path: `/pages/user-public/user-public?uid=${uid.value}`,
}));

onShareTimeline(() => ({
  title: '我在学了吖的学习足迹',
  query: `uid=${uid.value}`,
}));
</script>

<template>
  <view class="page">
    <view class="empty">
      <view class="empty-title">学习足迹</view>
      <view class="empty-sub">这是 ta 的学习记录</view>
      <view class="empty-sub">user id: {{ uid || '(无)' }}</view>
      <view class="empty-hint">MP-W5 阶段会接入：月历可视化 + 累计统计 + 关注 ta</view>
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
