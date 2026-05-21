<script setup>
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app';

onLaunch(() => {
  console.log('[学了吖] App Launch');
});

onShow(() => {
  console.log('[学了吖] App Show');
});

onHide(() => {
  console.log('[学了吖] App Hide');
});
</script>

<style lang="scss">
/* Globally-applied small reset + typography tweaks. */
page {
  background: $bg;
  color: $text;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei",
    "Helvetica Neue", Helvetica, Arial, sans-serif;
  font-size: 28rpx;
  line-height: 1.55;
}

/* Re-usable utility classes. */
.flex {
  display: flex;
}
.flex-1 {
  flex: 1;
}
.muted {
  color: $text-muted;
}
.faint {
  color: $text-faint;
}
</style>
