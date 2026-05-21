<script setup>
import { ref, onMounted } from 'vue';

const profile = ref({
  nickname: '学了吖用户',
  avatar: '',
  stats: { totalHours: 0, courses: 0, streakDays: 0 },
});

onMounted(async () => {
  // TODO: MP-W3 接入 wx.login 拿 openid，从 user_profiles 拉数据
});

function goShare() {
  uni.navigateTo({ url: '/pages/share/share?type=monthly' });
}
function goSettings() {
  uni.showToast({ title: 'MP-W3 实现', icon: 'none' });
}
function goAbout() {
  uni.showModal({
    title: '学了吖',
    content: '散落的网课，一统的学习。MP-W1 脚手架阶段。',
    showCancel: false,
  });
}
</script>

<template>
  <view class="page">
    <view class="profile-card">
      <view class="avatar">{{ profile.nickname.slice(0, 1) }}</view>
      <view class="name">{{ profile.nickname }}</view>
      <view class="bio">学习者 · 还没设置个人简介</view>
    </view>

    <view class="stats-row">
      <view class="stat">
        <view class="v">{{ profile.stats.totalHours }}h</view>
        <view class="l">累计学习</view>
      </view>
      <view class="stat">
        <view class="v">{{ profile.stats.courses }}</view>
        <view class="l">门课程</view>
      </view>
      <view class="stat">
        <view class="v">{{ profile.stats.streakDays }}</view>
        <view class="l">连续天数</view>
      </view>
    </view>

    <view class="menu">
      <view class="menu-item" @tap="goShare">
        <text>生成本月学习卡 →</text>
      </view>
      <view class="menu-item" @tap="goSettings">
        <text>设置</text>
      </view>
      <view class="menu-item" @tap="goAbout">
        <text>关于学了吖</text>
      </view>
    </view>

    <view class="footer-note">
      v0.1.0 · MP-W1 脚手架阶段
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page {
  padding: 32rpx;
}
.profile-card {
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius-lg;
  padding: 40rpx 32rpx;
  text-align: center;
}
.avatar {
  width: 120rpx;
  height: 120rpx;
  border-radius: 60rpx;
  background: linear-gradient(135deg, #111, #1f2937 60%, $warm 130%);
  color: #fff;
  font-size: 56rpx;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.name {
  font-size: 32rpx;
  font-weight: 700;
  margin-top: 16rpx;
}
.bio {
  font-size: 22rpx;
  color: $text-muted;
  margin-top: 8rpx;
}

.stats-row {
  margin-top: 32rpx;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16rpx;
}
.stat {
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius;
  padding: 24rpx;
  text-align: center;
}
.stat .v {
  font-size: 36rpx;
  font-weight: 700;
}
.stat .l {
  font-size: 22rpx;
  color: $text-muted;
  margin-top: 4rpx;
}

.menu {
  margin-top: 32rpx;
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius;
  overflow: hidden;
}
.menu-item {
  padding: 28rpx;
  font-size: 28rpx;
  border-bottom: 1rpx solid $border;
}
.menu-item:last-child {
  border-bottom: none;
}

.footer-note {
  margin-top: 80rpx;
  text-align: center;
  font-size: 22rpx;
  color: $text-faint;
}
</style>
