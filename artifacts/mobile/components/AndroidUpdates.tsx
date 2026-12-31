import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { Alert, DeviceEventEmitter, Linking, NativeModules, Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";

type Release = { status: "available"; version: string; page: string; size: number; downloadable: boolean };
type UpdateBridge = {
  version: string;
  check(): Promise<Release | { status: "current" | "unpublished" }>;
  download(): Promise<void>;
  install(): Promise<"permission" | "installer">;
  cancel(): void;
};
const updater: UpdateBridge | undefined = NativeModules.AndroidUpdate;
const releases = "https://github.com/Southertly/liubai-mfa/releases";

export function AndroidUpdates() {
  const colors = useColors();
  const [release, setRelease] = useState<Release>();
  const [stage, setStage] = useState<"idle" | "checking" | "downloading" | "ready" | "installing">("idle");
  const [message, setMessage] = useState("");
  const [percent, setPercent] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    const listener = DeviceEventEmitter.addListener("AndroidUpdateProgress", setPercent);
    return () => {
      listener.remove();
      updater?.cancel();
    };
  }, []);

  if (!updater) return null;
  const bridge = updater;
  const downloading = stage === "downloading";
  const installing = stage === "installing";
  const ready = stage === "ready";
  const checking = stage === "checking";

  async function openPage() {
    try {
      await Linking.openURL(release?.page ?? releases);
    } catch {
      Alert.alert("无法打开发布页", "请检查浏览器后重试。");
    }
  }

  async function perform() {
    if (busy.current) return;
    busy.current = true;
    setMessage("");
    try {
      if (ready) {
        setStage("installing");
        const result = await bridge.install();
        setStage("ready");
        setMessage(result === "permission"
          ? "如需安装，请允许此来源安装应用，返回后再次点「安装更新」。"
          : "请在系统安装界面确认。取消后可再次安装。");
      } else if (release?.downloadable) {
        setPercent(0);
        setStage("downloading");
        await bridge.download();
        setMessage("安装包校验通过。安装时请保留原应用和数据。");
        setStage("ready");
      } else {
        setStage("checking");
        setRelease(undefined);
        const result = await bridge.check();
        if (result.status === "available") {
          setRelease(result);
          if (!result.downloadable) setMessage("缺少可校验的安装包，请查看发布页。");
        } else {
          setMessage(result.status === "current" ? "已是最新版本" : "暂未找到安卓正式版。");
        }
        setStage("idle");
      }
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "CANCELLED") setMessage("已取消下载");
      else if (code === "INVALID_APK") setMessage("安装包校验失败，已阻止安装。请重试或查看发布页。");
      else if (ready) setMessage("无法打开系统安装界面，请重试或查看发布页。");
      else setMessage(release?.downloadable ? "下载失败，请检查网络后重试。" : "检查失败，请检查网络后重试。");
      setStage(ready && code !== "INVALID_APK" ? "ready" : "idle");
    } finally {
      busy.current = false;
    }
  }

  function onPress() {
    if (downloading) bridge.cancel();
    else if (ready) Alert.alert("安装更新", "将打开系统安装程序。如系统要求授权，请允许此来源安装应用，返回后再次点击安装。", [
      { text: "取消", style: "cancel" }, { text: "继续", onPress: perform },
    ]);
    else void perform();
  }

  const action = checking ? "正在检查…" : downloading ? "取消下载" : installing ? "正在打开…"
    : ready ? "安装更新" : release?.downloadable ? "下载更新" : "检查更新";
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.row}>
        <Feather name="info" size={20} color={colors.primary} />
        <Text style={[styles.heading, { color: colors.foreground }]}>关于</Text>
        <Text style={[styles.detail, { color: colors.mutedForeground }]}>留白 MFA {bridge.version}</Text>
      </View>
      <Text style={[styles.detail, { color: colors.mutedForeground }]}>
        仅在你检查或下载更新时连接 GitHub，不发送账户、密钥或验证码。
      </Text>
      {release && (
        <Text style={[styles.detail, { color: colors.foreground }]}>
          发现新版本 {release.version} · {(release.size / 1048576).toFixed(1)} MB
        </Text>
      )}
      {downloading && (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={[styles.track, { backgroundColor: colors.muted }]}>
          <View style={{ height: 4, width: `${percent}%`, backgroundColor: colors.primary }} />
        </View>
      )}
      {!!(message || downloading) && (
        <Text accessibilityLiveRegion="polite" style={[styles.detail, { color: colors.foreground }]}>
          {downloading ? (percent === 100 ? "正在校验安装包…" : `正在下载 ${percent}%`) : message}
        </Text>
      )}
      <View style={styles.row}>
        <Pressable accessibilityRole="button" disabled={checking || installing} onPress={onPress}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.label, { color: colors.primary }]}>{action}</Text>
        </Pressable>
        {!downloading && !checking && !installing && (
          <Pressable accessibilityRole="link" onPress={openPage} style={styles.button}>
            <Text style={[styles.label, { color: colors.primary }]}>查看发布页</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 12, borderWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  heading: { flex: 1, fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 13, lineHeight: 20 },
  track: { height: 4, borderRadius: 2, overflow: "hidden" },
  button: { minHeight: 48, flex: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 14, fontWeight: "600" },
});
