import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function filePath(rel: string): string {
  return resolve(process.cwd(), rel);
}
function read(rel: string): Buffer {
  return readFileSync(filePath(rel));
}
function text(rel: string): string {
  return read(rel).toString("utf8");
}
function sha(rel: string): string {
  return createHash("sha256").update(read(rel)).digest("hex");
}

const DIR = "public/engine/rapfi";

describe("Rapfi classical WASM 引擎资源", () => {
  it("运行三件套约 1.37MB，哈希与构建记录一致", () => {
    expect(statSync(filePath(`${DIR}/rapfi-single-simd128.js`)).size).toBe(38_568);
    expect(sha(`${DIR}/rapfi-single-simd128.js`)).toBe(
      "0620a84315e36ab6c7b72cfa78118a294ca4abb14f7b7c68671ce7ba9eabc86f",
    );
    expect(statSync(filePath(`${DIR}/rapfi-single-simd128.wasm`)).size).toBe(1_263_368);
    expect(sha(`${DIR}/rapfi-single-simd128.wasm`)).toBe(
      "6d07362503d344c01734c98640f66a2d599dfe6cb6f7df76b70f1426d9cb3bcf",
    );
    expect(statSync(filePath(`${DIR}/rapfi-single-simd128.data`)).size).toBe(63_884);
    expect(sha(`${DIR}/rapfi-single-simd128.data`)).toBe(
      "e8bda0c7d83ddc7ba9b45c168da897a60bb7752aa68b2fab13d2c350000ed60c",
    );
    expect(read(`${DIR}/rapfi-single-simd128.wasm`).subarray(0, 4).toString("latin1")).toBe(
      "\0asm",
    );
    const runtime =
      statSync(filePath(`${DIR}/rapfi-single-simd128.js`)).size +
      statSync(filePath(`${DIR}/rapfi-single-simd128.wasm`)).size +
      statSync(filePath(`${DIR}/rapfi-single-simd128.data`)).size;
    expect(runtime).toBe(1_365_820);
    expect(runtime).toBeLessThan(1_500_000);
  });

  it("只预载 classical 配置与权重，不部署 40MB NNUE 网络", () => {
    const jsText = text(`${DIR}/rapfi-single-simd128.js`);
    expect(jsText).toContain(
      'files:[{filename:"/config.toml",start:0,end:6260},{filename:"/model260809.bin",start:6260,end:63884}],remote_package_size:63884',
    );
    expect(jsText).not.toContain("mix9svq");

    const data = read(`${DIR}/rapfi-single-simd128.data`);
    const config = data.subarray(0, 6260).toString("utf8");
    expect(config).toContain("[requirement]");
    expect(config).toContain('coord_conversion_mode = "none"');
    expect(config).toContain('message_mode = "none"');
    expect(config).toContain("default_tt_size_kb = 8192");
    expect(config).not.toContain("mix9svq");
    expect(data.byteLength).toBeLessThan(70_000);

    const engineFiles = readdirSync(filePath(DIR));
    expect(engineFiles.filter((name) => name.includes("mix9svq"))).toEqual([]);
    const largeFiles = engineFiles.filter((name) => {
      if (name.endsWith(".tar.gz")) return false;
      const full = filePath(`${DIR}/${name}`);
      try {
        return statSync(full).isFile() && statSync(full).size > 1_500_000;
      } catch {
        return false;
      }
    });
    expect(largeFiles).toEqual([]);
  });

  it("随包分发 GPLv3 源码、构建脚本、CC0 权重与打包脚本", () => {
    expect(existsSync(filePath(`${DIR}/rapfi-1387d113-source.tar.gz`))).toBe(true);
    expect(statSync(filePath(`${DIR}/rapfi-1387d113-source.tar.gz`)).size).toBe(866_825);
    expect(sha(`${DIR}/rapfi-1387d113-source.tar.gz`)).toBe(
      "04797bad4353c35bc3b5bd767e5adc8721b635023bcefb08506ae6f3659650bf",
    );
    expect(statSync(filePath(`${DIR}/source/rapfi-single-simd128.original.js`)).size).toBe(
      39_154,
    );
    expect(sha(`${DIR}/source/rapfi-single-simd128.original.js`)).toBe(
      "d0987108ee8cb1133b9624a789130fddb5f9ff0747dca9ee8a2b027985986592",
    );
    expect(statSync(filePath(`${DIR}/source/gomocalc-classical260809.toml`)).size).toBe(
      6_266,
    );
    expect(sha(`${DIR}/source/gomocalc-classical260809.toml`)).toBe(
      "97104e1413472c0d5e0224e729515344bdb5e4a71383117234180bef7781cc6c",
    );
    expect(statSync(filePath(`${DIR}/source/model260809.bin`)).size).toBe(57_624);
    expect(sha(`${DIR}/source/model260809.bin`)).toBe(
      "8d4f518c58f9c7abe017de383a87d2d7506c62936ea5188004b7eb1780b99393",
    );
    expect(sha(`${DIR}/LICENSE`)).toBe(
      "6bab265559d5ebe9f259f2f54e9640bb4c8c8535bacd37c18125231f6fa9acf7",
    );
    expect(text(`${DIR}/LICENSE`)).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(text(`${DIR}/LICENSE`)).toContain("Version 3");
    expect(sha(`${DIR}/LICENSE.networks`)).toBe(
      "084bc2aebf95358b73255bd38213fdb27bfd19c6819ae7c1d0679400cf01cea1",
    );
    expect(text(`${DIR}/LICENSE.networks`)).toContain("CC0 1.0 Universal");
    expect(sha(`${DIR}/LICENSE.emscripten`)).toBe(
      "620a78084fc7ca97c0b5dea9abf891f3ffcadfdbf305276f099c9c4e12fc1d86",
    );
    expect(text(`${DIR}/LICENSE.emscripten`)).toContain("MIT license");
    expect(existsSync(filePath(`${DIR}/build-rapfi-wasm.sh`))).toBe(true);
    expect(existsSync(filePath(`${DIR}/README-rapfi-wasm.md`))).toBe(true);
    const pack = text(`${DIR}/source/package-classical.mjs`);
    expect(pack).toContain('coord_conversion_mode = "none"');
    expect(pack).toContain('message_mode = "none"');
    expect(pack).toContain("default_tt_size_kb = 8192");
    expect(pack).toContain("0620a84315e36ab6c7b72cfa78118a294ca4abb14f7b7c68671ce7ba9eabc86f");
    expect(pack).toContain("e8bda0c7d83ddc7ba9b45c168da897a60bb7752aa68b2fab13d2c350000ed60c");
  });

  it("Worker 是普通 classic Worker，使用 importScripts 与主线程传来的二进制", () => {
    expect(statSync(filePath(`${DIR}/rapfi-worker.js`)).size).toBe(3_335);
    expect(sha(`${DIR}/rapfi-worker.js`)).toBe(
      "e297236d60483146e653e588acca546f80db6a1d89722dcaf18f4006a841f993",
    );
    const worker = text(`${DIR}/rapfi-worker.js`);
    for (const needle of [
      "importScripts",
      "self.Rapfi",
      "wasmBinary",
      "getPreloadedPackage",
      "onReceiveStdout",
      "onReceiveStderr",
      "sendCommand",
      '"ready"',
      '"run"',
      '"result"',
      "rapfi-single-simd128.js",
      "GPL-3.0-or-later",
    ]) {
      expect(worker).toContain(needle);
    }

    const client = text("src/ai/rapfiClient.ts");
    expect(client).toContain('RAPFI_ASSET_VERSION = "0.44.01-classical-20270101"');
    expect(client).toContain("RAPFI_WASM_BYTES = 1_263_368");
    expect(client).toContain("RAPFI_DATA_BYTES = 63_884");
    expect(client).toContain("new Worker(this.workerUrl.href)");
    expect(client).not.toContain('type: "module"');
    expect(client).toContain("rapfi-worker.js");
    expect(client).toContain("dataBinary");
    expect(client).toContain("EngineCancelledError");
    expect(client).toContain("cancel(): void");
  });

  it("SOURCE.md 记录候选对比、版本、体积、实测与许可证", () => {
    const source = text("public/engine/SOURCE.md");
    for (const needle of [
      "Rapfi 0.44.01",
      "GPL-3.0-or-later",
      "CC0-1.0",
      "classical",
      "mix9svq",
      "Yixin",
      "Piskvork",
      "brianhliou/rapfi-wasm",
      "1387d11312190ec66665d361ff07a7c70221b78a",
      "7eeb19b55219a48138756293f92211a1539bab4d",
      "Emscripten",
      "1,263,368",
      "63,884",
      "1,365,820",
      "70.2ms",
      "800ms",
      "rapfi-1387d113-source.tar.gz",
    ]) {
      expect(source).toContain(needle);
    }
  });

  it("打包/基准/图标脚本与 package 脚本齐全", () => {
    const pkg = JSON.parse(text("package.json")) as { scripts: Record<string, string> };
    expect(pkg.scripts["bench:engine"]).toContain("bench-engine.cjs");
    expect(pkg.scripts["package:engine"]).toContain("package-classical.mjs");
    expect(pkg.scripts.test).toBe("vitest run");
    expect(pkg.scripts.e2e).toContain("e2e-cdp.mjs");
    expect(existsSync(filePath("scripts/bench-engine.cjs"))).toBe(true);
    expect(text("scripts/bench-engine.cjs")).toContain("800");
    expect(text("scripts/bench-engine.cjs")).toContain("classical");
    expect(existsSync(filePath("scripts/generate-icon.py"))).toBe(true);
    expect(text("scripts/generate-icon.py")).toContain("wuziqi.webp");
    expect(text("scripts/generate-icon.py")).toContain('"五"');
    expect(existsSync(filePath("docs/icon-source.png"))).toBe(true);
    expect(existsSync(filePath("public/favicon.png"))).toBe(true);
    expect(existsSync(filePath("src-tauri/icons/icon.png"))).toBe(true);
    expect(existsSync(filePath("src-tauri/icons/icon.ico"))).toBe(true);
  });
});
