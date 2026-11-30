<script setup lang="ts">
import { computed } from "vue";
import type { CostLiteApi } from "../src/costLiteApi";
import { COST_LITE_PAGE_ROUTES } from "../src/costLiteRoutes";
import CostLiteWorkbench from "../src/CostLiteWorkbench.vue";
import CostLiteFormalPage from "../src/CostLiteFormalPage.vue";
import CostLiteResultsPage from "../src/CostLiteResultsPage.vue";
import ApiPlatformPrototype from "./ApiPlatformPrototype.vue";

const props = defineProps<{ api: CostLiteApi }>();
const currentPath = computed(() => {
  const current = window.location.pathname;
  const path = current.endsWith("/") && current.length > 1 ? current.slice(0, -1) : current;
  return path || "/";
});
</script>

<template>
  <div class="preview-app">
    <nav class="preview-navigation" aria-label="轻量计费页面">
      <a :href="COST_LITE_PAGE_ROUTES.workbench" :aria-current="currentPath === '/' ? 'page' : undefined">配置工作台</a>
      <a :href="COST_LITE_PAGE_ROUTES.formalAccounting" :aria-current="currentPath === COST_LITE_PAGE_ROUTES.formalAccounting ? 'page' : undefined">正式核算</a>
      <a :href="COST_LITE_PAGE_ROUTES.feeQuery" :aria-current="currentPath === COST_LITE_PAGE_ROUTES.feeQuery ? 'page' : undefined">费用查询</a>
      <a href="/api-platform-proposal" :aria-current="currentPath === '/api-platform-proposal' ? 'page' : undefined">接口平台方案</a>
    </nav>
    <CostLiteWorkbench v-if="currentPath === '/'" :api="props.api" />
    <CostLiteFormalPage v-else-if="currentPath === COST_LITE_PAGE_ROUTES.formalAccounting" :api="props.api" />
    <CostLiteResultsPage v-else-if="currentPath === COST_LITE_PAGE_ROUTES.feeQuery" :api="props.api" />
    <ApiPlatformPrototype v-else-if="currentPath === '/api-platform-proposal'" />
    <el-empty v-else description="没有这个计费页面" />
  </div>
</template>

<style scoped>
.preview-app { min-width: 0; }
.preview-navigation { display: flex; align-items: center; gap: 6px; margin: 0 auto 16px; max-width: 1600px; padding: 0 2px; }
.preview-navigation a { padding: 8px 12px; border-radius: 4px; color: #516173; font-size: 13px; text-decoration: none; }
.preview-navigation a:hover { background: #e9eef5; color: #1d3e5c; }
.preview-navigation a[aria-current="page"] { background: #e5eff8; color: #1f5f91; font-weight: 600; }
</style>
