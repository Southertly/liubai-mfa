import { brandImages } from "@/constants/brandImages";
import { serviceBrand } from "@/utils/serviceBrand";
import * as Haptics from "expo-haptics";
import { Feather, FontAwesome6 } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Swipeable } from "react-native-gesture-handler";
import Svg, { Circle } from "react-native-svg";

import { ActionDialog } from "@/components/ActionDialog";
import { ColorPickerModal } from "@/components/ColorPickerModal";
import { HighlightText } from "@/components/HighlightText";
import { resolveColor } from "@/constants/labelColors";
import { Account, useAccounts } from "@/context/AccountsContext";
import { useColors } from "@/hooks/useColors";
import { generateTOTP, getTimeRemaining } from "@/utils/totp";
import { setSensitiveClipboard } from "@/utils/sensitiveClipboard";

interface Props {
  account: Account;
  groups: string[];
  onDelete: (id: string) => void;
  onMoveToGroup: (account: Account) => void;
  searchQuery?: string;
}

const RING_SIZE = 40;
const STROKE = 3;
const RADIUS = (RING_SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ACTION_WIDTH = 80;

const extraIcons: Record<string, { icon: React.ComponentProps<typeof FontAwesome6>["name"]; color: string }> = {
  apple: { icon: "apple", color: "#111111" },
  aws: { icon: "aws", color: "#FF9900" },
  cloudflare: { icon: "cloudflare", color: "#F48120" },
  facebook: { icon: "facebook-f", color: "#1877F2" },
};

export function AccountCard({ account, groups, onDelete, onMoveToGroup, searchQuery = "" }: Props) {
  const colors = useColors();
  const { updateAccount } = useAccounts();
  const [code, setCode] = useState(() => generateTOTP(
    account.secret,
    account.period,
    account.digits,
    account.algorithm,
  ));
  const [remaining, setRemaining] = useState(() => getTimeRemaining(account.period));
  const counterRef = useRef(-1);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const copyFeedbackOpacity = useRef(new Animated.Value(0)).current;
  const copyFeedbackScale = useRef(new Animated.Value(0.8)).current;
  const [colorPickerVisible, setColorPickerVisible] = useState(false);
  const [actionsVisible, setActionsVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const swipeableRef = useRef<Swipeable>(null);

  const labelColor = resolveColor(account.color, colors.primary);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const counter = Math.floor(now / 1000 / account.period);
      const rem = getTimeRemaining(account.period);
      setRemaining(rem);
      if (counter !== counterRef.current) {
        counterRef.current = counter;
        setCode(generateTOTP(account.secret, account.period, account.digits, account.algorithm, now));
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [account.algorithm, account.digits, account.period, account.secret]);

  const progress = remaining / account.period;
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  const isLow = remaining <= 5;
  const ringColor = isLow ? colors.destructive : labelColor;

  const handleCopy = useCallback(async () => {
    await setSensitiveClipboard(code, 30_000);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.96, duration: 80, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start();

    Animated.sequence([
      Animated.parallel([
        Animated.timing(copyFeedbackOpacity, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.spring(copyFeedbackScale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }),
      ]),
      Animated.delay(900),
      Animated.parallel([
        Animated.timing(copyFeedbackOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        Animated.timing(copyFeedbackScale, { toValue: 0.8, duration: 200, useNativeDriver: true }),
      ]),
    ]).start();
  }, [code, scaleAnim, copyFeedbackOpacity, copyFeedbackScale]);

  const handleLongPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setActionsVisible(true);
  }, []);

  const handleColorSelect = useCallback(
    async (colorId: string | undefined) => {
      await updateAccount(account.id, { color: colorId });
    },
    [account.id, updateAccount]
  );

  // ── Swipe actions ──────────────────────────────────────────────────────

  /** Right-swipe reveals: Edit (left action panel) */
  const renderLeftActions = useCallback(
    (progress: Animated.AnimatedInterpolation<number>) => {
      const translateX = progress.interpolate({
        inputRange: [0, 1],
        outputRange: [-ACTION_WIDTH, 0],
      });
      return (
        <Animated.View style={[styles.leftAction, { transform: [{ translateX }] }]}>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: colors.primary }]}
            onPress={() => {
              swipeableRef.current?.close();
              router.push(`/edit/${account.id}`);
            }}
          >
            <Feather name="edit-2" size={21} color="#fff" />
            <Text style={styles.actionLabel}>编辑</Text>
          </Pressable>
        </Animated.View>
      );
    },
    [account.id, colors.primary]
  );

  /** Left-swipe reveals: Delete (right action panel) */
  const renderRightActions = useCallback(
    (progress: Animated.AnimatedInterpolation<number>) => {
      const translateX = progress.interpolate({
        inputRange: [0, 1],
        outputRange: [ACTION_WIDTH, 0],
      });
      return (
        <Animated.View style={[styles.rightAction, { transform: [{ translateX }] }]}>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: colors.destructive }]}
            onPress={() => {
              swipeableRef.current?.close();
              setDeleteVisible(true);
            }}
          >
            <Feather name="trash-2" size={21} color="#fff" />
            <Text style={styles.actionLabel}>删除</Text>
          </Pressable>
        </Animated.View>
      );
    },
    [account, colors.destructive, onDelete]
  );

  const codeSplit = Math.ceil(code.length / 2);
  const formattedCode = `${code.slice(0, codeSplit)} ${code.slice(codeSplit)}`;
  const initials = (account.issuer || account.account || "?").charAt(0).toUpperCase();
  const brand = serviceBrand(account.issuer);
  const image = brandImages[brand];
  const serviceIcon = extraIcons[brand];

  return (
    <>
      <Swipeable
        ref={swipeableRef}
        friction={2}
        leftThreshold={40}
        rightThreshold={40}
        renderLeftActions={renderLeftActions}
        renderRightActions={renderRightActions}
        overshootLeft={false}
        overshootRight={false}
        containerStyle={styles.swipeContainer}
      >
        <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${account.issuer || account.account}，点击复制验证码，长按打开账户操作`}
            onPress={handleCopy}
            onLongPress={handleLongPress}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            {/* Colored left accent stripe */}
            <View style={[styles.colorStripe, { backgroundColor: labelColor }]} />

            <View
              style={[
                styles.avatar,
                {
                  backgroundColor: brand ? "#FFFFFF" : labelColor + "22",
                  borderRadius: brand ? 10 : 22,
                },
              ]}
            >
              {image ? (
                <Image source={image} style={styles.brandImage} resizeMode="contain" />
              ) : serviceIcon ? (
                <FontAwesome6 name={serviceIcon.icon} size={21} color={serviceIcon.color} />
              ) : (
                <Text style={[styles.avatarText, { color: labelColor }]}>{initials}</Text>
              )}
            </View>

            <View style={styles.info}>
              {!!account.issuer && (
                <HighlightText
                  text={account.issuer}
                  query={searchQuery}
                  style={[styles.issuer, { color: colors.foreground }]}
                  highlightColor={labelColor}
                  numberOfLines={1}
                />
              )}
              <HighlightText
                text={account.account}
                query={searchQuery}
                style={[styles.accountName, { color: colors.mutedForeground }]}
                highlightColor={labelColor}
                numberOfLines={1}
              />
              <Text style={[styles.code, { color: labelColor }]}>{formattedCode}</Text>
            </View>

            {/* "已复制" feedback badge */}
            <Animated.View
              style={[
                styles.copyBadge,
                {
                  backgroundColor: labelColor,
                  opacity: copyFeedbackOpacity,
                  transform: [{ scale: copyFeedbackScale }],
                },
              ]}
            >
              <Text style={styles.copyBadgeText}>已复制</Text>
            </Animated.View>

            <View style={styles.timerContainer}>
              <Svg width={RING_SIZE} height={RING_SIZE}>
                <Circle
                  cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RADIUS}
                  stroke={colors.input} strokeWidth={STROKE} fill="none"
                />
                <Circle
                  cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RADIUS}
                  stroke={ringColor} strokeWidth={STROKE} fill="none"
                  strokeDasharray={CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  rotation="-90"
                  origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
                />
              </Svg>
              <Text style={[styles.timerText, { color: colors.foreground }]}>
                {remaining}
              </Text>
            </View>
          </Pressable>
        </Animated.View>
      </Swipeable>

      <ActionDialog visible={actionsVisible} title="账户操作" message={account.account} onClose={() => setActionsVisible(false)} actions={[
        { label: "更改标签颜色", onPress: () => setColorPickerVisible(true) },
        { label: "移动到分组", onPress: () => onMoveToGroup(account) },
        { label: "编辑账户", onPress: () => router.push(`/edit/${account.id}`) },
        { label: "删除账户", destructive: true, onPress: () => setDeleteVisible(true) },
      ]} />
      <ActionDialog visible={deleteVisible} title="删除账户" message={`确定要删除「${account.issuer || account.account}」吗？此操作不可撤销。`} onClose={() => setDeleteVisible(false)} actions={[
        { label: "确认删除账户", destructive: true, onPress: () => onDelete(account.id) },
      ]} />
      <ColorPickerModal
        visible={colorPickerVisible}
        selectedColor={account.color}
        onSelect={handleColorSelect}
        onClose={() => setColorPickerVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  swipeContainer: {
    marginHorizontal: 16,
    marginVertical: 5,
    borderRadius: 8,
    overflow: "hidden",
  },
  leftAction: {
    width: ACTION_WIDTH,
    justifyContent: "center",
  },
  rightAction: {
    width: ACTION_WIDTH,
    justifyContent: "center",
  },
  actionBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  actionIcon: { fontSize: 20 },
  actionLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 8,
    paddingLeft: 16,
    paddingRight: 12,
    paddingVertical: 12,
    gap: 12,
    overflow: "hidden",
  },
  colorStripe: {
    position: "absolute",
    left: 0, top: 0, bottom: 0,
    width: 4,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: "center", justifyContent: "center",
  },
  brandImage: { width: 28, height: 28 },
  avatarText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  info: { flex: 1, gap: 2 },
  issuer: {
    fontSize: 15, fontFamily: "Inter_700Bold",
    letterSpacing: 0.1,
  },
  accountName: { fontSize: 13, fontFamily: "Inter_500Medium" },
  code: { fontSize: 22, fontFamily: "Inter_700Bold", letterSpacing: 0, marginTop: 2 },
  timerContainer: {
    alignItems: "center", justifyContent: "center",
    width: RING_SIZE, height: RING_SIZE,
  },
  timerText: { position: "absolute", fontSize: 11, fontFamily: "Inter_500Medium" },
  copyBadge: {
    position: "absolute",
    right: 52,
    top: "50%",
    marginTop: -13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  copyBadgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#fff" },
});
