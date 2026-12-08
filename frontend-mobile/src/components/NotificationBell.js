import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifications } from '../context/NotificationContext';

const DOT = { warning: '#f59e0b', success: '#10b981', info: '#0ba6de' };
const SCREEN_FOR_LINK = { '/patient/results': 'Results' };

function timeAgo(value) {
  const seconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return new Date(value).toLocaleDateString();
}

function NotificationSheet({ visible, onClose }) {
  const { items, unreadCount, connected, error, setRead, markAllRead } = useNotifications();
  const [filter, setFilter] = useState('all');
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const visibleItems = filter === 'unread' ? items.filter((item) => !item.is_read) : items;

  const open = (item) => {
    if (!item.is_read) setRead(item.id, true);
    const screen = SCREEN_FOR_LINK[item.link];
    if (screen) { onClose(); navigation.navigate(screen); }
  };

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close notifications" />
    <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.sheetHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sheetTitle}>Notifications</Text>
          <Text style={styles.sheetMeta}>{connected ? '● Live' : '○ Reconnecting…'} · {unreadCount} unread</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
          <Ionicons name="close" size={22} color="#475569" />
        </TouchableOpacity>
      </View>
      <View style={styles.toolbar}>
        <View style={styles.tabs}>
          {['all', 'unread'].map((value) => <TouchableOpacity key={value} accessibilityRole="tab" accessibilityState={{ selected: filter === value }}
            onPress={() => setFilter(value)} style={[styles.tab, filter === value && styles.tabActive]}>
            <Text style={[styles.tabText, filter === value && styles.tabTextActive]}>{value === 'all' ? 'All' : 'Unread'}</Text>
          </TouchableOpacity>)}
        </View>
        <TouchableOpacity accessibilityRole="button" disabled={!unreadCount} onPress={markAllRead}>
          <Text style={[styles.link, !unreadCount && { opacity: 0.4 }]}>Mark all as read</Text>
        </TouchableOpacity>
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <ScrollView style={styles.list}>
        {visibleItems.length === 0 && <Text style={styles.empty}>{filter === 'unread' ? 'You are all caught up.' : 'No notifications yet.'}</Text>}
        {visibleItems.map((item) => <View key={item.id} style={[styles.item, !item.is_read && styles.itemUnread]}>
          <View style={[styles.dot, { backgroundColor: item.is_read ? '#cbd5e1' : DOT[item.severity] || DOT.info }]} />
          <TouchableOpacity accessibilityRole="button" style={{ flex: 1 }} onPress={() => open(item)}>
            <Text style={[styles.itemTitle, !item.is_read && styles.bold]}>{item.title}</Text>
            <Text style={styles.itemMessage}>{item.message}</Text>
            <Text style={styles.itemTime}>{timeAgo(item.created_at)}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={() => setRead(item.id, !item.is_read)} style={styles.toggle}>
            <Text style={styles.link}>{item.is_read ? 'Mark unread' : 'Mark read'}</Text>
          </TouchableOpacity>
        </View>)}
      </ScrollView>
    </View>
  </Modal>;
}

/** Bell button with live unread badge; opens the notification sheet. */
export default function NotificationBell({ dark = false }) {
  const { unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);
  const label = unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications';
  return <>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={[styles.bell, dark && styles.bellDark]}>
      <Ionicons name="notifications-outline" size={dark ? 20 : 22} color={dark ? '#bae6fd' : '#0369a1'} />
      {unreadCount > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text></View>}
    </TouchableOpacity>
    <NotificationSheet visible={open} onClose={() => setOpen(false)} />
  </>;
}

/** Banner shown briefly at the top of the screen when a new notification arrives. */
export function NotificationBanner() {
  const { banner, dismissBanner } = useNotifications();
  const insets = useSafeAreaInsets();
  if (!banner) return null;
  return <View pointerEvents="box-none" style={[styles.bannerWrap, { top: Math.max(insets.top, 12) + 8 }]}>
    <View accessibilityRole="alert" style={styles.banner}>
      <View style={[styles.dot, { backgroundColor: DOT[banner.severity] || DOT.info }]} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.itemTitle, styles.bold]}>{banner.title}</Text>
        <Text numberOfLines={3} style={styles.itemMessage}>{banner.message}</Text>
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Dismiss" onPress={dismissBanner}>
        <Ionicons name="close" size={18} color="#64748b" />
      </TouchableOpacity>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  bell: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center' },
  bellDark: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#1c2637' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: '#ef4444', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#eef3f8' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { maxHeight: '82%', backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 18 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
  sheetTitle: { color: '#1c2637', fontSize: 21, fontWeight: '700' },
  sheetMeta: { color: '#64748b', fontSize: 12, marginTop: 3 },
  close: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#eef2f7' },
  tabs: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 12, padding: 3 },
  tab: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 9 },
  tabActive: { backgroundColor: '#fff' },
  tabText: { color: '#64748b', fontSize: 12, fontWeight: '600' },
  tabTextActive: { color: '#0369a1' },
  link: { color: '#0369a1', fontSize: 12, fontWeight: '600' },
  error: { color: '#b91c1c', backgroundColor: '#fef2f2', marginHorizontal: 20, marginTop: 10, padding: 8, borderRadius: 10, fontSize: 12 },
  list: { paddingHorizontal: 8 },
  empty: { textAlign: 'center', color: '#64748b', paddingVertical: 48 },
  item: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16, marginTop: 6 },
  itemUnread: { backgroundColor: '#f0f9ff' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  itemTitle: { color: '#1c2637', fontSize: 14 },
  bold: { fontWeight: '700' },
  itemMessage: { color: '#475569', fontSize: 13, lineHeight: 18, marginTop: 2 },
  itemTime: { color: '#94a3b8', fontSize: 11, marginTop: 4 },
  toggle: { paddingTop: 2 },
  bannerWrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center', zIndex: 50, elevation: 50 },
  banner: { width: '100%', maxWidth: 520, flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: '#fff', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', shadowColor: '#17324d', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12 },
});
