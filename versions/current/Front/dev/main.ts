import { createApp } from "vue";
import ElementPlus from "element-plus";
import zhCn from "element-plus/es/locale/lang/zh-cn";
import "element-plus/dist/index.css";
import { createCostLiteApi, installCostLiteUi } from "../src/index";
import LocalPreviewApp from "./LocalPreviewApp.vue";
import "./preview.css";

/** 本地宿主仅提供页面和同源 transport，计费仍由 Starter 的现有接口执行。 */
const api = createCostLiteApi(async ({ method, url, params, data }) => {
  const target = new URL(url, window.location.origin);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) target.searchParams.set(key, String(value));
  });
  const response = await fetch(target, {
    method,
    headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const text = await response.text();
  let body: Record<string, unknown>;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`计费服务返回了无法解析的响应（HTTP ${response.status}）`);
  }
  if (!response.ok) {
    throw new Error(String(body.msg || body.message || `计费服务暂不可用（HTTP ${response.status}）`));
  }
  return body;
}, { basePath: "/cost" });

const app = createApp(LocalPreviewApp, { api });
app.use(ElementPlus, { locale: zhCn });
installCostLiteUi(app, { api });
app.mount("#app");
