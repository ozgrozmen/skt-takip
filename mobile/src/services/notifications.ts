import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function configureNotificationsAsync(): Promise<{
  granted: boolean;
  pushToken: string | null;
}> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('skt-uyari', {
      name: 'SKT Uyarıları',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#059669',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    return { granted: false, pushToken: null };
  }

  let pushToken: string | null = null;
  if (Device.isDevice) {
    try {
      const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
      if (projectId) {
        const tokenResp = await Notifications.getExpoPushTokenAsync({ projectId });
        pushToken = tokenResp.data;
      }
    } catch {
      // Expo Go or local build without EAS projectId still supports full local notifications
    }
  }

  return { granted: true, pushToken };
}

/**
 * Schedules a local phone notification `alertDaysBefore` (default: 2) days before expiry at 09:00.
 * If the product is already within the 2-day window, schedules an immediate reminder in 5 seconds.
 */
export async function scheduleExpiryLocalNotification(
  productName: string,
  expiryDateIso: string,
  alertDaysBefore = 2
): Promise<string | null> {
  try {
    const [year, month, day] = expiryDateIso.slice(0, 10).split('-').map(Number);
    if (!year || !month || !day) return null;

    const triggerDate = new Date(year, month - 1, day - alertDaysBefore, 9, 0, 0);
    const now = new Date();
    const expiryEndOfDay = new Date(year, month - 1, day, 23, 59, 59);

    if (expiryEndOfDay.getTime() < now.getTime()) {
      return null;
    }

    const isAlreadyInAlertWindow = triggerDate.getTime() <= now.getTime();
    const finalTriggerDate = isAlreadyInAlertWindow
      ? new Date(now.getTime() + 5000)
      : triggerDate;

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: isAlreadyInAlertWindow
          ? `SKT Yaklaşıyor: ${productName}`
          : `Son ${alertDaysBefore} Gün: ${productName}`,
        body: `${productName} ürününün son kullanma tarihi yaklaşıyor (${day}.${String(month).padStart(2, '0')}.${year}). Uygun yemek tariflerini inceleyin!`,
        sound: true,
        data: { productName, expiryDateIso, screen: 'Recipes' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: finalTriggerDate,
        channelId: Platform.OS === 'android' ? 'skt-uyari' : undefined,
      },
    });

    return notificationId;
  } catch (err) {
    console.warn('Could not schedule local notification:', err);
    return null;
  }
}

export async function cancelScheduledNotification(notificationId: string | null | undefined) {
  if (!notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore if already fired or dismissed
  }
}

export async function triggerTestNotification() {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Son 2 Gün: Örnek Süt (Test)',
      body: 'SKT yaklaşan ürününüz için Menemen ve Sütlaç tarifleri önerildi!',
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
      channelId: Platform.OS === 'android' ? 'skt-uyari' : undefined,
    },
  });
}
