<script setup>
import { ref } from 'vue';

const url = ref('');
const meta = ref(null);
const fetching = ref(false);

async function tryFetch() {
  if (!url.value) return;
  fetching.value = true;
  try {
    // TODO: MP-W4 调 Supabase Edge Function（fetch-bilibili / fetch-youtube / fetch-meta）
    await new Promise(r => setTimeout(r, 400));
    meta.value = {
      title: '(MP-W1 阶段：还没接入抓取)',
      author: '',
      cover_url: '',
      duration_seconds: 0,
      platform: 'other',
    };
  } finally {
    fetching.value = false;
  }
}

function save() {
  uni.showToast({ title: 'MP-W3 才能保存', icon: 'none' });
}
</script>

<template>
  <view class="page">
    <view class="title">粘贴链接，自动收录</view>
    <view class="subtitle">支持 B 站 / 油管 / 微博 / 小红书 / 通用网页</view>

    <view class="form-row">
      <textarea
        v-model="url"
        class="url-input"
        placeholder="把链接粘到这里…&#10;比如 https://www.bilibili.com/video/BV1xxxxx"
        :auto-height="true"
      />
      <button class="btn-primary" :disabled="!url || fetching" @tap="tryFetch">
        {{ fetching ? '抓取中…' : '解析元数据' }}
      </button>
    </view>

    <view v-if="meta" class="preview">
      <view class="preview-title">{{ meta.title }}</view>
      <view class="preview-meta">{{ meta.author || '' }}</view>
      <button class="btn-primary" @tap="save">保存到学习清单</button>
    </view>

    <view class="footer-note">
      v0.1.0 · MP-W1 脚手架阶段
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page {
  padding: 32rpx 32rpx 80rpx;
}
.title {
  font-size: 34rpx;
  font-weight: 700;
}
.subtitle {
  font-size: 24rpx;
  color: $text-muted;
  margin-top: 8rpx;
}

.form-row {
  margin-top: 32rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.url-input {
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius;
  padding: 24rpx;
  font-size: 28rpx;
  min-height: 160rpx;
}

.btn-primary {
  background: $text;
  color: #fff;
  border-radius: 12rpx;
  font-size: 28rpx;
  padding: 20rpx 0;
}
.btn-primary[disabled] {
  background: #d4d4d4;
  color: #fff;
}

.preview {
  margin-top: 32rpx;
  background: $surface;
  border: 1rpx solid $border;
  border-radius: $radius;
  padding: 24rpx;
}
.preview-title {
  font-size: 30rpx;
  font-weight: 600;
}
.preview-meta {
  font-size: 24rpx;
  color: $text-muted;
  margin-top: 8rpx;
}

.footer-note {
  margin-top: 80rpx;
  text-align: center;
  font-size: 22rpx;
  color: $text-faint;
}
</style>
