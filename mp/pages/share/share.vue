<script setup>
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';

const type = ref('monthly');

onLoad((options) => {
  type.value = options?.type || 'monthly';
});
</script>

<template>
  <view class="page">
    <view class="empty">
      <view class="empty-title">生成分享卡</view>
      <view class="empty-sub">卡片类型：{{ type }}</view>
      <view class="empty-hint">
        MP-W6 阶段会用 wx.createOffscreenCanvas 绘制：
        <text class="hint-line">- 月历卡（仿记艺）</text>
        <text class="hint-line">- 结业卡</text>
        <text class="hint-line">- 里程碑卡</text>
        然后保存到相册、分享到微信好友/朋友圈
      </view>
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
  line-height: 1.9;
}
.hint-line {
  display: block;
  text-align: left;
  padding-left: 60rpx;
}
</style>
