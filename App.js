import React, { useEffect, useState, useRef } from 'react';
import {
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  Alert,
  TextInput,
  TouchableOpacity,
  ScrollView,
  AppState,
} from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';

// Firebase Messaging (будет загружен только в production-сборке, не в Expo Go)
let messaging = null;
if (!Constants.appOwnership?.includes('expo')) {
  try {
    messaging = require('@react-native-firebase/messaging').default;
  } catch (e) {
    console.log('Firebase Messaging not available', e);
  }
}

// 👇 СМЕНИТЕ НА IP ВАШЕГО КОМПЬЮТЕРА
const API_URL = 'http://192.168.1.YOUR_IP:8000/api/v1';

export default function App() {
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessToken, setAccessToken] = useState(null);
  const appState = useRef(AppState.currentState);

  // 1. Запрос разрешений и получение FCM-токена
  useEffect(() => {
    const initFCM = async () => {
      if (!messaging) {
        console.log('FCM not available in Expo Go');
        setIsLoading(false);
        return;
      }

      const authStatus = await messaging().requestPermission();
      const enabled =
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL;

      if (enabled) {
        const fcmToken = await messaging().getToken();
        setToken(fcmToken);
        console.log('FCM Token:', fcmToken);
      }
      setIsLoading(false);
    };

    initFCM();

    // Обработчик уведомлений, когда приложение открыто
    if (messaging) {
      const unsubscribe = messaging().onMessage(async (remoteMessage) => {
        console.log('Получено уведомление на foreground:', remoteMessage);
        if (remoteMessage.data?.type === '2fa_challenge') {
          Alert.alert(
            'Подтверждение входа',
            remoteMessage.notification?.body || 'Кто-то пытается войти в ваш аккаунт. Разрешить?',
            [
              { text: 'Отклонить', onPress: () => sendPushResponse(remoteMessage.data.nonce, false) },
              { text: 'Подтвердить', onPress: () => sendPushResponse(remoteMessage.data.nonce, true) },
            ]
          );
        }
      });

      return unsubscribe;
    }
  }, []);

  // 2. Регистрация устройства на сервере
  const registerDevice = async () => {
    if (!token) {
      Alert.alert('Ошибка', 'Не удалось получить токен устройства');
      return;
    }

    try {
      const response = await fetch(`${API_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email,
          full_name: 'Mobile User',
          password: password,
          tfa_enabled: true,
          device_type: 'push',
          device_name: Device.modelName || 'Мобильное устройство',
          fcm_token: token,
        }),
      });
      const data = await response.json();
      if (response.ok) {
        Alert.alert('Успех', 'Устройство зарегистрировано для push-2FA!');
      } else {
        Alert.alert('Ошибка', data.detail);
      }
    } catch (error) {
      Alert.alert('Ошибка', 'Не удалось связаться с сервером');
    }
  };

  // 3. Отправка ответа (одобрил/отклонил) на сервер
  const sendPushResponse = async (nonce, approved) => {
    try {
      const response = await fetch(`${API_URL}/tfa/push/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nonce, approved }),
      });
      const data = await response.json();
      if (response.ok) {
        Alert.alert('Успех', 'Вход подтверждён!');
        setAccessToken(data.access_token);
      } else {
        Alert.alert('Ошибка', data.detail);
      }
    } catch (error) {
      Alert.alert('Ошибка', 'Не удалось отправить ответ');
    }
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <Text>Загрузка FCM...</Text>
      </View>
    );
  }

  if (accessToken) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>✅ Вы успешно вошли!</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollView}>
        <View style={styles.card}>
          <Text style={styles.title}>🔐 Настройка Push-2FA</Text>
          <Text style={styles.subtitle}>Ваш FCM-токен:</Text>
          <Text style={styles.token}>{token || 'Не получен'}</Text>

          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            placeholder="Пароль"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity style={styles.button} onPress={registerDevice}>
            <Text style={styles.buttonText}>Зарегистрировать push-устройство</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff5f8' },
  scrollView: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  title: { fontSize: 24, fontWeight: 'bold', color: '#d4619b', textAlign: 'center', marginBottom: 20 },
  subtitle: { fontSize: 16, color: '#333', marginTop: 20, marginBottom: 8 },
  token: {
    fontSize: 12,
    fontFamily: 'monospace',
    backgroundColor: '#f0f0f0',
    padding: 12,
    borderRadius: 10,
    marginBottom: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ffe0ec',
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
    backgroundColor: '#fefafc',
    fontSize: 16,
  },
  button: {
    backgroundColor: '#ffb6d9',
    paddingVertical: 14,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  buttonText: { color: 'white', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});