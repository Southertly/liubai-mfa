// Run with Node 22.18+ from the repository root.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { serviceBrand } from "../artifacts/mobile/utils/serviceBrand.ts";

const harmony = "artifacts/harmonyos-next-spike/entry/src/main";
const mobile = "artifacts/mobile";
const ark = readFileSync(harmony + "/ets/utils/ServiceBrand.ets", "utf8");
assert.ok(ark.startsWith(readFileSync(mobile + "/utils/serviceBrand.ts", "utf8")));
const cases = {
  google: ["Google", "谷歌", "Gmail"],
  microsoft: ["微软", "Office 365", "Azure", "Outlook"],
  github: ["ＧｉｔＨｕｂ", "工作（GitHub）"],
  meta: ["Meta"], x: ["X", "X.com", "Twitter", "推特"],
  openai: ["OpenAI", "ChatGPT"], alibaba: ["阿里云", "Aliyun", "Alibaba Cloud"],
  tencent: ["腾讯云", "DNSPod", "Tencent Cloud"],
  bitwarden: ["Bitwarden"], vaultwarden: ["Vaultwarden"],
  okx: ["OKX", "欧易"], paypal: ["PayPal"], wise: ["Wise", "TransferWise"],
  volcengine: ["火山引擎", "Volcano Engine"], huawei: ["华为云", "Huawei Cloud"],
  jumpserver: ["JumpServer", "JumpServer-Prod"],
};
for (const [id, names] of Object.entries(cases)) {
  for (const name of names) assert.equal(serviceBrand(name), id);
  const png = readFileSync(mobile + "/assets/services/" + id + ".png");
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.deepEqual(png, readFileSync(harmony + "/resources/base/media/service_" + id + ".png"));
  assert.ok(ark.includes('case "' + id + '": return $r("app.media.service_' + id + '")'));
}
for (const id of ["apple", "aws", "cloudflare", "facebook"]) assert.equal(serviceBrand(id), id);
for (const name of ["", "Example", "demo@gmail.com", "GitHubber", "Xiaomi", "MetaMask", "Otherwise"]) {
  assert.equal(serviceBrand(name), "");
}
console.log("Service icons passed: 16 shared brands, 4 mobile extras and 7 fallback cases.");
