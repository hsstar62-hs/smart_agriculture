<template>
  <div class="dashboard-masthead">
    <RouterLink aria-label="运城番茄智慧农业监测首页" class="brand-lockup" to="/demo">
      <span aria-hidden="true" class="brand-mark">Y</span>
      <span>
        <strong>运城番茄监测</strong>
        <small>智慧农业 · 环境看板</small>
      </span>
    </RouterLink>
    <nav aria-label="页面导航" class="page-nav">
      <RouterLink aria-current="page" to="/demo">演示大屏</RouterLink>
      <RouterLink to="/ops/login">运维登录</RouterLink>
    </nav>
  </div>
</template>
